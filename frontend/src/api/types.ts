export type Side = "w" | "b";

export type GameStatus =
  | "ongoing"
  | "checkmate"
  | "stalemate"
  | "draw_repetition"
  | "perpetual_loss";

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
  square_chinese: string | null;
  targets: string[];
  targets_chinese: string[] | null;
}

/** One of the engine's top choices for the position *before* the played move.
 * `score_cp` / `score_mate` are from the MOVER's point of view (see api-contract.md). */
export interface Candidate {
  rank: number;
  move_uci: string;
  move_chinese: string | null;
  score_cp: number | null;
  score_mate: number | null;
  pv_uci: string[];
  pv_chinese: (string | null)[];
  is_played: boolean;
}

export interface PositionResponse {
  fen: string;
  side_to_move: Side;
  game_status: GameStatus;
  in_check: boolean;
  winner: Side | null;
  result_note: string | null;
  move_history: string[];
  move_history_chinese: (string | null)[];
  future_moves: string[];
  lines: PvLine[];
}

export interface MoveResultResponse {
  fen: string;
  side_to_move: Side;
  move_uci: string;
  move_chinese: string | null;
  played_matches_best: boolean;
  best_move_uci: string | null;
  best_move_chinese: string | null;
  label: string;
  label_en: string;
  color: string;
  cp_loss: number;
  eval_cp: number | null;
  candidates: Candidate[];
  why_better: string | null;
  move_merit: string | null;
  explanation: string;
  tactics: Tactic[];
  opening_name: string | null;
  opening_note: string | null;
  in_book: boolean;
  left_book_now: boolean;
  game_status: GameStatus;
  result_note: string | null;
  in_check: boolean;
  winner: Side | null;
}
