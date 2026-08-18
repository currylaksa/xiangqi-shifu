from app.xiangqi.board import Board, RED, BLACK
from app.analysis.tactics import find_hanging_pieces, find_forks, find_cannon_threats, find_hollow_cannon


def test_hanging_chariot_undefended():
    fen = "4r4/5k3/9/9/9/4R4/9/9/3K5/9 w - - 0 1"
    board = Board.from_fen(fen)
    tags = find_hanging_pieces(board, RED)
    assert any(t.piece_sq == (5, 4) for t in tags)


def test_no_hanging_when_defended():
    # Red chariot at e5 attacked by black chariot at e0, but defended by a
    # second red chariot also on the e-file behind it.
    fen = "4r4/5k3/9/9/9/4R4/4R4/9/3K5/9 w - - 0 1"
    board = Board.from_fen(fen)
    tags = find_hanging_pieces(board, RED)
    assert not any(t.piece_sq == (5, 4) for t in tags)


def test_horse_fork():
    fen = "9/5k3/9/3a1b3/9/4N4/9/9/3K5/9 w - - 0 1"
    board = Board.from_fen(fen)
    tags = find_forks(board, RED)
    fork_tags = [t for t in tags if t.piece_sq == (5, 4)]
    assert len(fork_tags) == 1
    assert set(fork_tags[0].target_sqs) == {(3, 3), (3, 5)}


def test_cannon_threat():
    # Red cannon on e5, one black screen piece on e2, black chariot on e0:
    # cannon can jump the screen and capture the chariot next move.
    fen = "4r4/5k3/4a4/9/9/4C4/9/9/3K5/9 w - - 0 1"
    board = Board.from_fen(fen)
    tags = find_cannon_threats(board, RED)
    assert any(t.piece_sq == (5, 4) and (0, 4) in t.target_sqs for t in tags)


def test_hollow_cannon():
    fen = "4k4/9/9/9/9/4C4/9/9/3K5/9 w - - 0 1"
    board = Board.from_fen(fen)
    tags = find_hollow_cannon(board, RED)
    assert len(tags) == 0  # zero pieces between cannon and general -> not hollow-cannon yet
    fen2 = "4k4/4a4/9/9/9/4C4/9/9/3K5/9 w - - 0 1"
    board2 = Board.from_fen(fen2)
    tags2 = find_hollow_cannon(board2, RED)
    assert any(t.piece_sq == (5, 4) for t in tags2)
