import type { Side } from "../api/types";
import type { Controller } from "../state/useGame";

interface ControlsProps {
  controlledBy: Record<Side, Controller>;
  onControlChange: (side: Side, mode: Controller) => void;
  onNewGame: () => void;
  onFlip: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onEngineMove: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canEngineMove: boolean;
  sideToMove: Side;
  busy: boolean;
}

export function Controls({
  controlledBy,
  onControlChange,
  onNewGame,
  onFlip,
  onUndo,
  onRedo,
  onEngineMove,
  canUndo,
  canRedo,
  canEngineMove,
  sideToMove,
  busy,
}: ControlsProps) {
  return (
    <div className="card">
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="btn-row">
          <button className="btn" onClick={onNewGame} disabled={busy}>新对局</button>
          <button className="btn" onClick={onFlip}>翻转棋盘</button>
        </div>
        <div className="btn-row">
          <button className="btn" onClick={onUndo} disabled={busy || !canUndo} title="悔棋：退回到你自己的一步">
            ↩ 悔棋
          </button>
          <button className="btn" onClick={onRedo} disabled={busy || !canRedo} title="重做：恢复被悔掉的一步">
            ↪ 重做
          </button>
        </div>
        <button
          className="btn btn--primary"
          onClick={onEngineMove}
          disabled={busy || !canEngineMove}
          title="让引擎替当前一方走出它认为最好的一步"
        >
          ★ 试最佳走法（{sideToMove === "w" ? "红" : "黑"}）
        </button>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
          {(["w", "b"] as Side[]).map((side) => (
            <label key={side} className="control-row">
              <span style={{ width: 32 }}>{side === "w" ? "红方" : "黑方"}</span>
              <select
                value={controlledBy[side]}
                onChange={(e) => onControlChange(side, e.target.value as Controller)}
              >
                <option value="human">我来走</option>
                <option value="engine">引擎</option>
              </select>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
