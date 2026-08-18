interface EvalPoint {
  evalCp: number | null;
  color: string;
}

interface EvalGraphProps {
  points: EvalPoint[];
  width?: number;
  height?: number;
  onSelect?: (index: number) => void;
  selectedIndex?: number | null;
}

const CAP = 800;

export function EvalGraph({ points, width = 320, height = 90, onSelect, selectedIndex }: EvalGraphProps) {
  if (points.length === 0) {
    return <div style={{ width, height, color: "#999", fontSize: 12 }}>暂无走子记录</div>;
  }
  const stepX = points.length > 1 ? width / (points.length - 1) : width;

  function yFor(cp: number | null): number {
    const clamped = Math.max(-CAP, Math.min(CAP, cp ?? 0));
    const frac = 0.5 - clamped / (CAP * 2); // higher eval for red -> lower y (near bottom of svg = red side)
    return frac * height;
  }

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${i * stepX} ${yFor(p.evalCp)}`)
    .join(" ");

  return (
    <svg width={width} height={height} style={{ background: "#f5f0e6", borderRadius: 6, border: "1px solid #ddd" }}>
      <line x1={0} y1={height / 2} x2={width} y2={height / 2} stroke="#bbb" strokeDasharray="3,3" />
      <path d={path} fill="none" stroke="#555" strokeWidth={1.5} />
      {points.map((p, i) => (
        <circle
          key={i}
          cx={i * stepX}
          cy={yFor(p.evalCp)}
          r={selectedIndex === i ? 5 : 3}
          fill={p.color}
          stroke={selectedIndex === i ? "#2f6fed" : "none"}
          strokeWidth={2}
          style={{ cursor: onSelect ? "pointer" : "default" }}
          onClick={() => onSelect?.(i)}
        />
      ))}
    </svg>
  );
}
