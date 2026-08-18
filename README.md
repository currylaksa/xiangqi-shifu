# 象棋教练 · Xiangqi Move Coach

A personal Xiangqi (Chinese Chess) training tool: play a move, and it tells you —
in Chinese, in real chess terms — how good the move was and what would have
been better, powered by the [Pikafish](https://github.com/official-pikafish/Pikafish)
engine plus a set of deterministic, rule-based tactic detectors (no LLM involved
in the analysis itself).

![screenshot](docs/screenshot.png)

*Reviewing an earlier move: click any row in the move list to re-read its 讲解.*

![reviewing a past move](docs/screenshot-review.png)

## How it works

- **Engine**: a local Pikafish process (UCI protocol) evaluates the position
  before and after every move, with `MultiPV 3` to see the top alternatives.
  The full move history is sent with every position so the engine can see
  repetitions and judge 长将 correctly.
- **中文记谱法**: moves are written the way Xiangqi is actually read and taught —
  炮二平五, 马八进七, 前车进一 — with the coordinate shown alongside. Red counts
  files 一…九 from its own right, black １…９ from theirs.
- **Move quality**: the centipawn loss between your move and the engine's best
  move is bucketed into 最佳 / 优秀 / 好棋 / 不太准确 / 失误 / 大漏着.
- **Teaching**: rule-based detectors (hanging pieces, forks, pins, cannon
  threats, hollow cannon) explain *why* a move was good or bad in plain Chinese,
  plus a curated opening book that names the opening you're in. Captures are
  judged with a real static exchange evaluation, so ordinary pawn tension is not
  reported as a hanging piece.
- **Alternatives**: the engine's top three moves are shown with their scores and
  the follow-up plan for each, in 记谱法 — not just a single "better move" arrow.
- **Board**: click a piece, then click a destination. After each move you get
  an eval bar, an eval graph, a color-coded move list, and — when your move
  wasn't the engine's top choice — a blue arrow showing the better move.
- **Coordinates on the board**: the outer edges are labelled with the `a`–`i` /
  `0`–`9` coordinates the 讲解 text cites, and each side's own edge carries its
  记谱法 file numbers (红 一…九 along red's edge, 黑 １…９ along black's), so a
  reference like 「威胁 h9」 or 「炮二平五」 can be located at a glance. Both
  follow 翻转棋盘.
- Either side can be set to "引擎" (engine) instead of "我来走" (you), so you
  can play against Pikafish, have it play both sides, or drive both sides
  yourself while still getting review on every move.
- **悔棋 / 重做**: 悔棋 steps back to *your own* turn — in a game against the
  engine that means two plies, past the engine's reply — and pauses the engine
  so it can't immediately replay the move you just took back. It resumes when
  you play a move or press "★ 试最佳走法", which plays the engine's own best
  move for the side to move so you can compare it against what you did. Playing
  a new move after 悔棋 discards the old continuation.
- **Browsing history is read-only**: click any row in the move list (dimmed =
  currently undone) to review that position and its 讲解. This is a purely
  client-side view — the live game is untouched, so the engine can never
  interrupt you mid-read.

## Project layout

```
backend/    FastAPI app: board/rules/move-gen, 中文记谱法, repetition rules,
            UCCI(UCI) engine client, tactic detectors, opening book, REST API
frontend/   Vite + React + TypeScript board UI
engine/     Pikafish binary + NNUE weights (downloaded, not committed)
scripts/    setup_engine.sh — fetches the Pikafish release for your OS
docs/       api-contract.md — the REST contract the frontend is built against
```

## Setup

### 1. Get the engine

```bash
brew install p7zip   # or: apt install p7zip-full  (needed to unpack the release)
./scripts/setup_engine.sh
```

This downloads the latest Pikafish release for your OS/arch into
`engine/pikafish` (+ `engine/pikafish.nnue`). Currently auto-detects macOS
Apple Silicon and generic Linux/AVX2; for anything else grab a build manually
from the [Pikafish releases page](https://github.com/official-pikafish/Pikafish/releases)
and place the binary at `engine/pikafish` (executable) with `pikafish.nnue`
alongside it.

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pytest -q                 # should be all green (engine tests auto-skip if the binary is missing)
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                # http://localhost:5173
```

Open `http://localhost:5173`. The frontend expects the backend at
`http://127.0.0.1:8000/api` (override with `VITE_API_BASE_URL` if needed).

Backend configuration (all optional): `ENGINE_PATH`, `ENGINE_DEPTH` (default
`14`), `ENGINE_MULTIPV` (default `3`).

## Rules coverage

Xiangqi-specific rules that are implemented: the flying-general (白脸将)
restriction, 困毙 (stalemate) counting as a **loss** rather than a draw,
长将判负 (perpetual check loses), and the plain repetition draw.

**Not implemented: 长捉 and 长兑** (perpetually chasing a piece, or perpetually
offering an exchange). Judging these correctly needs rulings on whether a chased
piece counts as protected and whether a chase is a genuine threat — a thicket of
special cases where a naive implementation would confidently return wrong
verdicts. Games that repeat without perpetual check are reported as
`draw_repetition` (和棋) instead.

## Scope (v1)

- Play & live review only — no PGN import / batch game review yet.
- Engine always plays at full strength (no difficulty slider); either side can
  be handed to the engine or played by you.
- All analysis logic (move classification, tactic detection, notation, opening
  lookup, repetition judging) is deterministic and rule-based — the engine
  provides evaluations, nothing calls out to an LLM.
