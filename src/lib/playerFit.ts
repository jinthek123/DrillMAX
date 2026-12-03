/**
 * 내 V-ARCHIVE 기록으로 행이봇 추천을 보정하는 값.
 * - DJ CLASS는 버튼별 DJ POWER TOP100 합계이고, TOP100은 구곡 상위 70개 + 신곡 상위 30개다
 *   (내 기록으로 4버튼 모두 V-ARCHIVE djPowerSum과 0.05 이내로 맞았다). 그래서 커트라인도 구곡 70위 · 신곡 30위가 따로다.
 *   최대 DJ POWER가 그 커트라인보다 낮은 패턴은 아무리 잘 쳐도 DJ CLASS가 오르지 않는다
 *   → "TOP100에 넣어 더 얻을 수 있는 DJ POWER"로 본다.
 * - 같은 층대(13.1~13.3 → 13층)에서 내 TOP100 기록의 정확도 중앙값을 "평소 정확도"로 보고,
 *   그보다 낮게 친 곡은 연습으로 오를 곡(추천), 그 이상인 곡은 편한 곡(쉬는곡)으로 본다.
 * 최대 DJ POWER는 SC 여부와 레벨로 정해진다 (SC 12 = 86.67, SC 15 = 99.99, NM·HD·MX 15 = 68.91 …).
 */
import { archiveIdKey, type ArchiveDjPowerMap } from './archiveApi'
import type { ButtonMode, Difficulty } from '../types'

/** TOP100 = 구곡 상위 70 + 신곡 상위 30 */
const TOP_OLD = 70
const TOP_NEW = 30
/** 평소 정확도로 쓰려면 그 층대에 이만큼은 기록이 있어야 한다 */
const BAND_MIN_SAMPLES = 3

export interface PlayerFit {
  /** TOP100에 넣어 더 얻을 수 있는 DJ POWER (점수). 레벨을 모르면 null */
  gain(songId: number, pattern: string, level: number | undefined): number | null
  /** 같은 층대 평소 정확도 − 내 정확도 (%p). 안 친 패턴이거나 평소 정확도를 모르면 null */
  deficit(songId: number, pattern: string, floor: number): number | null
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * `djPowers`(V-ARCHIVE 기록)에서 그 버튼의 보정 값을 만든다. 그 버튼 기록이 없으면 null.
 * `newTabOf`: 곡 번호 → 신곡 여부 (songs.json). 안 친 곡이 신곡인지 알 때 쓴다.
 */
export function buildPlayerFit(
  djPowers: ArchiveDjPowerMap | null | undefined,
  button: ButtonMode,
  newTabOf?: (songId: number) => boolean | undefined,
): PlayerFit | null {
  if (!djPowers) return null
  const prefix = `${button}|`
  const rows = [...djPowers.entries()].filter(([key]) => key.startsWith(prefix)).map(([, row]) => row)
  if (rows.length === 0) return null

  // 커트라인: 구곡 70위 · 신곡 30위 (모자라면 0: 어떤 기록이든 들어간다)
  const byPower = (a: { djpower: number }, b: { djpower: number }) => b.djpower - a.djpower
  const oldTop = rows.filter((r) => !r.newTab).sort(byPower).slice(0, TOP_OLD)
  const newTop = rows.filter((r) => r.newTab).sort(byPower).slice(0, TOP_NEW)
  const cutoffOld = oldTop.length >= TOP_OLD ? oldTop[TOP_OLD - 1].djpower : 0
  const cutoffNew = newTop.length >= TOP_NEW ? newTop[TOP_NEW - 1].djpower : 0

  // 곡 번호 → 신곡 여부: 내 기록(어느 버튼이든) → songs.json 순. 모르면 구곡.
  const newTabById = new Map<number, boolean>()
  for (const [key, row] of djPowers) {
    const id = Number(key.slice(key.lastIndexOf('#') + 1))
    if (Number.isFinite(id)) newTabById.set(id, row.newTab)
  }
  const isNew = (songId: number) => newTabById.get(songId) ?? newTabOf?.(songId) ?? false

  // SC 여부 + 레벨 → 최대 DJ POWER (내 기록에서 읽는다)
  const maxByLevel = new Map<string, number>()
  for (const r of rows) if (typeof r.level === 'number') maxByLevel.set(`${r.sc}|${r.level}`, r.max)

  // 층대별 평소 정확도: TOP100(구곡 70 + 신곡 30) 기록의 중앙값. 표본이 적은 층대는 가장 가까운 층대 값을 쓴다.
  const top = [...oldTop, ...newTop]
  const bands = new Map<number, number[]>()
  for (const r of top) {
    if (typeof r.floor !== 'number') continue
    const band = Math.floor(r.floor / 10)
    bands.set(band, [...(bands.get(band) ?? []), r.score])
  }
  const usual = [...bands.entries()]
    .filter(([, scores]) => scores.length >= BAND_MIN_SAMPLES)
    .map(([band, scores]) => ({ band, accuracy: median(scores) }))
  const usualAt = (floor: number): number | null => {
    if (usual.length === 0) return null
    const band = Math.floor(floor / 10)
    return usual.reduce((best, row) =>
      Math.abs(row.band - band) < Math.abs(best.band - band) ? row : best,
    ).accuracy
  }

  return {
    gain(songId, pattern, level) {
      const mine = djPowers.get(archiveIdKey(button, pattern as Difficulty, songId))
      const max = mine?.max ?? (typeof level === 'number' ? maxByLevel.get(`${pattern === 'SC'}|${level}`) : undefined)
      if (max == null) return null
      const now = mine?.djpower ?? 0
      // 구곡은 구곡 70위, 신곡은 신곡 30위 커트라인. TOP100 안이면 지금 값에서, 밖이면 커트라인에서부터 늘어난다
      const cutoff = isNew(songId) ? cutoffNew : cutoffOld
      return Math.max(0, max - Math.max(now, cutoff))
    },
    deficit(songId, pattern, floor) {
      const mine = djPowers.get(archiveIdKey(button, pattern as Difficulty, songId))
      if (!mine) return null
      const expected = usualAt(floor)
      return expected == null ? null : expected - mine.score
    },
  }
}
