"""Assembles classification + tactics + opening context into Chinese teaching text."""
from __future__ import annotations

from ..xiangqi.board import Board, Move, other_side
from .classify import Classification
from .openings import find_opening
from .tactics import TacticTag, all_tactics_for_side, piece_name, sq_name


def _tactic_sentence(tag: TacticTag, mover: str) -> str:
    pn = piece_name(tag.piece)
    sq = sq_name(tag.piece_sq)
    if tag.kind == "hanging":
        targets = "、".join(sq_name(s) for s in tag.target_sqs)
        if tag.detail.get("defended"):
            return f"你在 {sq} 的{pn}会被对方用更小的子力换掉（攻击方在 {targets}）。"
        return f"你在 {sq} 的{pn}正被攻击且无子防守，随时会被白吃（攻击方在 {targets}）。"
    if tag.kind == "pin":
        return f"你在 {sq} 的{pn}被牵制，不能自由走动，否则会导致将/帅被将军。"
    if tag.kind == "fork":
        targets = "、".join(sq_name(s) for s in tag.target_sqs)
        return f"对方 {sq} 的{pn}形成双重攻击，同时瞄准 {targets}，你无法同时保住两子。"
    if tag.kind == "cannon_threat":
        targets = "、".join(sq_name(s) for s in tag.target_sqs)
        return f"对方 {sq} 的炮可以隔子打将/吃子，威胁 {targets}。"
    if tag.kind == "hollow_cannon":
        return f"对方在 {sq} 形成空头炮，只差一步就能对你的将/帅造成威胁，务必小心。"
    return ""


def build_explanation(
    board_before: Board,
    move: Move,
    classification: Classification,
    best_move_uci: str | None,
    played_matches_best: bool,
    move_history_before: list[str],
) -> dict:
    mover = board_before.side_to_move
    opponent = other_side(mover)

    board_after = board_before.clone()
    board_after.apply_move(move)

    problems = [
        t for t in all_tactics_for_side(board_after, opponent)
        if t.side == opponent
    ]

    opening_info = find_opening(move_history_before + [move.to_uci()])

    sentences: list[str] = []
    if played_matches_best:
        sentences.append("这正是引擎认为最好的一步。")
    else:
        sentences.append(f"{classification.label}（损失约 {classification.cp_loss} 分）。")

    if problems:
        problems_sorted = sorted(problems, key=lambda t: {"hanging": 0, "fork": 1, "hollow_cannon": 2, "cannon_threat": 3, "pin": 4}.get(t.kind, 9))
        for tag in problems_sorted[:2]:
            s = _tactic_sentence(tag, mover)
            if s:
                sentences.append(s)

    if not played_matches_best and best_move_uci:
        sentences.append(f"更好的选择是 {best_move_uci[:2]} 到 {best_move_uci[2:]}。")

    if opening_info.get("name"):
        if opening_info.get("in_book"):
            sentences.append(f"目前仍在「{opening_info['name']}」的理论范围内。")
        elif opening_info.get("left_book"):
            sentences.append(f"你已经离开了「{opening_info['name']}」的常见理论。")

    return {
        "text": " ".join(sentences),
        "tactics": [
            {
                "kind": t.kind,
                "side": t.side,
                "piece": t.piece,
                "piece_name": piece_name(t.piece),
                "square": sq_name(t.piece_sq),
                "targets": [sq_name(s) for s in t.target_sqs],
            }
            for t in problems
        ],
        "opening": opening_info,
    }
