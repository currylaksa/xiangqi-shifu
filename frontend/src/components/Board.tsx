import { useState } from "react";
import type { Grid } from "../board/fen";
import { parseFen, squareName, squareToRC } from "../board/fen";
import { Piece } from "./Piece";

const CELL = 58;
const MARGIN = 34;
const COLS = 9;
const ROWS = 10;
const WIDTH = MARGIN * 2 + (COLS - 1) * CELL;
const HEIGHT = MARGIN * 2 + (ROWS - 1) * CELL;

interface BoardProps {
  fen: string;
  flipped: boolean;
  lastMove?: { from: string; to: string } | null;
  suggestedMove?: { from: string; to: string } | null;
  onMove: (from: string, to: string) => void;
  disabled?: boolean;
}

function pointToPixel(row: number, col: number, flipped: boolean) {
  const r = flipped ? ROWS - 1 - row : row;
  const c = flipped ? COLS - 1 - col : col;
  return { x: MARGIN + c * CELL, y: MARGIN + r * CELL };
}

export function Board({ fen, flipped, lastMove, suggestedMove, onMove, disabled }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const grid: Grid = parseFen(fen);

  function handleSquareClick(square: string) {
    if (disabled) return;
    const [row, col] = squareToRC(square);
    const piece = grid[row][col];
    if (selected === square) {
      setSelected(null);
      return;
    }
    if (selected) {
      onMove(selected, square);
      setSelected(null);
      return;
    }
    if (piece) {
      setSelected(square);
    }
  }

  const vLines = [];
  for (let c = 0; c < COLS; c++) {
    const top = pointToPixel(0, c, flipped);
    const bottom = pointToPixel(9, c, flipped);
    // outer files run the full height; inner files (b,c,g,h analog) break at the river
    const isEdge = c === 0 || c === COLS - 1;
    if (isEdge) {
      vLines.push(<line key={`v${c}`} x1={top.x} y1={top.y} x2={bottom.x} y2={bottom.y} stroke="#5a4632" strokeWidth={1.5} />);
    } else {
      const midTop = pointToPixel(4, c, flipped);
      const midBottom = pointToPixel(5, c, flipped);
      vLines.push(
        <line key={`v${c}a`} x1={top.x} y1={top.y} x2={midTop.x} y2={midTop.y} stroke="#5a4632" strokeWidth={1.5} />,
        <line key={`v${c}b`} x1={midBottom.x} y1={midBottom.y} x2={bottom.x} y2={bottom.y} stroke="#5a4632" strokeWidth={1.5} />,
      );
    }
  }

  const hLines = [];
  for (let r = 0; r < ROWS; r++) {
    const left = pointToPixel(r, 0, flipped);
    const right = pointToPixel(r, COLS - 1, flipped);
    hLines.push(<line key={`h${r}`} x1={left.x} y1={left.y} x2={right.x} y2={right.y} stroke="#5a4632" strokeWidth={1.5} />);
  }

  function palaceDiagonals(rowTop: number, rowBottom: number) {
    const a = pointToPixel(rowTop, 3, flipped);
    const b = pointToPixel(rowBottom, 5, flipped);
    const c = pointToPixel(rowTop, 5, flipped);
    const d = pointToPixel(rowBottom, 3, flipped);
    return (
      <>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#5a4632" strokeWidth={1.5} />
        <line x1={c.x} y1={c.y} x2={d.x} y2={d.y} stroke="#5a4632" strokeWidth={1.5} />
      </>
    );
  }

  const riverY = (pointToPixel(4, 0, flipped).y + pointToPixel(5, 0, flipped).y) / 2;

  const pieces = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = grid[r][c];
      if (!p) continue;
      const sq = squareName(r, c);
      const { x, y } = pointToPixel(r, c, flipped);
      pieces.push(
        <Piece key={sq} piece={p} x={x} y={y} r={CELL * 0.42} selected={selected === sq} onClick={() => handleSquareClick(sq)} />,
      );
    }
  }

  const clickTargets = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sq = squareName(r, c);
      const { x, y } = pointToPixel(r, c, flipped);
      clickTargets.push(
        <circle
          key={`ct${sq}`}
          cx={x}
          cy={y}
          r={CELL * 0.46}
          fill="transparent"
          onClick={() => handleSquareClick(sq)}
          style={{ cursor: disabled ? "default" : "pointer" }}
        />,
      );
    }
  }

  function markerAt(square: string | undefined, color: string, key: string) {
    if (!square) return null;
    const [row, col] = squareToRC(square);
    const { x, y } = pointToPixel(row, col, flipped);
    return <rect key={key} x={x - CELL * 0.46} y={y - CELL * 0.46} width={CELL * 0.92} height={CELL * 0.92} fill="none" stroke={color} strokeWidth={3} rx={6} />;
  }

  function arrow(from: string | undefined, to: string | undefined, color: string) {
    if (!from || !to) return null;
    const [fr, fc] = squareToRC(from);
    const [tr, tc] = squareToRC(to);
    const p1 = pointToPixel(fr, fc, flipped);
    const p2 = pointToPixel(tr, tc, flipped);
    return (
      <line
        x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y}
        stroke={color} strokeWidth={5} strokeLinecap="round" opacity={0.75}
        markerEnd="url(#arrowhead)"
      />
    );
  }

  return (
    <svg width={WIDTH} height={HEIGHT} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} style={{ background: "#e8d3a3", borderRadius: 8 }}>
      <defs>
        <marker id="arrowhead" markerWidth={10} markerHeight={10} refX={7} refY={5} orient="auto">
          <polygon points="0,0 10,5 0,10" fill="#2f6fed" opacity={0.85} />
        </marker>
      </defs>
      <rect x={MARGIN - 12} y={riverY - CELL / 2} width={WIDTH - (MARGIN - 12) * 2} height={CELL} fill="#dcc493" />
      {vLines}
      {hLines}
      {palaceDiagonals(0, 2)}
      {palaceDiagonals(7, 9)}
      <text x={WIDTH * 0.28} y={riverY + 6} textAnchor="middle" fontSize={20} fill="#7a6440" style={{ userSelect: "none" }}>楚河</text>
      <text x={WIDTH * 0.72} y={riverY + 6} textAnchor="middle" fontSize={20} fill="#7a6440" style={{ userSelect: "none" }}>漢界</text>
      {markerAt(lastMove?.from, "#7a9c59", "lm-from")}
      {markerAt(lastMove?.to, "#7a9c59", "lm-to")}
      {arrow(suggestedMove?.from, suggestedMove?.to, "#2f6fed")}
      {clickTargets}
      {pieces}
    </svg>
  );
}
