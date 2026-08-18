interface ConceptPanelProps {
  label: string | null;
  color: string | null;
  explanation: string | null;
  openingName: string | null;
}

export function ConceptPanel({ label, color, explanation, openingName }: ConceptPanelProps) {
  return (
    <div style={{ border: "1px solid #ddd", borderRadius: 6, padding: 14, minHeight: 120, background: "#fffdf8" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>讲解</h3>
        {label && (
          <span
            style={{
              background: color ?? "#888",
              color: "white",
              borderRadius: 4,
              padding: "2px 8px",
              fontSize: 12,
            }}
          >
            {label}
          </span>
        )}
        {openingName && (
          <span style={{ color: "#888", fontSize: 12 }}>开局：{openingName}</span>
        )}
      </div>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7, color: "#333" }}>
        {explanation ?? "走一步棋，这里会显示对这步棋的讲解。"}
      </p>
    </div>
  );
}
