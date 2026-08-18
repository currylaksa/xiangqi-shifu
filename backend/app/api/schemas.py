from __future__ import annotations

from pydantic import BaseModel


class NewGameRequest(BaseModel):
    fen: str | None = None


class MoveRequest(BaseModel):
    from_sq: str  # e.g. "h2"
    to_sq: str    # e.g. "e2"


class GotoRequest(BaseModel):
    ply: int  # 0 = starting position


class PvLineOut(BaseModel):
    multipv: int
    score_cp: int | None
    score_mate: int | None
    pv: list[str]


class TacticOut(BaseModel):
    kind: str
    side: str
    piece: str
    piece_name: str
    square: str
    targets: list[str]


class MoveResultResponse(BaseModel):
    fen: str
    side_to_move: str
    move_uci: str
    played_matches_best: bool
    best_move_uci: str | None
    label: str
    label_en: str
    color: str
    cp_loss: int
    eval_cp: int | None
    lines: list[PvLineOut]
    explanation: str
    tactics: list[TacticOut]
    opening_name: str | None
    opening_note: str | None
    in_book: bool
    game_status: str
    in_check: bool
    winner: str | None


class PositionResponse(BaseModel):
    fen: str
    side_to_move: str
    game_status: str
    in_check: bool
    winner: str | None
    move_history: list[str]
    future_moves: list[str]
    lines: list[PvLineOut]
