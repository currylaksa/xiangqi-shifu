import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { GameStatus, MoveResultResponse, Side } from "../api/types";
import { START_FEN } from "../board/constants";

export type Controller = "human" | "engine";

function otherSide(s: Side): Side {
  return s === "w" ? "b" : "w";
}

/** The moves played this game, plus where the live board and the viewer sit.
 *
 * `moves` is the full cached timeline including plies currently undone.
 * `pointer` is how many are applied to the live backend board.
 * `viewPly` is which ply the UI is *displaying* — it moves independently so
 * that browsing history never touches the backend (and so can never trigger
 * the engine's auto-move). All three live in one state object so updates are
 * atomic and the updater stays pure.
 */
interface Timeline {
  moves: MoveResultResponse[];
  pointer: number;
  viewPly: number;
}

const EMPTY: Timeline = { moves: [], pointer: 0, viewPly: 0 };

export function useGame() {
  const [timeline, setTimeline] = useState<Timeline>(EMPTY);
  const [sideToMove, setSideToMove] = useState<Side>("w");
  const [gameStatus, setGameStatus] = useState<GameStatus>("ongoing");
  const [winner, setWinner] = useState<Side | null>(null);
  const [inCheck, setInCheck] = useState(false);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [controlledBy, setControlledBy] = useState<Record<Side, Controller>>({
    w: "human",
    b: "human",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(true);

  /** Whether the engine is allowed to move on its own right now.
   *
   * This is the fix for 悔棋 being unusable in engine games: previously the
   * auto-move effect re-fired whenever `busy` flipped false, so undoing a ply
   * simply handed the turn back to the engine, which instantly replayed the
   * move that was just taken back. Auto-play is now explicit state — disarmed
   * by 悔棋/重做 (the user is navigating, not playing) and re-armed only by a
   * deliberate act: playing a move, asking the engine to move, or a new game.
   */
  const [autoPlayArmed, setAutoPlayArmed] = useState(true);

  const applyStatus = useCallback(
    (s: {
      side_to_move: Side;
      game_status: GameStatus;
      winner: Side | null;
      in_check: boolean;
      result_note: string | null;
    }) => {
      setSideToMove(s.side_to_move);
      setGameStatus(s.game_status);
      setWinner(s.winner);
      setInCheck(s.in_check);
      setResultNote(s.result_note);
    },
    [],
  );

  const startNewGame = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const pos = await api.newGame();
      applyStatus(pos);
      setTimeline(EMPTY);
      setAutoPlayArmed(true);
      setEngineReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEngineReady(false);
    } finally {
      setBusy(false);
    }
  }, [applyStatus]);

  useEffect(() => {
    void startNewGame();
  }, [startNewGame]);

  const recordResult = useCallback(
    (result: MoveResultResponse) => {
      applyStatus(result);
      // Pure updater: a genuinely new move discards any undone continuation.
      setTimeline((t) => {
        const moves = [...t.moves.slice(0, t.pointer), result];
        return { moves, pointer: moves.length, viewPly: moves.length };
      });
    },
    [applyStatus],
  );

  const playMove = useCallback(
    async (from: string, to: string) => {
      if (busy || gameStatus !== "ongoing") return;
      setBusy(true);
      setError(null);
      try {
        const result = await api.makeMove(from, to);
        recordResult(result);
        setAutoPlayArmed(true); // a human move resumes normal play
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [busy, gameStatus, recordResult],
  );

  const engineMove = useCallback(async () => {
    if (busy || gameStatus !== "ongoing") return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.engineMove();
      recordResult(result);
      setAutoPlayArmed(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, gameStatus, recordResult]);

  /** Side to move once the live board sits at `ply` plies. */
  const sideAt = useCallback(
    (ply: number): Side => (ply === 0 ? "w" : timeline.moves[ply - 1].side_to_move),
    [timeline.moves],
  );

  /** How many plies to step so the user lands on a turn they actually control.
   * In an engine game a single 悔棋 lands on the engine's turn, so step 2. */
  const stepToHumanTurn = useCallback(
    (targetPly: (n: number) => number, limit: number): number => {
      for (let n = 1; n <= Math.min(2, limit); n++) {
        if (controlledBy[sideAt(targetPly(n))] === "human") return n;
      }
      return Math.min(1, limit);
    },
    [controlledBy, sideAt],
  );

  const undo = useCallback(async () => {
    if (busy || timeline.pointer === 0) return;
    const plies = stepToHumanTurn((n) => timeline.pointer - n, timeline.pointer);
    if (plies === 0) return;
    setBusy(true);
    setError(null);
    setAutoPlayArmed(false); // never let the engine replay what was just undone
    try {
      const pos = await api.undo(plies);
      applyStatus(pos);
      setTimeline((t) => {
        const pointer = pos.move_history.length;
        return { ...t, pointer, viewPly: pointer };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, timeline.pointer, stepToHumanTurn, applyStatus]);

  const redo = useCallback(async () => {
    const available = timeline.moves.length - timeline.pointer;
    if (busy || available <= 0) return;
    const plies = stepToHumanTurn((n) => timeline.pointer + n, available);
    if (plies === 0) return;
    setBusy(true);
    setError(null);
    setAutoPlayArmed(false); // stay disarmed while stepping through history
    try {
      const pos = await api.redo(plies);
      applyStatus(pos);
      setTimeline((t) => {
        const pointer = pos.move_history.length;
        return { ...t, pointer, viewPly: pointer };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [busy, timeline.moves.length, timeline.pointer, stepToHumanTurn, applyStatus]);

  /** Pure client-side view navigation — never touches the backend. */
  const viewPlyAt = useCallback((ply: number) => {
    setTimeline((t) => ({ ...t, viewPly: ply }));
  }, []);

  const setController = useCallback((side: Side, mode: Controller) => {
    setControlledBy((c) => ({ ...c, [side]: mode }));
    setAutoPlayArmed(true); // an explicit control change is a deliberate act
  }, []);

  const shouldEngineMove =
    gameStatus === "ongoing" &&
    engineReady &&
    autoPlayArmed &&
    !busy &&
    controlledBy[sideToMove] === "engine";

  useEffect(() => {
    if (!shouldEngineMove) return;
    const t = setTimeout(() => void engineMove(), 400);
    return () => clearTimeout(t);
  }, [shouldEngineMove, engineMove]);

  const { moves, pointer, viewPly } = timeline;
  const current = viewPly > 0 ? moves[viewPly - 1] : null;

  return {
    // position / status
    sideToMove,
    gameStatus,
    winner,
    inCheck,
    resultNote,
    displayFen: current ? current.fen : START_FEN,
    current,
    // timeline
    moves,
    pointer,
    viewPly,
    isViewingLive: viewPly === pointer,
    otherSide,
    // flags
    flipped,
    busy,
    error,
    engineReady,
    controlledBy,
    autoPlayArmed,
    canUndo: pointer > 0,
    canRedo: pointer < moves.length,
    humanCanMove:
      viewPly === pointer && controlledBy[sideToMove] === "human" && gameStatus === "ongoing",
    // actions
    startNewGame,
    playMove,
    engineMove,
    undo,
    redo,
    viewPlyAt,
    setController,
    toggleFlip: () => setFlipped((f) => !f),
  };
}
