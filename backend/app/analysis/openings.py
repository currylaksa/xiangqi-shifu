"""A small curated Xiangqi opening book, matched by move-sequence prefix.

Moves are UCI-style coordinates (file a-i, rank 0-9, rank 0 = red's back rank),
matching Move.to_uci(). Not exhaustive — enough to name the opening the user is
in and flag when they've left known theory.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass
class OpeningLine:
    name: str
    moves: list[str]
    note: str


OPENING_BOOK: list[OpeningLine] = [
    OpeningLine("中炮局", ["h2e2"], "红方右炮直接平中，是最主流、进攻性最强的开局之一。"),
    OpeningLine("中炮局", ["b2e2"], "红方左炮平中，同样是中炮体系，为屏风马/反宫马对局打基础。"),
    OpeningLine("中炮对屏风马", ["h2e2", "h9g7"],
                "黑方跳右马準备屏风马结构，双马护中卒，是应对中炮最稳健的布局之一。"),
    OpeningLine("中炮对屏风马", ["h2e2", "h9g7", "h0g2", "b9c7"],
                "双方均架起屏风马/正马结构，进入中炮屏风马的经典对抗。"),
    OpeningLine("中炮对反宫马", ["h2e2", "b9c7"],
                "黑方先动左马準备反宫马（士角炮）结构，灵活多变。"),
    OpeningLine("仙人指路", ["c3c4"], "红方挺三兵（仙人指路），含蓄地保留中炮或其他布局的可能性。"),
    OpeningLine("仙人指路", ["g3g4"], "红方挺七兵（仙人指路），同样是含蓄型开局。"),
    OpeningLine("飞相局", ["c0e2"], "红方起右相，稳健防守型开局，弱化对攻但少弱点。"),
    OpeningLine("飞相局", ["g0e2"], "红方起左相，稳健防守型开局。"),
    OpeningLine("起马局", ["h0g2"], "红方右马正起，含蓄灵活，可转换为多种阵型。"),
    OpeningLine("起马局", ["b0c2"], "红方左马正起，含蓄灵活。"),
    OpeningLine("过宫炮", ["b2d2"], "红方左炮过宫，攻击性较强但阵型稍显薄弱。"),
    OpeningLine("过宫炮", ["h2f2"], "红方右炮过宫，攻击性较强。"),
    OpeningLine("中炮对单提马", ["h2e2", "b9a7"], "黑方屈边马（单提马），紧凑但活动范围较小。"),
    OpeningLine("中炮对进左马", ["h2e2", "b9c7"], "黑方先跳左马，为后续屏风马或反宫马留出选择。"),
]


def find_opening(move_history: list[str]) -> dict:
    """Return info about the best-matching known opening line for the given
    UCI move history. `in_book` is True while the game still matches a known
    line; once it diverges, `left_book_after` reports the last matched ply."""
    best: OpeningLine | None = None
    best_len = 0
    for line in OPENING_BOOK:
        n = min(len(line.moves), len(move_history))
        if n == 0:
            continue
        if line.moves[:n] == move_history[:n] and n > best_len:
            best = line
            best_len = n

    if best is None:
        return {"name": None, "note": None, "in_book": False, "matched_plies": 0}

    still_matching = len(move_history) <= len(best.moves) and move_history == best.moves[:len(move_history)]
    return {
        "name": best.name,
        "note": best.note,
        "in_book": still_matching,
        "matched_plies": best_len,
        "left_book": not still_matching and best_len > 0,
    }
