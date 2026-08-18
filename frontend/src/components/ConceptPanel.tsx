import type { MoveResultResponse } from "../api/types";

interface ConceptPanelProps {
  move: MoveResultResponse | null;
}

/** The backend's `explanation` is the full paragraph and already contains
 * `why_better` / `move_merit` / `opening_note` verbatim. We render those as
 * their own scannable blocks, so strip them out of the paragraph to avoid
 * showing the same sentence twice. */
function summaryOf(move: MoveResultResponse): string {
  let text = move.explanation;
  for (const part of [move.why_better, move.move_merit, move.opening_note]) {
    if (part && text.includes(part)) text = text.replace(part, "");
  }
  return text.replace(/\s+/g, " ").trim();
}

export function ConceptPanel({ move }: ConceptPanelProps) {
  if (!move) {
    return (
      <div className="card" style={{ minHeight: 150 }}>
        <h3 className="card__title">讲解</h3>
        <div className="concept__placeholder">走一步棋，这里会显示对这步棋的讲解。</div>
      </div>
    );
  }

  return (
    <div className="card" style={{ minHeight: 150 }}>
      {/* Two rows: the move's identity, then its opening context. Cramming all
          six items onto one line wraps 马八进七 mid-word in a narrow column. */}
      <h3 className="card__title concept__head">
        讲解
        <span className="badge" style={{ background: move.color }}>{move.label}</span>
        <span className="concept__move">{move.move_chinese ?? move.move_uci}</span>
        <span className="cand__uci">{move.move_uci}</span>
      </h3>
      {(move.opening_name || move.left_book_now) && (
        <div className="concept__tags">
          {move.opening_name && <span className="tag-opening">开局：{move.opening_name}</span>}
          {move.left_book_now && <span className="tag-left-book">已离开理论</span>}
        </div>
      )}

      <p className="concept__text">{summaryOf(move)}</p>

      {move.move_merit && (
        <div className="concept__block concept__block--merit">
          <div className="concept__block-title">这步棋的作用</div>
          {move.move_merit}
        </div>
      )}

      {move.why_better && (
        <div className="concept__block concept__block--better">
          <div className="concept__block-title">
            更好的选择：{move.best_move_chinese ?? move.best_move_uci}
          </div>
          {move.why_better}
        </div>
      )}

      {move.opening_note && (
        <div className="concept__block concept__block--opening">
          <div className="concept__block-title">开局：{move.opening_name}</div>
          {move.opening_note}
        </div>
      )}
    </div>
  );
}
