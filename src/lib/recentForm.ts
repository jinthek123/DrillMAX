import type { Play } from '../types'

/** 최근 폼: 최근 몇 판을 볼지 · 최소 몇 판이 있어야 볼지 */
const RECENT_PLAYS = 5
const RECENT_MIN = 3
/** LAST 5 차이를 내려면 최근 판 이전에 이만큼은 판이 있어야 한다 (적으면 비교 기준이 흔들린다) */
const BASELINE_MIN = 3

export interface RecentForm {
  /** 최근 판 평균 정확도 */
  average: number
  /**
   * 최근 판 평균 − 그 이전 판 평균 (LAST 5).
   * 최근 판을 기준에 섞으면 차이가 늘 작게 나오고, 판이 적으면 항상 0이 되므로 이전 판끼리만 평균한다.
   * 이전 판이 3판보다 적으면 null (비교하지 않는다).
   */
  gap: number | null
  /** 최근 판의 표본 표준편차 (STD, n−1로 나눈다: 3~5판처럼 표본이 적을 때 모집단 식은 작게 나온다) */
  spread: number
  /** 본 판 수 (3~5) */
  count: number
}

/** 최근 폼 (시간순 플레이). 판이 3판보다 적으면 숫자가 크게 흔들려서 null. */
export function recentForm(plays: Array<Pick<Play, 'accuracy'>>): RecentForm | null {
  if (plays.length < RECENT_MIN) return null
  const accs = plays.map((p) => p.accuracy)
  const recent = accs.slice(-RECENT_PLAYS)
  const earlier = accs.slice(0, -recent.length)
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
  const average = mean(recent)
  const spread = Math.sqrt(recent.reduce((sum, v) => sum + (v - average) ** 2, 0) / (recent.length - 1))
  const gap = earlier.length >= BASELINE_MIN ? average - mean(earlier) : null
  return { average, gap, spread, count: recent.length }
}

/**
 * 행이봇 추천에 쓰는 폼 판정.
 * - 좋음 (+1): 최근 평균이 이전 판보다 0.30 이상 높고, 기복이 ±0.60 이하 (잘 되고 안정적)
 * - 나쁨 (−1): 최근 평균이 이전 판보다 0.30 이상 낮거나, 기복이 ±1.00 이상 (안 되거나 흔들림)
 * - 그 밖 · 3판 미만: 0. 이전 판이 적어 비교할 수 없으면 기복만 본다 (나쁨만 가능).
 */
const FORM_GAP = 0.3
const FORM_STABLE = 0.6
const FORM_SHAKY = 1.0

export function formShift(form: RecentForm | null | undefined): -1 | 0 | 1 {
  if (!form) return 0
  if ((form.gap != null && form.gap <= -FORM_GAP) || form.spread >= FORM_SHAKY) return -1
  if (form.gap != null && form.gap >= FORM_GAP && form.spread <= FORM_STABLE) return 1
  return 0
}

/** 차이 글자: +0.42 / −0.42 (빼기는 넓은 −) */
export function formatGap(gap: number): string {
  return `${gap >= 0 ? '+' : '−'}${Math.abs(gap).toFixed(2)}`
}
