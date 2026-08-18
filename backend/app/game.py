"""In-memory single-game session: board state + engine analysis orchestration.
Personal tool, single user, single game in flight — no persistence/DB needed."""
from __future__ import annotations

from .analysis.classify import classify_cp_loss, cp_loss_for_move, score_to_cp, to_red_perspective_cp
from .analysis.explain import build_explanation
from .engine.ucci import PvLine, UCCIEngine
from .xiangqi.board import Board, Move
from .xiangqi.rules import find_legal_move, game_status

DEPTH = 14
MULTIPV = 3


class IllegalMoveError(ValueError):
    pass


class GameSession:
    def __init__(self, engine: UCCIEngine):
        self.engine = engine
        self.board = Board.from_fen()
        self.move_history: list[str] = []
        # Moves undone from the end of move_history, most-recently-undone last —
        # a LIFO redo stack. Cleared whenever a genuinely new move is played.
        self.redo_stack: list[str] = []

    def new_game(self, fen: str | None = None) -> None:
        self.board = Board.from_fen(fen) if fen else Board.from_fen()
        self.move_history = []
        self.redo_stack = []
        if self.engine.is_running():
            self.engine.new_game()

    def current_lines(self) -> list[PvLine]:
        return self.engine.analyze(self.board.to_fen(), depth=DEPTH, multipv=MULTIPV)

    def position_payload(self) -> dict:
        lines = self.current_lines() if self.engine.is_running() else []
        status = game_status(self.board)
        return {
            "fen": self.board.to_fen(),
            "side_to_move": self.board.side_to_move,
            "game_status": status["status"],
            "in_check": status["in_check"],
            "winner": status["winner"],
            "move_history": list(self.move_history),
            "future_moves": list(reversed(self.redo_stack)),
            "lines": [_pv_out(l) for l in lines],
        }

    def _undo_one(self) -> None:
        if not self.move_history:
            raise IllegalMoveError("没有可悔的棋步")
        self.board.undo_move()
        self.redo_stack.append(self.move_history.pop())

    def _redo_one(self) -> None:
        if not self.redo_stack:
            raise IllegalMoveError("没有可重做的棋步")
        uci = self.redo_stack.pop()
        self.board.apply_move(Move.from_uci(uci))
        self.move_history.append(uci)

    def undo(self) -> dict:
        """悔棋：回退一步。"""
        self._undo_one()
        return self.position_payload()

    def redo(self) -> dict:
        """重做：恢复被悔掉的一步。"""
        self._redo_one()
        return self.position_payload()

    def goto(self, ply: int) -> dict:
        """跳转到走子历史中的第 ply 步（0 = 起始局面）。"""
        total = len(self.move_history) + len(self.redo_stack)
        if ply < 0 or ply > total:
            raise IllegalMoveError(f"无效的步数：{ply}")
        while len(self.move_history) > ply:
            self._undo_one()
        while len(self.move_history) < ply:
            self._redo_one()
        return self.position_payload()

    def make_move(self, from_sq: str, to_sq: str) -> dict:
        move = Move.from_uci(from_sq + to_sq)
        legal_move = find_legal_move(self.board, move)
        if legal_move is None:
            raise IllegalMoveError(f"illegal move: {from_sq}{to_sq}")
        return self._play_move(legal_move)

    def engine_move(self) -> dict:
        """Let the engine pick and play its own best move for the side to move."""
        lines = self.current_lines()
        if not lines or not lines[0].best_move:
            raise IllegalMoveError("engine has no move to play (game may already be over)")
        move = Move.from_uci(lines[0].best_move)
        legal_move = find_legal_move(self.board, move)
        if legal_move is None:
            raise IllegalMoveError(f"engine suggested illegal move: {lines[0].best_move}")
        return self._play_move(legal_move, lines_before=lines)

    def _play_move(self, legal_move: Move, lines_before: list[PvLine] | None = None) -> dict:
        # A genuinely new move discards any undone continuation (悔棋 -> 走新的一步 = 之前的分支被放弃).
        self.redo_stack = []
        lines_before = lines_before if lines_before is not None else self.current_lines()
        best_cp_before = score_to_cp(lines_before[0].score_cp, lines_before[0].score_mate) if lines_before else 0
        best_move_uci = lines_before[0].best_move if lines_before else None
        played_uci = legal_move.to_uci()
        played_matches_best = best_move_uci == played_uci

        board_before = self.board.clone()
        move_history_before = list(self.move_history)

        self.board.apply_move(legal_move)
        self.move_history.append(played_uci)

        lines_after = self.current_lines()
        opp_best_cp_after = score_to_cp(lines_after[0].score_cp, lines_after[0].score_mate) if lines_after else 0
        played_cp_after_movers_pov = -opp_best_cp_after

        cp_loss = cp_loss_for_move(best_cp_before, played_cp_after_movers_pov, played_matches_best)
        classification = classify_cp_loss(cp_loss)

        explanation = build_explanation(
            board_before=board_before,
            move=legal_move,
            classification=classification,
            best_move_uci=best_move_uci,
            played_matches_best=played_matches_best,
            move_history_before=move_history_before,
        )

        status = game_status(self.board)
        eval_cp_red = (
            to_red_perspective_cp(lines_after[0].score_cp, lines_after[0].score_mate, self.board.side_to_move)
            if lines_after else None
        )

        return {
            "fen": self.board.to_fen(),
            "side_to_move": self.board.side_to_move,
            "move_uci": played_uci,
            "played_matches_best": played_matches_best,
            "best_move_uci": best_move_uci,
            "label": classification.label,
            "label_en": classification.label_en,
            "color": classification.color,
            "cp_loss": classification.cp_loss,
            "eval_cp": eval_cp_red,
            "lines": [_pv_out(l) for l in lines_after],
            "explanation": explanation["text"],
            "tactics": explanation["tactics"],
            "opening_name": explanation["opening"].get("name"),
            "opening_note": explanation["opening"].get("note"),
            "in_book": bool(explanation["opening"].get("in_book")),
            "game_status": status["status"],
            "in_check": status["in_check"],
            "winner": status["winner"],
        }


def _pv_out(line: PvLine) -> dict:
    return {
        "multipv": line.multipv,
        "score_cp": line.score_cp,
        "score_mate": line.score_mate,
        "pv": line.pv,
    }
