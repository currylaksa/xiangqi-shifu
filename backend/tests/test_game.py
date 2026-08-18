import pytest

from app.engine.ucci import PvLine
from app.game import GameSession, IllegalMoveError


class FakeEngine:
    """Minimal engine stub so game-state/history logic can be tested without
    spawning the real Pikafish binary."""

    def is_running(self) -> bool:
        return True

    def new_game(self) -> None:
        pass

    def analyze(self, fen, moves=None, depth=14, movetime_ms=None, multipv=3) -> list[PvLine]:
        return [PvLine(multipv=1, score_cp=0, score_mate=None, pv=[])]


@pytest.fixture
def session() -> GameSession:
    s = GameSession(FakeEngine())
    s.new_game()
    return s


def test_undo_reverts_board_and_history(session: GameSession):
    r1 = session.make_move("c3", "c4")
    r2 = session.make_move("c6", "c5")
    assert session.move_history == ["c3c4", "c6c5"]

    result = session.undo()
    assert result["move_history"] == ["c3c4"]
    assert result["future_moves"] == ["c6c5"]
    assert result["fen"] == r1["fen"]
    assert result["fen"] != r2["fen"]


def test_redo_restores_undone_move(session: GameSession):
    session.make_move("c3", "c4")
    r2 = session.make_move("c6", "c5")
    session.undo()

    result = session.redo()
    assert result["move_history"] == ["c3c4", "c6c5"]
    assert result["future_moves"] == []
    assert result["fen"] == r2["fen"]


def test_undo_with_empty_history_raises(session: GameSession):
    with pytest.raises(IllegalMoveError):
        session.undo()


def test_redo_with_empty_redo_stack_raises(session: GameSession):
    session.make_move("c3", "c4")
    with pytest.raises(IllegalMoveError):
        session.redo()


def test_playing_new_move_after_undo_discards_old_future(session: GameSession):
    session.make_move("c3", "c4")
    session.make_move("c6", "c5")
    session.undo()  # move_history=["c3c4"], redo_stack=["c6c5"]

    result = session.make_move("h9", "g7")  # a different, genuinely new black move
    assert result["move_uci"] == "h9g7"
    assert session.move_history == ["c3c4", "h9g7"]

    payload = session.position_payload()
    assert payload["future_moves"] == []


def test_goto_navigates_to_arbitrary_ply(session: GameSession):
    session.make_move("c3", "c4")
    session.make_move("c6", "c5")
    session.make_move("h2", "e2")

    result = session.goto(1)
    assert result["move_history"] == ["c3c4"]
    assert result["future_moves"] == ["c6c5", "h2e2"]

    result = session.goto(3)
    assert result["move_history"] == ["c3c4", "c6c5", "h2e2"]
    assert result["future_moves"] == []

    result = session.goto(0)
    assert result["move_history"] == []
    assert result["future_moves"] == ["c3c4", "c6c5", "h2e2"]


def test_goto_out_of_range_raises(session: GameSession):
    session.make_move("c3", "c4")
    with pytest.raises(IllegalMoveError):
        session.goto(5)
    with pytest.raises(IllegalMoveError):
        session.goto(-1)
