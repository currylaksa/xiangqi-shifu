from __future__ import annotations

from pydantic import BaseModel


class NewGameRequest(BaseModel):
    fen: str | None = None


class MoveRequest(BaseModel):
    from_sq: str  # e.g. "h2"
    to_sq: str    # e.g. "e2"


class GotoRequest(BaseModel):
    ply: int  # 0 = starting position


class StepRequest(BaseModel):
    """悔棋/重做 request. Multi-ply matters because in an engine game a single
    undo lands on the engine's turn, which would simply be replayed."""
    plies: int = 1


class PvLineOut(BaseModel):
    multipv: int
    score_cp: int | None
    score_mate: int | None
    pv: list[str]


class CandidateOut(BaseModel):
    """One of the engine's top choices for the position BEFORE the move.
    Scores are from the MOVER's point of view (positive = good for them)."""
    rank: int
    move_uci: str
    move_chinese: str | None
    score_cp: int | None
    score_mate: int | None
    pv_uci: list[str]
    pv_chinese: list[str]
    is_played: bool


class TacticOut(BaseModel):
    kind: str
    side: str
    piece: str
    piece_name: str
    square: str
    square_chinese: str
    targets: list[str]
    targets_chinese: list[str]


class MoveResultResponse(BaseModel):
    fen: str
    side_to_move: str
    move_uci: str
    move_chinese: str
    played_matches_best: bool
    best_move_uci: str | None
    best_move_chinese: str | None
    label: str
    label_en: str
    color: str
    cp_loss: int
    eval_cp: int | None
    candidates: list[CandidateOut]
    why_better: str | None
    move_merit: str | None
    lines: list[PvLineOut]
    explanation: str
    tactics: list[TacticOut]
    opening_name: str | None
    opening_note: str | None
    in_book: bool
    left_book_now: bool
    game_status: str
    result_note: str | None
    in_check: bool
    winner: str | None


class PositionResponse(BaseModel):
    fen: str
    side_to_move: str
    game_status: str
    in_check: bool
    winner: str | None
    result_note: str | None
    move_history: list[str]
    move_history_chinese: list[str]
    future_moves: list[str]
    lines: list[PvLineOut]
