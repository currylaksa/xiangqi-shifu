# 象棋师父 · Xiangqi Shifu — API contract

Base URL: `http://localhost:8000/api`

All player-facing strings are Chinese. All coordinates are UCI-style
(`file a-i` + `rank 0-9`, rank 0 = red's back rank), matching `Move.to_uci()`.

---

## Conventions

### Sides
`"w"` = 红方 (red), `"b"` = 黑方 (black). Red moves first.

### Score perspectives — read this before touching evals

| Field | Perspective | Notes |
|---|---|---|
| `eval_cp` | **RED** | Positive = good for red. Drives the eval bar so it never flips mid-game. |
| `candidates[].score_cp` / `score_mate` | **the MOVER** | Positive = good for whoever was to move in the position *before* the played move. |
| `lines[].score_cp` / `score_mate` | **side to move in the position the lines describe** | Raw engine output; prefer `candidates` for display. |

`score_cp` is in centipawns. `score_mate` is a mate distance in moves (positive =
the side to move mates, negative = gets mated). Exactly one of the two is
non-null per line.

### Chinese notation
Every move is also given in 中文记谱法 (`move_chinese`, `best_move_chinese`,
`pv_chinese`, `move_history_chinese`). Red uses 一二三四五六七八九, black uses
１２３４５６７８９, each counted from its own right. Fields may be `null` only
when the move could not be rendered (a desynchronised engine PV); the frontend
should fall back to the UCI string.

---

## Endpoints

### `GET /health`
```json
{ "status": "ok", "engine_running": true, "engine_path": "/…/engine/pikafish" }
```

### `POST /game/new`
Body: `{ "fen": string | null }` — omit or `null` for the standard start position.
Returns **PositionResponse**.

### `GET /game/position`
Returns **PositionResponse** for the live position.

### `POST /game/move`
Body: `{ "from_sq": "h2", "to_sq": "e2" }`
Returns **MoveResultResponse**. `400` with a Chinese `detail` if the move is illegal.

### `POST /game/engine_move`
No body. The engine plays the side to move. Returns **MoveResultResponse**.

### `POST /game/undo`
Body: `{ "plies": int }` — **optional**, defaults to `1`. Body may be omitted entirely.
Returns **PositionResponse**. `400` if more plies are requested than have been played.

> Multi-ply matters: in an engine game a single undo lands on the engine's turn,
> which the frontend would immediately replay. Step back **2** plies to reach the
> player's own turn.

### `POST /game/redo`
Body: `{ "plies": int }` — optional, defaults to `1`. Returns **PositionResponse**.

### `POST /game/goto`
Body: `{ "ply": int }` — `0` = starting position. Returns **PositionResponse**.

> This **mutates the live game**. Browsing history for display should be done
> client-side from cached move results; calling `goto` on the server lets the
> engine's auto-move fire from the position you navigated to.

---

## PositionResponse

```jsonc
{
  "fen": "rnbakabnr/9/1c5c1/… w - - 0 1",
  "side_to_move": "w",
  "game_status": "ongoing",
  "in_check": false,
  "winner": null,
  "result_note": null,
  "move_history": ["h2e2", "h9g7"],
  "move_history_chinese": ["炮二平五", "马８进７"],
  "future_moves": ["h0g2"],
  "lines": [ { "multipv": 1, "score_cp": 24, "score_mate": null, "pv": ["g3g4", …] } ]
}
```

* `future_moves` — moves undone and available to redo, in replay order.
* `lines` — empty when the game is over or the engine is unavailable.

---

## MoveResultResponse

```jsonc
{
  "fen": "…",
  "side_to_move": "b",
  "move_uci": "h2e2",
  "move_chinese": "炮二平五",
  "played_matches_best": false,
  "best_move_uci": "c3c4",
  "best_move_chinese": "兵七进一",
  "label": "优秀",
  "label_en": "Excellent",
  "color": "#5cb85c",
  "cp_loss": 3,
  "eval_cp": 24,

  "candidates": [
    {
      "rank": 1,
      "move_uci": "c3c4",
      "move_chinese": "兵七进一",
      "score_cp": 24,
      "score_mate": null,
      "pv_uci":     ["c3c4", "i9h9", "h0g2", "h7i7"],
      "pv_chinese": ["兵七进一", "车９平８", "马二进三", "炮８平９"],
      "is_played": false
    }
    // …up to 3, rank 1 = engine's first choice
  ],

  "why_better": "引擎首选 兵七进一：…",
  "move_merit": "这步将军，吃掉对方的马。",
  "explanation": "炮二平五，优秀（较最佳着法损失约 3 分）。…",

  "tactics": [
    {
      "kind": "hanging",
      "side": "b",
      "piece": "R",
      "piece_name": "车",
      "square": "a0",
      "square_chinese": "九路车（a0）",
      "targets": ["a1"],
      "targets_chinese": ["１路车（a1）"]
    }
  ],

  "opening_name": "中炮局",
  "opening_note": "炮二平五。红方右炮平中…",
  "in_book": true,
  "left_book_now": false,

  "game_status": "ongoing",
  "result_note": null,
  "in_check": false,
  "winner": null
}
```

### Field notes

| Field | Meaning |
|---|---|
| `label` | 最佳 / 优秀 / 好棋 / 不太准确 / 失误 / 大漏着 |
| `color` | Hex colour for the label badge |
| `cp_loss` | Centipawns lost vs. the engine's best. Always `0` for a game-ending move. |
| `candidates` | Top engine choices **for the position before this move**. `rank` 1 is best. Empty if the engine was unavailable. |
| `why_better` | Why the engine's pick beats what was played. `null` when the move matched the engine or `cp_loss` is 0 — nothing is "better" than an equally-rated move. |
| `move_merit` | What a good move achieved. `null` when the move was not good (`cp_loss > 40`). |
| `explanation` | The full coaching paragraph. Single line, already includes the above. |
| `tactics` | Problems the **mover** now faces. `side` is the side the tactic favours. |
| `left_book_now` | `true` **only** on the exact ply that diverged from theory — do not treat as sticky state. |
| `lines` | Raw engine lines for the position **after** the move. |

### `game_status`

| Value | Meaning | `winner` |
|---|---|---|
| `ongoing` | Game continues | `null` |
| `checkmate` | 将死 | winning side |
| `stalemate` | 困毙 — a **loss** in Xiangqi, not a draw | winning side |
| `draw_repetition` | 和棋 by repetition | `null` |
| `perpetual_loss` | 长将判负 — perpetual check loses | side that was *not* checking |

`result_note` carries the Chinese sentence describing the result, e.g.
`"红方长将，按中国象棋规则判负，黑方胜。"` It is `null` while `ongoing`.

> 长捉 (perpetual chasing) and 长兑 are **not** implemented; such games are
> reported as `draw_repetition`. See the README.

---

## Errors

`400` — illegal move, or an out-of-range undo/redo/goto:
```json
{ "detail": "不合规则的走法：a0i9" }
```

`503` — engine missing. `detail` includes the setup instruction:
```json
{ "detail": "引擎不可用（Engine not available）: … 请运行 scripts/setup_engine.sh …" }
```
The server still starts without an engine so the UI can render and show this.

---

## Configuration

| Env var | Default | Effect |
|---|---|---|
| `ENGINE_PATH` | `<repo>/engine/pikafish` | Engine binary location |
| `ENGINE_DEPTH` | `14` | Search depth per analysis |
| `ENGINE_MULTIPV` | `3` | Number of candidate moves returned |
