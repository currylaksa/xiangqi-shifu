# 象棋教练 · Xiangqi Move Coach

A personal Xiangqi (Chinese Chess) training tool: play a move, and it tells you —
in Chinese, in real chess terms — how good the move was and what would have
been better, powered by the [Pikafish](https://github.com/official-pikafish/Pikafish)
engine plus a set of deterministic, rule-based tactic detectors (no LLM involved
in the analysis itself).

![screenshot](docs/screenshot.png)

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
- Either side can be set to "引擎" (engine) instead of "我来走" (you), so you
  can play against Pikafish, have it play both sides, or drive both sides
  yourself while still getting review on every move.
- **悔棋 / 重做**: undo and redo moves at any time. Click any (dimmed = not
  currently applied) row in the move list to jump straight to that point in
  the game. Once you've undone a move, "★ 试最佳走法" plays the engine's
  suggested best move instead, so you can immediately compare the outcome —
  playing any new move after undoing simply discards the old continuation.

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
