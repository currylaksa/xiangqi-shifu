import { Board } from "./components/Board";
import { CandidatePanel } from "./components/CandidatePanel";
import { ConceptPanel } from "./components/ConceptPanel";
import { Controls } from "./components/Controls";
import { EvalBar } from "./components/EvalBar";
import { EvalGraph } from "./components/EvalGraph";
import { GameStatus } from "./components/GameStatus";
import { MoveList, type MoveEntry } from "./components/MoveList";
import { useBoardFit } from "./state/useBoardFit";
import { useGame } from "./state/useGame";

export default function App() {
  const g = useGame();
  const boardHeight = useBoardFit();

  const moveEntries: MoveEntry[] = g.moves.map((r, i) => ({
    ply: i + 1,
    side: g.otherSide(r.side_to_move),
    moveUci: r.move_uci,
    moveChinese: r.move_chinese,
    label: r.label,
    color: r.color,
    cpLoss: r.cp_loss,
    applied: i < g.pointer,
  }));

  const current = g.current;
  const lastMove = current
    ? { from: current.move_uci.slice(0, 2), to: current.move_uci.slice(2) }
    : null;
  const suggestedMove =
    current && !current.played_matches_best && current.best_move_uci
      ? { from: current.best_move_uci.slice(0, 2), to: current.best_move_uci.slice(2) }
      : null;

  const evalPoints = g.moves.map((r) => ({ evalCp: r.eval_cp, color: r.color }));
  const enginePaused = !g.autoPlayArmed && g.controlledBy[g.sideToMove] === "engine";

  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">象棋教练 · Xiangqi Move Coach</h1>
        <p className="app__subtitle">走一步棋，引擎会告诉你这步棋好不好、以及更好的选择。</p>
      </header>

      {!g.engineReady && (
        <div className="banner banner--error">
          引擎不可用。请先运行 <code>scripts/setup_engine.sh</code> 下载 Pikafish，然后刷新页面。
        </div>
      )}
      {g.error && <div className="banner banner--warn">{g.error}</div>}

      <div className="layout">
        <div className="layout__board">
          <EvalBar evalCp={current?.eval_cp ?? 0} height={boardHeight} />
          <Board
            fen={g.displayFen}
            flipped={g.flipped}
            lastMove={lastMove}
            suggestedMove={suggestedMove}
            onMove={g.playMove}
            disabled={!g.humanCanMove || g.busy}
            height={boardHeight}
          />
        </div>

        <div className="layout__teach">
          <div className="layout__scroll">
            <ConceptPanel move={current} />
            <CandidatePanel candidates={current?.candidates ?? []} />
          </div>
        </div>

        <div className="layout__side">
          <Controls
            controlledBy={g.controlledBy}
            onControlChange={g.setController}
            onNewGame={() => void g.startNewGame()}
            onFlip={g.toggleFlip}
            onUndo={() => void g.undo()}
            onRedo={() => void g.redo()}
            onEngineMove={() => void g.engineMove()}
            canUndo={g.canUndo}
            canRedo={g.canRedo}
            canEngineMove={g.gameStatus === "ongoing" && g.engineReady && g.isViewingLive}
            sideToMove={g.sideToMove}
            busy={g.busy}
          />

          <GameStatus
            status={g.gameStatus}
            winner={g.winner}
            inCheck={g.inCheck}
            sideToMove={g.sideToMove}
            resultNote={g.resultNote}
            isViewingLive={g.isViewingLive}
            viewPly={g.viewPly}
            onReturnToLive={() => g.viewPlyAt(g.pointer)}
            enginePaused={enginePaused}
          />

          <MoveList
            moves={moveEntries}
            currentPly={g.viewPly > 0 ? g.viewPly : null}
            onSelect={g.viewPlyAt}
          />

          <div className="card card--graph">
            <h3 className="card__title">评估曲线</h3>
            <EvalGraph
              points={evalPoints}
              width={210}
              selectedIndex={g.viewPly > 0 ? g.viewPly - 1 : null}
              onSelect={(i) => g.viewPlyAt(i + 1)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
