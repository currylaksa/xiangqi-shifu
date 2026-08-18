"""In-memory single-game session: board state + engine analysis orchestration.

Personal tool, single user, one game in flight — no persistence or DB. A lock
still guards the session because FastAPI runs sync endpoints in a threadpool, so
two overlapping requests would otherwise interleave board mutations.
"""
from __future__ import annotations

import os
import threading

from .analysis.classify import (
    MATE_SCORE,
    classify_cp_loss,
    cp_loss_for_move,
    score_to_cp,
    to_red_perspective_cp,
)
from .analysis.explain import build_explanation
from .engine.ucci import PvLine, UCCIEngine
from .xiangqi.board import RED, Board, Move
from .xiangqi.movegen import is_in_check
from .xiangqi.notation import move_to_chinese, moves_to_chinese
from .xiangqi.repetition import evaluate_repetition, repetition_warning
from .xiangqi.rules import find_legal_move, game_status

DEPTH = int(os.environ.get("ENGINE_DEPTH", "14"))
MULTIPV = int(os.environ.get("ENGINE_MULTIPV", "3"))
PV_PLIES = 6  # how much of each principal variation to show


class IllegalMoveError(ValueError):
    pass


class GameSession:
    def __init__(self, engine: UCCIEngine):
        self.engine = engine
        self.lock = threading.RLock()
        self.start_fen = Board.from_fen().to_fen()
        self.board = Board.from_fen()
        self.move_history: list[str] = []
        # Moves undone from the end of move_history, most-recently-undone last —
        # a LIFO redo stack. Cleared whenever a genuinely new move is played.
        self.redo_stack: list[str] = []
        # Repetition bookkeeping, parallel to move_history.
        self.position_keys: list[str] = [self.board.position_key()]
        self.move_sides: list[str] = []
        self.move_gave_check: list[bool] = []
        # Analysis of the current position, reused as the "before" search of the
        # next move so a normal move costs one search instead of two.
        self._cached_lines: list[PvLine] | None = None

    # ---------- engine plumbing ----------

    def new_game(self, fen: str | None = None) -> None:
        self.board = Board.from_fen(fen) if fen else Board.from_fen()
        self.start_fen = self.board.to_fen()
        self.move_history = []
        self.redo_stack = []
        self.position_keys = [self.board.position_key()]
        self.move_sides = []
        self.move_gave_check = []
        self._cached_lines = None
        if self.engine.is_running():
            self.engine.new_game()

    def current_lines(self) -> list[PvLine]:
        """Analyse the live position, reusing the cached search when valid.

        The full move list is sent rather than just the current FEN so the engine
        can see repetitions — without it Pikafish cannot apply the 长将 rules and
        may recommend a perpetual-check line that is actually a loss.
        """
        if self._cached_lines is not None:
            return self._cached_lines
        if not self.engine.is_running():
            return []
        if self._is_terminal():
            self._cached_lines = []
            return []
        lines = self.engine.analyze(
            self.start_fen, moves=list(self.move_history), depth=DEPTH, multipv=MULTIPV
        )
        self._cached_lines = lines
        return lines

    def _is_terminal(self) -> bool:
        return game_status(self.board)["status"] != "ongoing"

    # ---------- status ----------

    def _repetition_verdict(self):
        return evaluate_repetition(self.position_keys, self.move_sides, self.move_gave_check)

    def status_payload(self) -> dict:
        """Game status, with the Chinese repetition rules layered on top of
        checkmate/stalemate."""
        base = game_status(self.board)
        if base["status"] == "ongoing":
            verdict = self._repetition_verdict()
            if verdict is not None:
                return {
                    "status": verdict.status,
                    "winner": verdict.winner,
                    "in_check": base["in_check"],
                    "result_note": verdict.note,
                }
            return {**base, "result_note": None}
        note = "将死，本局结束。" if base["status"] == "checkmate" else "困毙（无子可动），本局结束。"
        return {**base, "result_note": note}

    def position_payload(self) -> dict:
        status = self.status_payload()
        lines = self.current_lines()
        return {
            "fen": self.board.to_fen(),
            "side_to_move": self.board.side_to_move,
            "game_status": status["status"],
            "in_check": status["in_check"],
            "winner": status["winner"],
            "result_note": status.get("result_note"),
            "move_history": list(self.move_history),
            "move_history_chinese": self._history_chinese(),
            "future_moves": list(reversed(self.redo_stack)),
            "lines": [_pv_out(line) for line in lines],
        }

    def _history_chinese(self) -> list[str]:
        return moves_to_chinese(Board.from_fen(self.start_fen), self.move_history)

    # ---------- navigation ----------

    def _undo_one(self) -> None:
        if not self.move_history:
            raise IllegalMoveError("没有可悔的棋步")
        self.board.undo_move()
        self.redo_stack.append(self.move_history.pop())
        self.position_keys.pop()
        self.move_sides.pop()
        self.move_gave_check.pop()
        self._cached_lines = None

    def _redo_one(self) -> None:
        if not self.redo_stack:
            raise IllegalMoveError("没有可重做的棋步")
        uci = self.redo_stack.pop()
        mover = self.board.side_to_move
        self.board.apply_move(Move.from_uci(uci))
        self.move_history.append(uci)
        self._record_ply(mover)

    def _record_ply(self, mover: str) -> None:
        self.position_keys.append(self.board.position_key())
        self.move_sides.append(mover)
        self.move_gave_check.append(is_in_check(self.board, self.board.side_to_move))
        self._cached_lines = None

    def undo(self, plies: int = 1) -> dict:
        """悔棋：回退指定步数（默认一步）。"""
        with self.lock:
            if plies < 1:
                raise IllegalMoveError(f"无效的步数：{plies}")
            if plies > len(self.move_history):
                raise IllegalMoveError("没有这么多可悔的棋步")
            for _ in range(plies):
                self._undo_one()
            return self.position_payload()

    def redo(self, plies: int = 1) -> dict:
        """重做：恢复被悔掉的棋步。"""
        with self.lock:
            if plies < 1:
                raise IllegalMoveError(f"无效的步数：{plies}")
            if plies > len(self.redo_stack):
                raise IllegalMoveError("没有这么多可重做的棋步")
            for _ in range(plies):
                self._redo_one()
            return self.position_payload()

    def goto(self, ply: int) -> dict:
        """跳转到走子历史中的第 ply 步（0 = 起始局面）。"""
        with self.lock:
            total = len(self.move_history) + len(self.redo_stack)
            if ply < 0 or ply > total:
                raise IllegalMoveError(f"无效的步数：{ply}")
            while len(self.move_history) > ply:
                self._undo_one()
            while len(self.move_history) < ply:
                self._redo_one()
            return self.position_payload()

    # ---------- moves ----------

    def make_move(self, from_sq: str, to_sq: str) -> dict:
        with self.lock:
            move = Move.from_uci(from_sq + to_sq)
            legal_move = find_legal_move(self.board, move)
            if legal_move is None:
                raise IllegalMoveError(f"不合规则的走法：{from_sq}{to_sq}")
            return self._play_move(legal_move)

    def engine_move(self) -> dict:
        """Let the engine pick and play the best move for the side to move."""
        with self.lock:
            lines = self.current_lines()
            if not lines or not lines[0].best_move:
                raise IllegalMoveError("引擎没有可走的着法（本局可能已经结束）")
            move = Move.from_uci(lines[0].best_move)
            legal_move = find_legal_move(self.board, move)
            if legal_move is None:
                raise IllegalMoveError(f"引擎给出了不合规则的走法：{lines[0].best_move}")
            return self._play_move(legal_move, lines_before=lines)

    def _candidates(
        self, board_before: Board, lines: list[PvLine], played_uci: str
    ) -> list[dict]:
        """Top engine choices for the position before the move, in Chinese."""
        out = []
        for line in lines:
            if not line.best_move:
                continue
            pv = line.pv[:PV_PLIES]
            out.append({
                "rank": line.multipv,
                "move_uci": line.best_move,
                "move_chinese": _safe_notation(board_before, line.best_move),
                "score_cp": line.score_cp,
                "score_mate": line.score_mate,
                "pv_uci": pv,
                "pv_chinese": moves_to_chinese(board_before, pv),
                "is_played": line.best_move == played_uci,
            })
        return out

    def _play_move(self, legal_move: Move, lines_before: list[PvLine] | None = None) -> dict:
        # A genuinely new move discards any undone continuation
        # (悔棋 -> 走新的一步 = 之前的分支被放弃).
        self.redo_stack = []
        lines_before = lines_before if lines_before is not None else self.current_lines()
        best_cp_before = (
            score_to_cp(lines_before[0].score_cp, lines_before[0].score_mate) if lines_before else 0
        )
        best_move_uci = lines_before[0].best_move if lines_before else None
        played_uci = legal_move.to_uci()
        played_matches_best = best_move_uci == played_uci

        board_before = self.board.clone()
        move_history_before = list(self.move_history)
        mover = self.board.side_to_move

        self.board.apply_move(legal_move)
        self.move_history.append(played_uci)
        self._record_ply(mover)

        status = self.status_payload()
        terminal = status["status"] if status["status"] != "ongoing" else None

        # A move that ends the game cannot be a blunder: with no legal replies
        # the post-move search returns nothing, which used to be read as eval 0
        # and produced a ~99999 cp "loss" on a winning move.
        if terminal in ("checkmate", "stalemate"):
            cp_loss = 0
            classification = classify_cp_loss(0)
            lines_after: list[PvLine] = []
            # Decisive result, expressed from RED's perspective for the eval bar.
            eval_cp_red = (MATE_SCORE - 1) if mover == RED else -(MATE_SCORE - 1)
        else:
            lines_after = self.current_lines()
            opp_best_cp_after = (
                score_to_cp(lines_after[0].score_cp, lines_after[0].score_mate) if lines_after else 0
            )
            played_cp_after_movers_pov = -opp_best_cp_after
            cp_loss = cp_loss_for_move(best_cp_before, played_cp_after_movers_pov, played_matches_best)
            classification = classify_cp_loss(cp_loss)
            eval_cp_red = (
                to_red_perspective_cp(
                    lines_after[0].score_cp, lines_after[0].score_mate, self.board.side_to_move
                )
                if lines_after else None
            )

        warning = repetition_warning(self.position_keys, self.move_sides, self.move_gave_check)
        explanation = build_explanation(
            board_before=board_before,
            move=legal_move,
            classification=classification,
            best_move_uci=best_move_uci,
            played_matches_best=played_matches_best,
            move_history_before=move_history_before,
            terminal_status=terminal,
            repetition_note=status.get("result_note") if terminal else warning,
        )

        return {
            "fen": self.board.to_fen(),
            "side_to_move": self.board.side_to_move,
            "move_uci": played_uci,
            "move_chinese": explanation["move_chinese"],
            "played_matches_best": played_matches_best,
            "best_move_uci": best_move_uci,
            "best_move_chinese": explanation["best_move_chinese"],
            "label": classification.label,
            "label_en": classification.label_en,
            "color": classification.color,
            "cp_loss": classification.cp_loss,
            "eval_cp": eval_cp_red,
            "candidates": self._candidates(board_before, lines_before, played_uci),
            "why_better": explanation["why_better"],
            "move_merit": explanation["move_merit"],
            "lines": [_pv_out(line) for line in lines_after],
            "explanation": explanation["text"],
            "tactics": explanation["tactics"],
            "opening_name": explanation["opening"].get("name"),
            "opening_note": explanation["opening"].get("note"),
            "in_book": bool(explanation["opening"].get("in_book")),
            "left_book_now": bool(explanation["opening"].get("left_book_now")),
            "game_status": status["status"],
            "result_note": status.get("result_note"),
            "in_check": status["in_check"],
            "winner": status["winner"],
        }


def _safe_notation(board: Board, uci: str) -> str | None:
    try:
        move = Move.from_uci(uci)
    except (ValueError, IndexError):
        return None
    if board.piece_at(move.from_sq) is None:
        return None
    return move_to_chinese(board, move)


def _pv_out(line: PvLine) -> dict:
    return {
        "multipv": line.multipv,
        "score_cp": line.score_cp,
        "score_mate": line.score_mate,
        "pv": line.pv,
    }
