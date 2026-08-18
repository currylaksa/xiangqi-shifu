"""Rule-based tactical pattern detectors. Each detector is a pure function of
board state, returning TacticTag objects that explain.py turns into Chinese
teaching text. No engine calls, no LLM calls — fully deterministic.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from ..xiangqi.board import Board, Move, RED, BLACK, other_side, piece_color
from ..xiangqi.movegen import is_in_check, piece_pseudo_moves

PIECE_NAMES = {
    "K": "帅", "k": "将",
    "A": "仕", "a": "士",
    "B": "相", "b": "象",
    "N": "马", "n": "马",
    "R": "车", "r": "车",
    "C": "炮", "c": "炮",
    "P": "兵", "p": "卒",
}

PIECE_VALUES = {"K": 1000, "A": 2, "B": 2, "N": 4, "R": 9, "C": 4.5, "P": 1}


def piece_name(piece: str) -> str:
    return PIECE_NAMES.get(piece, piece)


def piece_value(piece: str) -> float:
    return PIECE_VALUES.get(piece.upper(), 0)


def sq_name(sq: tuple[int, int]) -> str:
    r, c = sq
    return f"{chr(ord('a') + c)}{9 - r}"


@dataclass
class TacticTag:
    kind: str  # "hanging" | "fork" | "pin" | "cannon_threat" | "hollow_cannon"
    side: str  # side that benefits from this tactic (attacker's side), RED/BLACK
    piece_sq: tuple[int, int]
    piece: str
    target_sqs: list[tuple[int, int]] = field(default_factory=list)
    detail: dict = field(default_factory=dict)


def _attackers(board: Board, sq: tuple[int, int], by_side: str) -> list[tuple[int, int]]:
    result = []
    for r in range(10):
        for c in range(9):
            p = board.grid[r][c]
            if p is not None and piece_color(p) == by_side:
                if sq in piece_pseudo_moves(board, (r, c)):
                    result.append((r, c))
    return result


def _defenders(board: Board, sq: tuple[int, int], defending_side: str) -> list[tuple[int, int]]:
    """Defenders of a square currently occupied by defending_side's own piece:
    temporarily treat it as an enemy piece so sliding/jump attack patterns
    (esp. the cannon's screen requirement) resolve correctly."""
    clone = board.clone()
    placeholder = "p" if defending_side == RED else "P"
    clone.grid[sq[0]][sq[1]] = placeholder
    return _attackers(clone, sq, defending_side)


def find_hanging_pieces(board: Board, side: str) -> list[TacticTag]:
    """Pieces of `side` that can be won by the opponent for less than their worth."""
    tags = []
    opp = other_side(side)
    for r in range(10):
        for c in range(9):
            p = board.grid[r][c]
            if p is None or piece_color(p) != side or p.upper() == "K":
                continue
            sq = (r, c)
            attackers = _attackers(board, sq, opp)
            if not attackers:
                continue
            defenders = _defenders(board, sq, side)
            my_value = piece_value(p)
            cheapest_attacker_value = min(piece_value(board.grid[a[0]][a[1]]) for a in attackers)
            if not defenders or cheapest_attacker_value < my_value:
                tags.append(TacticTag(
                    kind="hanging", side=opp, piece_sq=sq, piece=p,
                    target_sqs=attackers,
                    detail={"defended": bool(defenders), "value": my_value},
                ))
    return tags


def find_forks(board: Board, side: str) -> list[TacticTag]:
    """Pieces of `side` simultaneously attacking 2+ valuable enemy pieces."""
    tags = []
    opp = other_side(side)
    for r in range(10):
        for c in range(9):
            p = board.grid[r][c]
            if p is None or piece_color(p) != side:
                continue
            sq = (r, c)
            targets = []
            for dest in piece_pseudo_moves(board, sq):
                tp = board.grid[dest[0]][dest[1]]
                if tp is not None and piece_color(tp) == opp and piece_value(tp) >= 2:
                    targets.append(dest)
            if len(targets) >= 2:
                tags.append(TacticTag(kind="fork", side=side, piece_sq=sq, piece=p, target_sqs=targets))
    return tags


def find_pinned_pieces(board: Board, side: str) -> list[TacticTag]:
    """Pieces of `side` whose mobility is restricted because moving them would
    expose their own general to check (generalized pin, detected via legality)."""
    tags = []
    for r in range(10):
        for c in range(9):
            p = board.grid[r][c]
            if p is None or piece_color(p) != side or p.upper() == "K":
                continue
            sq = (r, c)
            pseudo = piece_pseudo_moves(board, sq)
            if not pseudo:
                continue
            legal_count = 0
            for dest in pseudo:
                mv = Move(sq, dest)
                board.apply_move(mv)
                illegal = is_in_check(board, side) or board.generals_facing()
                board.undo_move()
                if not illegal:
                    legal_count += 1
            if legal_count < len(pseudo):
                tags.append(TacticTag(
                    kind="pin", side=other_side(side), piece_sq=sq, piece=p,
                    detail={"free_moves": legal_count, "total_moves": len(pseudo)},
                ))
    return tags


def find_cannon_threats(board: Board, side: str) -> list[TacticTag]:
    """Cannons of `side` currently able to capture a valuable enemy piece next move."""
    tags = []
    opp = other_side(side)
    for r in range(10):
        for c in range(9):
            p = board.grid[r][c]
            if p is None or p.upper() != "C" or piece_color(p) != side:
                continue
            sq = (r, c)
            targets = []
            for dest in piece_pseudo_moves(board, sq):
                tp = board.grid[dest[0]][dest[1]]
                if tp is not None and piece_color(tp) == opp and piece_value(tp) >= 2:
                    targets.append(dest)
            if targets:
                tags.append(TacticTag(kind="cannon_threat", side=side, piece_sq=sq, piece=p, target_sqs=targets))
    return tags


def find_hollow_cannon(board: Board, side: str) -> list[TacticTag]:
    """'空头炮' pattern: a cannon of `side` shares a file with the enemy general
    with exactly one piece between them (one capture away from checking)."""
    tags = []
    opp = other_side(side)
    gsq = board.find_general(opp)
    if gsq is None:
        return tags
    gr, gc = gsq
    for r in range(10):
        p = board.grid[r][gc]
        if p is None or p.upper() != "C" or piece_color(p) != side:
            continue
        lo, hi = sorted([r, gr])
        between = [board.grid[k][gc] for k in range(lo + 1, hi) if board.grid[k][gc] is not None]
        if len(between) == 1:
            tags.append(TacticTag(kind="hollow_cannon", side=side, piece_sq=(r, gc), piece=p, target_sqs=[gsq]))
    return tags


def horse_leg_blockers(board: Board, sq: tuple[int, int]) -> list[tuple[int, int]]:
    """Squares that are blocking one or more of this horse's legs (蹩马腿)."""
    r, c = sq
    p = board.grid[r][c]
    if p is None or p.upper() != "N":
        return []
    legs = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    blocked = []
    for lr, lc in legs:
        leg_sq = (r + lr, c + lc)
        if board.piece_at(leg_sq) is not None:
            blocked.append(leg_sq)
    return blocked


def all_tactics_for_side(board: Board, side: str) -> list[TacticTag]:
    """All tactics currently benefiting `side` (i.e. threats side poses to the
    opponent, plus opponent pieces of `side` that are pinned/hanging)."""
    tags: list[TacticTag] = []
    tags += find_hanging_pieces(board, other_side(side))
    tags += find_forks(board, side)
    tags += find_pinned_pieces(board, other_side(side))
    tags += find_cannon_threats(board, side)
    tags += find_hollow_cannon(board, side)
    return tags
