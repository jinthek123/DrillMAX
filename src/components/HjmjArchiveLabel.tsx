/** 'HJMJ 성과 보관함 n' 버튼 글자: HJ · MJ는 카드와 같은 판정 뱃지로 */
export function HjmjArchiveLabel({ count }: { count: number }) {
  return (
    <span className="hjmj-archive-label">
      <span className="hjmj-archive-chips" aria-label="HJMJ">
        <span className="judge-chip hj">HJ</span>
        <span className="judge-chip mj">MJ</span>
      </span>
      성과 보관함 {count}
    </span>
  )
}
