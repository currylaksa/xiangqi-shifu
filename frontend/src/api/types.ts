export type Side = "w" | "b";

export interface PvLine {
  multipv: number;
  score_cp: number | null;
  score_mate: number | null;
  pv: string[];
}

export interface Tactic {
  kind: string;
  side: Side;
  piece: string;
  piece_name: string;
  square: string;
  targets: string[];
}

export interface PositionResponse {
  fen: string;
  side_to_move: Side;
  game_status: "ongoing" | "checkmate" | "stalemate";
  in_check: boolean;
  winner: Side | null;
  move_history: string[];
  future_moves: string[];
  lines: PvLine[];
}

export interface MoveResultResponse {
  fen: string;
  side_to_move: Side;
  move_uci: string;
  played_matches_best: boolean;
  best_move_uci: string | null;
  label: string;
  label_en: string;
  color: string;
  cp_loss: number;
  eval_cp: number | null;
  lines: PvLine[];
  explanation: string;
  tactics: Tactic[];
  opening_name: string | null;
  opening_note: string | null;
  in_book: boolean;
  game_status: "ongoing" | "checkmate" | "stalemate";
  in_check: boolean;
  winner: Side | null;
}
