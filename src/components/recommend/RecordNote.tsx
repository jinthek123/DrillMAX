import type { PlayerRecord } from '../../lib/playerFit'

function ageLabel(days: number): string {
  return days < 1 ? '오늘' : `${Math.floor(days)}일 전`
}

/** 추천 카드의 내 기록 줄: `98.90% · 120일 전 · 예상 99.40%`. 예상은 요즘 실력보다 낮게 친 곡과 안 친 곡에만 */
export function RecordNote({ record }: { record: PlayerRecord }) {
  const { score, ageDays, expected, shortfall } = record
  const showExpected = expected != null && (score == null || (shortfall ?? 0) > 0)
  if (score == null && !showExpected) return null
  return (
    <p className="recommend-record">
      <span>{score == null ? '기록 없음' : `${score.toFixed(2)}%`}</span>
      {score != null && ageDays != null ? <span>{ageLabel(ageDays)}</span> : null}
      {showExpected ? <span className="is-expected">예상 {expected.toFixed(2)}%</span> : null}
    </p>
  )
}
