import os

import pytest

from app.engine.ucci import UCCIEngine
from app.xiangqi.board import START_FEN

ENGINE_PATH = os.environ.get(
    "ENGINE_PATH",
    os.path.join(os.path.dirname(__file__), "..", "..", "engine", "pikafish"),
)

pytestmark = pytest.mark.skipif(
    not os.path.exists(ENGINE_PATH), reason="Pikafish binary not present; run scripts/setup_engine.sh"
)


def test_engine_handshake_and_multipv_analysis():
    engine = UCCIEngine(ENGINE_PATH)
    try:
        engine.start()
        assert engine.is_running()
        lines = engine.analyze(START_FEN, depth=8, multipv=3)
        assert len(lines) == 3
        assert lines[0].multipv == 1
        assert lines[0].best_move is not None
        # Starting position should be roughly balanced, not a huge swing.
        assert lines[0].score_cp is not None
        assert -300 < lines[0].score_cp < 300
    finally:
        engine.stop()
