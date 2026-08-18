import type { Side } from "../api/types";

interface ControlsProps {
  controlledBy: Record<Side, "human" | "engine">;
  onControlChange: (side: Side, mode: "human" | "engine") => void;
  onNewGame: () => void;
  onFlip: () => void;
  onLetEngineMove: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onTryBest: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canTryBest: boolean;
  sideToMove: Side;
  busy: boolean;
}

export function Controls({
  controlledBy,
  onControlChange,
  onNewGame,
  onFlip,
  onLetEngineMove,
  onUndo,
  onRedo,
  onTryBest,
  canUndo,
  canRedo,
  canTryBest,
  sideToMove,
  busy,
}: ControlsProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={onNewGame} disabled={busy}>新对局</button>
        <button onClick={onFlip}>翻转棋盘</button>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={onUndo} disabled={busy || !canUndo} title="悔棋：回退一步">
          ↩ 悔棋
        </button>
        <button onClick={onRedo} disabled={busy || !canRedo} title="重做：恢复被悔掉的一步">
          ↪ 重做
        </button>
      </div>
      <button onClick={onTryBest} disabled={busy || !canTryBest} title="让引擎替当前一方走出最佳着法">
        ★ 试最佳走法
      </button>
      <div style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
        {(["w", "b"] as Side[]).map((side) => (
          <label key={side} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 30 }}>{side === "w" ? "红方" : "黑方"}</span>
            <select
              value={controlledBy[side]}
              onChange={(e) => onControlChange(side, e.target.value as "human" | "engine")}
            >
              <option value="human">我来走</option>
              <option value="engine">引擎</option>
            </select>
          </label>
        ))}
      </div>
      {controlledBy[sideToMove] === "engine" && (
        <button onClick={onLetEngineMove} disabled={busy}>
          让引擎走这步 ({sideToMove === "w" ? "红" : "黑"})
        </button>
      )}
    </div>
  );
}
