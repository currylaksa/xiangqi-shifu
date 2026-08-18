import type { Side } from "../api/types";

interface ControlsProps {
  controlledBy: Record<Side, "human" | "engine">;
  onControlChange: (side: Side, mode: "human" | "engine") => void;
  onNewGame: () => void;
  onFlip: () => void;
  onLetEngineMove: () => void;
  sideToMove: Side;
  busy: boolean;
}

export function Controls({
  controlledBy,
  onControlChange,
  onNewGame,
  onFlip,
  onLetEngineMove,
  sideToMove,
  busy,
}: ControlsProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8 }}>
        <button onClick={onNewGame} disabled={busy}>新对局</button>
        <button onClick={onFlip}>翻转棋盘</button>
      </div>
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
