import type { Rise } from '../../lib/playerFit'
import { formatGap, type RecentForm } from '../../lib/recentForm'
import { TrendBadge } from '../TrendBadge'

const RESULT = {
  1: '추천곡은 한 칸 위 층부터, 쉬는곡은 4칸 아래에서 골랐습니다.',
  0: '좋고 나쁨이 섞여 층은 그대로 두었습니다.',
  [-1]: '추천곡은 한 칸 아래 층부터, 쉬는곡은 6칸 아래에서 골랐습니다.',
} as const

/** 추천 목록 위 알림: 가운데 곡의 최근 폼(`form`)이나 비슷한 층의 상승세(`rise`)를 반영했을 때. 둘 다 없으면 그리지 않는다 */
export function TrendNote({
  form,
  rise,
  shift,
}: {
  form: RecentForm | null
  rise: Rise | null
  shift: -1 | 0 | 1
}) {
  if (!form && !rise) return null
  return (
    <p className="recommend-form-note">
      {/* 색은 화살표 뱃지에만 (상승 빨강 · 하락 파랑), 글자는 기본 카드처럼 */}
      {shift !== 0 ? <TrendBadge dir={shift > 0 ? 'up' : 'down'} /> : null}
      <span>
        {rise
          ? `최근 60일 갱신 반영 · 비슷한 층 ${rise.count}곡 ${rise.before.toFixed(2)}% → ${rise.after.toFixed(2)}%`
          : null}
        {rise && form ? ' · ' : null}
        {form
          ? `최근 폼 반영 · LAST ${form.count} ${form.gap != null ? `${formatGap(form.gap)} · ` : ''}STD ±${form.spread.toFixed(2)}`
          : null}
        {' → '}
        {RESULT[shift]}
      </span>
    </p>
  )
}
