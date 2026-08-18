import { useEffect, useState } from "react";
import { api } from "./api/client";
import type { MoveResultResponse, Side } from "./api/types";
import { Board } from "./components/Board";
import { EvalBar } from "./components/EvalBar";
import { EvalGraph } from "./components/EvalGraph";
import { MoveList, type MoveEntry } from "./components/MoveList";
import { ConceptPanel } from "./components/ConceptPanel";
import { Controls } from "./components/Controls";

function otherSide(s: Side): Side {
  return s === "w" ? "b" : "w";
}

const START_FEN = "rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1";

export default function App() {
  const [sideToMove, setSideToMove] = useState<Side>("w");
  const [gameStatus, setGameStatus] = useState<"ongoing" | "checkmate" | "stalemate">("ongoing");
  const [winner, setWinner] = useState<Side | null>(null);
  const [inCheck, setInCheck] = useState(false);

  // `history` is the full cached timeline of moves ever played in this game
  // (including ones currently undone / not-yet-redone). `pointer` is how many
  // of them are actually applied to the live board right now — the backend's
  // source of truth, kept in sync via undo/redo/goto.
  const [history, setHistory] = useState<MoveResultResponse[]>([]);
  const [pointer, setPointer] = useState(0);
  // `viewPly` is purely local: which ply's position/explanation is currently
  // displayed. It defaults to following `pointer` (the live position), but
  // clicking an entry in the move list or eval graph moves it independently,
  // without touching the backend — so browsing history never mutates the
  // live game and can't trigger the engine's auto-move effect. Any action
  // that changes the live position (a move, undo, redo, new game) snaps it
  // back to follow the live pointer.
  const [viewPly, setViewPly] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [controlledBy, setControlledBy] = useState<Record<Side, "human" | "engine">>({
    w: "human",
    b: "human",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [engineReady, setEngineReady] = useState(true);

  useEffect(() => {
    void startNewGame();
  }, []);

  useEffect(() => {
    if (gameStatus !== "ongoing") return;
    if (controlledBy[sideToMove] !== "engine") return;
    if (busy) return;
    const t = setTimeout(() => void handleEngineMove(), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sideToMove, controlledBy, gameStatus, busy]);

  async function startNewGame() {
    setBusy(true);
    setError(null);
    try {
      const pos = await api.newGame();
      applyPosition(pos.side_to_move, pos.game_status, pos.winner, pos.in_check);
      setHistory([]);
      setPointer(0);
      setViewPly(0);
      setEngineReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEngineReady(false);
    } finally {
      setBusy(false);
    }
  }

  function applyPosition(
    newSide: Side,
    status: "ongoing" | "checkmate" | "stalemate",
    newWinner: Side | null,
    check: boolean,
  ) {
    setSideToMove(newSide);
    setGameStatus(status);
    setWinner(newWinner);
    setInCheck(check);
  }

  function recordResult(result: MoveResultResponse) {
    // A genuinely new move discards any undone continuation, mirroring the backend.
    applyPosition(result.side_to_move, result.game_status, result.winner, result.in_check);
    setHistory((h) => {
      const next = [...h.slice(0, pointer), result];
      setPointer(next.length);
      setViewPly(next.length);
      return next;
    });
  }

  /** Pure local view navigation — does NOT touch the backend or the live game,
   * so browsing history can never trigger the engine's auto-move effect. */
  function navigateTo(ply: number) {
    setViewPly(ply);
  }

  async function handleUndo() {
    if (busy || pointer === 0) return;
    setBusy(true);
    setError(null);
    try {
      const pos = await api.undo();
      applyPosition(pos.side_to_move, pos.game_status, pos.winner, pos.in_check);
      setPointer(pos.move_history.length);
      setViewPly(pos.move_history.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleRedo() {
    if (busy || pointer >= history.length) return;
    setBusy(true);
    setError(null);
    try {
      const pos = await api.redo();
      applyPosition(pos.side_to_move, pos.game_status, pos.winner, pos.in_check);
      setPointer(pos.move_history.length);
      setViewPly(pos.move_history.length);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleMove(from: string, to: string) {
    if (busy || gameStatus !== "ongoing") return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.makeMove(from, to);
      recordResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleEngineMove() {
    if (busy || gameStatus !== "ongoing") return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.engineMove();
      recordResult(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const moveEntries: MoveEntry[] = history.map((r, i) => ({
    ply: i + 1,
    side: otherSide(r.side_to_move),
    moveUci: r.move_uci,
    label: r.label,
    color: r.color,
    cpLoss: r.cp_loss,
    applied: i < pointer,
  }));

  // The move that produced the currently-*viewed* position (independent of the
  // live backend pointer — this is what makes browsing history not disturb the
  // live game or trigger the engine's auto-move effect).
  const current = viewPly > 0 ? history[viewPly - 1] : null;
  const isViewingLive = viewPly === pointer;

  const displayFen = current ? current.fen : START_FEN;

  const lastMove = current ? { from: current.move_uci.slice(0, 2), to: current.move_uci.slice(2) } : null;
  const suggestedMove =
    current && !current.played_matches_best && current.best_move_uci
      ? { from: current.best_move_uci.slice(0, 2), to: current.best_move_uci.slice(2) }
      : null;

  const evalPoints = history.map((r) => ({ evalCp: r.eval_cp, color: r.color }));

  // Only the live position can actually be played from — browsing history is
  // view-only. Click back to the latest move (or press 重做/悔棋) to resume play.
  const humanCanMove = isViewingLive && controlledBy[sideToMove] === "human" && gameStatus === "ongoing";
  const canUndo = pointer > 0;
  const canRedo = pointer < history.length;
  const canTryBest = gameStatus === "ongoing" && engineReady;

  return (
    <div style={{ fontFamily: "system-ui, sans-serif", padding: 20, maxWidth: 1100, margin: "0 auto" }}>
      <h1 style={{ fontSize: 22, marginBottom: 4 }}>象棋教练 · Xiangqi Move Coach</h1>
      <p style={{ color: "#777", marginTop: 0, fontSize: 13 }}>
        走一步棋，引擎会告诉你这步棋好不好、以及更好的选择。
      </p>

      {!engineReady && (
        <div style={{ background: "#fdecea", border: "1px solid #f5c6cb", padding: 10, borderRadius: 6, marginBottom: 12, fontSize: 13 }}>
          引擎不可用。请先运行 <code>scripts/setup_engine.sh</code> 下载 Pikafish，然后刷新页面。
        </div>
      )}
      {error && (
        <div style={{ background: "#fff4e5", border: "1px solid #ffd591", padding: 8, borderRadius: 6, marginBottom: 12, fontSize: 13 }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        <EvalBar evalCp={current?.eval_cp ?? 0} height={562} />

        <Board
          fen={displayFen}
          flipped={flipped}
          lastMove={lastMove}
          suggestedMove={suggestedMove}
          onMove={handleMove}
          disabled={!humanCanMove || busy}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 260 }}>
          <Controls
            controlledBy={controlledBy}
            onControlChange={(side, mode) => setControlledBy((c) => ({ ...c, [side]: mode }))}
            onNewGame={() => void startNewGame()}
            onFlip={() => setFlipped((f) => !f)}
            onLetEngineMove={() => void handleEngineMove()}
            onUndo={() => void handleUndo()}
            onRedo={() => void handleRedo()}
            onTryBest={() => void handleEngineMove()}
            canUndo={canUndo}
            canRedo={canRedo}
            canTryBest={canTryBest}
            sideToMove={sideToMove}
            busy={busy}
          />

          <div style={{ fontSize: 13 }}>
            {gameStatus === "checkmate" && (
              <div style={{ fontWeight: 700, color: "#c0392b" }}>
                将死！{winner === "w" ? "红方" : "黑方"}获胜。
              </div>
            )}
            {gameStatus === "ongoing" && (
              <div>
                轮到{sideToMove === "w" ? "红方" : "黑方"}{inCheck ? "（将军！）" : ""}
              </div>
            )}
            {!isViewingLive && (
              <div style={{ color: "#1a73e8", marginTop: 4 }}>
                正在查看{viewPly === 0 ? "开局" : `第 ${viewPly} 步`}的历史局面 ·{" "}
                <span
                  style={{ textDecoration: "underline", cursor: "pointer" }}
                  onClick={() => navigateTo(pointer)}
                >
                  返回当前对局
                </span>
              </div>
            )}
          </div>

          <MoveList moves={moveEntries} currentPly={viewPly > 0 ? viewPly : null} onSelect={navigateTo} />
        </div>
      </div>

      <div style={{ display: "flex", gap: 24, marginTop: 20, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>评估曲线</h3>
          <EvalGraph points={evalPoints} selectedIndex={viewPly > 0 ? viewPly - 1 : null} onSelect={(i) => navigateTo(i + 1)} />
        </div>
        <div style={{ flex: 1, minWidth: 320 }}>
          <ConceptPanel
            label={current?.label ?? null}
            color={current?.color ?? null}
            explanation={current?.explanation ?? null}
            openingName={current?.opening_name ?? null}
          />
        </div>
      </div>
    </div>
  );
}
