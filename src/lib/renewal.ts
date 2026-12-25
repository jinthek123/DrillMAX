import { isLogMiss } from './highest'
import { localDateKey } from './dates'
import type { Play } from '../types'

/** 같은 캡쳐가 등록 시작 중에 그래프에 먼저 들어간다. 캡쳐 직전 이만큼은 그 플레이 자신으로 보고 뺀다 */
const SELF_MARGIN_MS = 5000

/**
 * 이 기록(`before`)을 내기 전, DrillMAX와 V-ARCHIVE를 통틀어 마지막으로 기록을 갱신한 때 (ISO). 모르면 null.
 * - V-ARCHIVE: 그 기록의 갱신 일시
 * - DrillMAX 그래프: 최고 정확도에 처음 닿은 플레이. V-ARCHIVE 기록보다 낮으면 갱신이 아니다
 * - 성과 카드: 앞서 받은 같은 패턴의 카드 (모두 갱신이다)
 */
export function lastRenewedAt({
  before,
  archive,
  plays,
  cardTimes,
}: {
  before: string
  archive: { best: number | null; updatedAt?: string }
  plays: Array<Pick<Play, 'accuracy' | 'playedAt' | 'status' | 'source'>>
  cardTimes: string[]
}): string | null {
  const limit = Date.parse(before)
  const times: number[] = []
  if (archive.updatedAt) {
    const at = Date.parse(archive.updatedAt)
    // V-ARCHIVE가 이 캡쳐 뒤에 바뀌었으면 그 전 날짜는 알 수 없다
    if (at >= limit) return null
    times.push(at)
  }
  let top: { accuracy: number; at: number } | null = null
  for (const play of plays) {
    const at = Date.parse(play.playedAt)
    if (isLogMiss(play) || !(at < limit - SELF_MARGIN_MS)) continue
    if (!top || play.accuracy > top.accuracy || (play.accuracy === top.accuracy && at < top.at)) {
      top = { accuracy: play.accuracy, at }
    }
  }
  if (top && top.accuracy >= (archive.best ?? 0)) times.push(top.at)
  for (const time of cardTimes) if (Date.parse(time) < limit) times.push(Date.parse(time))
  const known = times.filter(Number.isFinite)
  return known.length > 0 ? new Date(Math.max(...known)).toISOString() : null
}

/** 마지막 갱신 뒤 며칠째인지. 달력 날짜로 센다 (밤 11시 → 다음 날 새벽 1시는 1일, 같은 날은 0일) */
export function renewalDays(previousAt: string, at: string): number | undefined {
  const days = Math.round((Date.parse(localDateKey(at)) - Date.parse(localDateKey(previousAt))) / 86_400_000)
  return days >= 0 ? days : undefined
}

/** 그래프에서 지금 최고 기록에 처음 닿은 때 (마지막 별). 그래프에 그 기록이 없으면 null */
export function lastStarAt(
  plays: Array<Pick<Play, 'accuracy' | 'playedAt' | 'status' | 'source'>>,
  highest: number | null,
): string | null {
  const at = plays
    .filter((p) => !isLogMiss(p) && p.accuracy >= (highest ?? 0))
    .map((p) => Date.parse(p.playedAt))
    .filter(Number.isFinite)
  return at.length > 0 ? new Date(Math.min(...at)).toISOString() : null
}
