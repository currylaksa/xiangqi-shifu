import type { Side } from "../api/types";

export interface MoveEntry {
  ply: number;
  side: Side;
  moveUci: string;
  moveChinese: string | null;
  label: string;
  color: string;
  cpLoss: number;
  /** Whether this move is currently applied to the live board (vs. undone). */
  applied: boolean;
}

interface MoveListProps {
  moves: MoveEntry[];
  /** ply of the move that produced the currently-displayed position, or null at the start. */
  currentPly: number | null;
  onSelect: (ply: number) => void;
}

export function MoveList({ moves, currentPly, onSelect }: MoveListProps) {
  return (
    <div className="movelist">
      {moves.length === 0 && <div className="movelist__empty">还没有走子</div>}
      {moves.map((m) => (
        <div
          key={m.ply}
          onClick={() => onSelect(m.ply)}
          title="点击查看这一步的局面和讲解"
          className={[
            "movelist__row",
            currentPly === m.ply ? "movelist__row--current" : "",
            m.applied ? "" : "movelist__row--undone",
          ].filter(Boolean).join(" ")}
        >
          <span className="movelist__ply">{m.ply}.</span>
          <span className={`movelist__side movelist__side--${m.side}`}>
            {m.side === "w" ? "红" : "黑"}
          </span>
          <span className="movelist__cn">
            {m.moveChinese ?? m.moveUci}{" "}
            <span className="movelist__uci">{m.moveUci}</span>
          </span>
          <span className="badge" style={{ background: m.color }}>{m.label}</span>
        </div>
      ))}
    </div>
  );
}
