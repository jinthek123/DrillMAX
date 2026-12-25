import { localDateKey } from '../lib/dates'
import { renewalDays } from '../lib/renewal'
import { StarIcon } from './StarIcon'

/** 시계: 지난 시간 */
function ClockIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8 4.4V8l2.5 1.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface RenewalAgeProps {
  /** 마지막으로 친 때 (갱신이 아니어도). 모르면 null */
  playedAt: string | null
  /** 마지막으로 갱신한 때. 모르면 null */
  renewedAt: string | null
}

/** 오늘까지 지난 날: 마지막 기록일(빨강 · 시계)과 마지막 갱신일(노랑 · 별). 그래프의 점 · 별과 같은 색 */
export function RenewalAge({ playedAt, renewedAt }: RenewalAgeProps) {
  const now = new Date().toISOString()
  const played = playedAt ? renewalDays(playedAt, now) : undefined
  const renewed = renewedAt ? renewalDays(renewedAt, now) : undefined
  return (
    <>
      {playedAt && played != null && (
        <span className="badge day is-played" title={`마지막 기록일: ${localDateKey(playedAt)}`}>
          <ClockIcon />
          {`DAY +${played}`}
        </span>
      )}
      {renewedAt && renewed != null && (
        <span className="badge day" title={`마지막 갱신일: ${localDateKey(renewedAt)}`}>
          <StarIcon />
          {`DAY +${renewed}`}
        </span>
      )}
    </>
  )
}
