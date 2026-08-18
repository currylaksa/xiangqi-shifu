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
  const [fen, setFen] = useState(START_FEN);
  const [sideToMove, setSideToMove] = useState<Side>("w");
  const [gameStatus, setGameStatus] = useState<"ongoing" | "checkmate" | "stalemate">("ongoing");
  const [winner, setWinner] = useState<Side | null>(null);
  const [inCheck, setInCheck] = useState(false);

  const [history, setHistory] = useState<MoveResultResponse[]>([]);
  const [selectedPly, setSelectedPly] = useState<number | null>(null);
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
      applyPosition(pos.fen, pos.side_to_move, pos.game_status, pos.winner, pos.in_check);
      setHistory([]);
      setSelectedPly(null);
      setEngineReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEngineReady(false);
    } finally {
      setBusy(false);
    }
  }

  function applyPosition(
    newFen: string,
    newSide: Side,
    status: "ongoing" | "checkmate" | "stalemate",
    newWinner: Side | null,
    check: boolean,
  ) {
    setFen(newFen);
    setSideToMove(newSide);
    setGameStatus(status);
    setWinner(newWinner);
    setInCheck(check);
  }

  function recordResult(result: MoveResultResponse) {
    applyPosition(result.fen, result.side_to_move, result.game_status, result.winner, result.in_check);
    setHistory((h) => {
      const next = [...h, result];
      setSelectedPly(next.length);
      return next;
    });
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
  }));

  const selected = selectedPly !== null ? history[selectedPly - 1] : null;
  const latest = history.length > 0 ? history[history.length - 1] : null;

  const lastMove = latest ? { from: latest.move_uci.slice(0, 2), to: latest.move_uci.slice(2) } : null;
  const suggestedMove =
    selected && !selected.played_matches_best && selected.best_move_uci
      ? { from: selected.best_move_uci.slice(0, 2), to: selected.best_move_uci.slice(2) }
      : null;

  const evalPoints = history.map((r) => ({ evalCp: r.eval_cp, color: r.color }));

  const humanCanMove = controlledBy[sideToMove] === "human" && gameStatus === "ongoing";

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
        <EvalBar evalCp={latest?.eval_cp ?? 0} height={562} />

        <Board
          fen={fen}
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
          </div>

          <MoveList moves={moveEntries} selectedPly={selectedPly} onSelect={setSelectedPly} />
        </div>
      </div>

      <div style={{ display: "flex", gap: 24, marginTop: 20, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <h3 style={{ fontSize: 14, marginBottom: 6 }}>评估曲线</h3>
          <EvalGraph points={evalPoints} selectedIndex={selectedPly !== null ? selectedPly - 1 : null} onSelect={(i) => setSelectedPly(i + 1)} />
        </div>
        <div style={{ flex: 1, minWidth: 320 }}>
          <ConceptPanel
            label={selected?.label ?? null}
            color={selected?.color ?? null}
            explanation={selected?.explanation ?? null}
            openingName={selected?.opening_name ?? null}
          />
        </div>
      </div>
    </div>
  );
}
