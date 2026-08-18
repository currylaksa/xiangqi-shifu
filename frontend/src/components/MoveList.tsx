export interface MoveEntry {
  ply: number;
  side: "w" | "b";
  moveUci: string;
  label: string;
  color: string;
  cpLoss: number;
}

interface MoveListProps {
  moves: MoveEntry[];
  selectedPly: number | null;
  onSelect: (ply: number) => void;
}

export function MoveList({ moves, selectedPly, onSelect }: MoveListProps) {
  return (
    <div style={{ maxHeight: 420, overflowY: "auto", border: "1px solid #ddd", borderRadius: 6 }}>
      {moves.length === 0 && <div style={{ padding: 12, color: "#999", fontSize: 13 }}>还没有走子</div>}
      {moves.map((m) => (
        <div
          key={m.ply}
          onClick={() => onSelect(m.ply)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "6px 10px",
            cursor: "pointer",
            background: selectedPly === m.ply ? "#eef4ff" : "transparent",
            borderBottom: "1px solid #eee",
            fontSize: 13,
          }}
        >
          <span style={{ color: "#888", width: 26 }}>{m.ply}.</span>
          <span style={{ width: 20 }}>{m.side === "w" ? "红" : "黑"}</span>
          <span style={{ fontFamily: "monospace", flex: 1 }}>
            {m.moveUci.slice(0, 2)}→{m.moveUci.slice(2)}
          </span>
          <span
            style={{
              background: m.color,
              color: "white",
              borderRadius: 4,
              padding: "1px 6px",
              fontSize: 12,
              minWidth: 44,
              textAlign: "center",
            }}
          >
            {m.label}
          </span>
        </div>
      ))}
    </div>
  );
}
