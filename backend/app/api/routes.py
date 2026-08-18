from __future__ import annotations

import os

from fastapi import APIRouter, HTTPException

from ..engine.ucci import EngineNotAvailable, UCCIEngine
from ..game import GameSession, IllegalMoveError
from .schemas import (
    GotoRequest,
    MoveRequest,
    MoveResultResponse,
    NewGameRequest,
    PositionResponse,
    StepRequest,
)

router = APIRouter()

_DEFAULT_ENGINE_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
    "engine", "pikafish",
)
ENGINE_PATH = os.environ.get("ENGINE_PATH", _DEFAULT_ENGINE_PATH)

_engine = UCCIEngine(ENGINE_PATH)
_session = GameSession(_engine)


def _ensure_engine() -> None:
    if not _engine.is_running():
        try:
            _engine.start()
        except EngineNotAvailable as e:
            raise HTTPException(
                status_code=503,
                detail=f"引擎不可用（Engine not available）: {e}. "
                        f"请运行 scripts/setup_engine.sh 下载 Pikafish，或设置环境变量 ENGINE_PATH。",
            ) from e


def start_engine_quietly() -> None:
    """Called from the app lifespan. The server is allowed to come up without
    an engine; individual endpoints then answer 503 with setup instructions."""
    try:
        _ensure_engine()
    except HTTPException:
        pass


def shutdown_engine() -> None:
    _engine.stop()


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "engine_running": _engine.is_running(), "engine_path": ENGINE_PATH}


@router.post("/game/new", response_model=PositionResponse)
def new_game(req: NewGameRequest) -> dict:
    _ensure_engine()
    _session.new_game(req.fen)
    return _session.position_payload()


@router.get("/game/position", response_model=PositionResponse)
def get_position() -> dict:
    _ensure_engine()
    return _session.position_payload()


@router.post("/game/move", response_model=MoveResultResponse)
def make_move(req: MoveRequest) -> dict:
    _ensure_engine()
    try:
        return _session.make_move(req.from_sq, req.to_sq)
    except IllegalMoveError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/game/engine_move", response_model=MoveResultResponse)
def engine_move() -> dict:
    _ensure_engine()
    try:
        return _session.engine_move()
    except IllegalMoveError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/game/undo", response_model=PositionResponse)
def undo_move(req: StepRequest | None = None) -> dict:
    """悔棋：回退 plies 步（默认一步）。"""
    _ensure_engine()
    try:
        return _session.undo((req or StepRequest()).plies)
    except IllegalMoveError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/game/redo", response_model=PositionResponse)
def redo_move(req: StepRequest | None = None) -> dict:
    """重做：恢复被悔掉的 plies 步（默认一步）。"""
    _ensure_engine()
    try:
        return _session.redo((req or StepRequest()).plies)
    except IllegalMoveError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/game/goto", response_model=PositionResponse)
def goto_ply(req: GotoRequest) -> dict:
    """跳转到走子历史中的第 ply 步（0 = 起始局面）。"""
    _ensure_engine()
    try:
        return _session.goto(req.ply)
    except IllegalMoveError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
