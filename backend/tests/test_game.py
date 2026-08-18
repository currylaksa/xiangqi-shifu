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


# --------------------------------------------------------------------------
# Multi-ply 悔棋/重做. A single undo in an engine game lands on the engine's
# turn, which the frontend would simply have replayed — so stepping back two
# plies to the player's own turn has to work.
# --------------------------------------------------------------------------

def test_undo_multiple_plies(session: GameSession):
    r1 = session.make_move("c3", "c4")
    session.make_move("c6", "c5")
    session.make_move("h2", "e2")

    result = session.undo(2)
    assert result["move_history"] == ["c3c4"]
    assert result["fen"] == r1["fen"]
    assert result["future_moves"] == ["c6c5", "h2e2"]


def test_redo_multiple_plies(session: GameSession):
    session.make_move("c3", "c4")
    session.make_move("c6", "c5")
    r3 = session.make_move("h2", "e2")
    session.undo(2)

    result = session.redo(2)
    assert result["move_history"] == ["c3c4", "c6c5", "h2e2"]
    assert result["fen"] == r3["fen"]
    assert result["future_moves"] == []


def test_undo_more_plies_than_played_raises(session: GameSession):
    session.make_move("c3", "c4")
    with pytest.raises(IllegalMoveError):
        session.undo(2)
    # ...and the session is untouched by the failed attempt.
    assert session.move_history == ["c3c4"]


def test_undo_zero_or_negative_plies_raises(session: GameSession):
    session.make_move("c3", "c4")
    with pytest.raises(IllegalMoveError):
        session.undo(0)


def test_move_history_chinese_tracks_move_history(session: GameSession):
    session.make_move("h2", "e2")
    session.make_move("h9", "g7")
    payload = session.position_payload()
    assert payload["move_history_chinese"] == ["炮二平五", "马８进７"]


# --------------------------------------------------------------------------
# Terminal positions. A move that ends the game must never be scored as a
# blunder: the post-move search returns no lines, which used to be read as
# eval 0 and produced a ~99999cp "loss" on a winning move.
# --------------------------------------------------------------------------

class MateScoringEngine:
    """Reports a mate-in-1 for the side to move, preferring one specific move,
    so we can play a DIFFERENT mating move and check how it is scored."""

    def __init__(self, best_move: str):
        self.best_move = best_move

    def is_running(self) -> bool:
        return True

    def new_game(self) -> None:
        pass

    def analyze(self, fen, moves=None, depth=14, movetime_ms=None, multipv=3):
        return [PvLine(multipv=1, score_cp=None, score_mate=1, pv=[self.best_move])]


# Black general alone on e9; red chariot on a8 seals rank 1 while either of the
# chariots on b7/i7 can drop to the back rank for mate.
TWO_MATES_FEN = "4k4/R8/1R6R/9/9/9/9/9/9/3K5 w - - 0 1"


def test_delivering_mate_is_best_even_when_the_engine_preferred_another_mate():
    session = GameSession(MateScoringEngine(best_move="b7b9"))
    session.new_game(TWO_MATES_FEN)

    result = session.make_move("i7", "i9")  # a different, equally valid mate

    assert result["game_status"] == "checkmate"
    assert result["winner"] == "w"
    assert result["cp_loss"] == 0
    assert result["label"] == "最佳"
    assert "绝杀" in result["explanation"]


def test_mate_sets_a_decisive_eval_for_the_winning_side():
    session = GameSession(MateScoringEngine(best_move="b7b9"))
    session.new_game(TWO_MATES_FEN)
    result = session.make_move("i7", "i9")
    assert result["eval_cp"] is not None and result["eval_cp"] > 50_000


def test_engine_is_not_queried_once_the_game_is_over():
    session = GameSession(MateScoringEngine(best_move="b7b9"))
    session.new_game(TWO_MATES_FEN)
    session.make_move("i7", "i9")
    assert session.current_lines() == []
