/**
 * 내 V-ARCHIVE 기록으로 행이봇 추천을 보정하는 값.
 * - DJ CLASS는 버튼별 DJ POWER TOP100 합계이고, TOP100은 구곡 상위 70개 + 신곡 상위 30개다
 *   (내 기록으로 4버튼 모두 V-ARCHIVE djPowerSum과 0.05 이내로 맞았다). 그래서 커트라인도 구곡 70위 · 신곡 30위가 따로다.
 *   최대 DJ POWER가 그 커트라인보다 낮은 패턴은 아무리 잘 쳐도 DJ CLASS가 오르지 않는다
 *   → "TOP100에 넣어 더 얻을 수 있는 DJ POWER"로 본다.
 * - 예상 정확도: 비슷한 층의 내 기록을 가까운 층 · 최근에 갱신한 것일수록 무겁게 본 중앙값 (요즘 실력).
 *   과거 시점의 기록만으로 그 뒤 15일 동안 갱신한 점수를 맞혀 보고 정했다. TOP100 중앙값을 쓰던 예전 방식은
 *   요즘 실력을 낮게 봤다 (8B 평균 −2.05%p → +0.2%p). 행이봇 상수별 보정은 더 맞지 않아서 넣지 않았다.
 * 최대 DJ POWER는 SC 여부와 레벨로 정해진다 (SC 12 = 86.67, SC 15 = 99.99, NM·HD·MX 15 = 68.91 …).
 */
import { archiveIdKey, type ArchiveDjPowerMap } from './archiveApi'
import { floorStep } from './floorStep'
import type { ButtonMode, Difficulty } from '../types'

/** TOP100 = 구곡 상위 70 + 신곡 상위 30 */
const TOP_OLD = 70
const TOP_NEW = 30

const DAY_MS = 86_400_000
/** 예상 정확도: 갱신한 지 이만큼(일) 지날 때마다 무게가 약 1/3로 준다 */
const RECENCY_DAYS = 60
/** 예상 정확도: 층 거리 무게의 폭 (칸) · 볼 범위 (칸) · 최소 기록 수 */
const STEP_WIDTH = 2
const STEP_RANGE = 4
const EXPECTED_MIN = 5
/** 100%에 가까운 층에서도 비율이 튀지 않게 하는 여유의 최솟값 (%p) */
const ROOM_MIN = 0.15

/** 상승세: 이 기간(일) 안의 갱신을 그 이전 기록과 비교한다. 층 범위(칸) · 최소 갱신 수 · 최소 날짜 수 · 최소 비교 수 */
const RISE_DAYS = 60
const RISE_RANGE = 3
const RISE_MIN = 8
/** 한꺼번에 올린 기록만으로 상승세로 보지 않게, 서로 다른 날이 이만큼은 있어야 한다 */
const RISE_MIN_DAYS = 3
/**
 * 100%까지 남은 차이가 이 비율 이상 줄고, 최근 · 예전 기록을 하나씩 짝지었을 때 최근이 이 비율 이상 높아야 상승세.
 * 느슨하게 잡으면(20%만) 내 기록에서 절반 넘는 층이 늘 상승세로 나왔다.
 */
const RISE_RATIO = 0.25
const RISE_WINS = 0.65

/** 비슷한 층에서 최근 갱신한 기록이 예전 기록보다 확실히 좋다 */
export interface Rise {
  /** 최근 갱신한 패턴 수 */
  count: number
  /** 예전 기록 · 최근 갱신한 기록의 정확도 중앙값 */
  before: number
  after: number
}

/** 패턴 하나의 내 기록과 요즘 실력 */
export interface PlayerRecord {
  /** 내 정확도. 안 친 패턴이면 null */
  score: number | null
  /** 갱신한 지 며칠 됐는지. 모르면 null */
  ageDays: number | null
  /** 요즘 실력으로 본 예상 정확도. 비슷한 층의 기록이 적으면 null */
  expected: number | null
  /** 예상보다 모자란 정도: 100%까지 남은 차이가 예상의 몇 배 더 큰지 (0 = 예상대로, 1 = 두 배). 모르면 null */
  shortfall: number | null
}

export interface PlayerFit {
  /** TOP100에 넣어 더 얻을 수 있는 DJ POWER (점수). 레벨을 모르면 null */
  gain(songId: number, pattern: string, level: number | undefined): number | null
  record(songId: number, pattern: string, floor: number): PlayerRecord
  /** 이 층 근처의 상승세. 없으면 null */
  rise(floor: number): Rise | null
}

/** 무게를 준 중앙값 */
function weightedMedian(rows: Array<{ value: number; weight: number }>): number {
  const sorted = rows.slice().sort((a, b) => a.value - b.value)
  const half = sorted.reduce((sum, r) => sum + r.weight, 0) / 2
  let seen = 0
  for (const row of sorted) {
    seen += row.weight
    if (seen >= half) return row.value
  }
  return sorted[sorted.length - 1].value
}

const median = (values: number[]) => weightedMedian(values.map((value) => ({ value, weight: 1 })))

/** 같은 칸이면 답이 같으므로 한 번만 계산한다 */
function perStep<T>(compute: (step: number) => T): (floor: number) => T {
  const cache = new Map<number, T>()
  return (floor) => {
    const step = floorStep(floor)
    if (!cache.has(step)) cache.set(step, compute(step))
    return cache.get(step)!
  }
}

/**
 * `djPowers`(V-ARCHIVE 기록)에서 그 버튼의 보정 값을 만든다. 그 버튼 기록이 없으면 null.
 * `newTabOf`: 곡 번호 → 신곡 여부 (songs.json). 안 친 곡이 신곡인지 알 때 쓴다.
 */
export function buildPlayerFit(
  djPowers: ArchiveDjPowerMap | null | undefined,
  button: ButtonMode,
  newTabOf?: (songId: number) => boolean | undefined,
  now: number = Date.now(),
): PlayerFit | null {
  if (!djPowers) return null
  const prefix = `${button}|`
  const rows = [...djPowers.entries()].filter(([key]) => key.startsWith(prefix)).map(([, row]) => row)
  if (rows.length === 0) return null

  // 커트라인: 구곡 70위 · 신곡 30위 (모자라면 0: 어떤 기록이든 들어간다)
  const cutoff = (newTab: boolean, size: number) =>
    rows
      .filter((r) => r.newTab === newTab)
      .map((r) => r.djpower)
      .sort((a, b) => b - a)[size - 1] ?? 0
  const cutoffOld = cutoff(false, TOP_OLD)
  const cutoffNew = cutoff(true, TOP_NEW)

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

  const ageOf = (updatedAt: number | undefined) =>
    updatedAt == null ? null : Math.max(0, (now - updatedAt) / DAY_MS)
  const placed = rows.flatMap((r) =>
    typeof r.floor === 'number' ? [{ score: r.score, step: floorStep(r.floor), age: ageOf(r.updatedAt) }] : [],
  )
  // 날짜를 모르는 기록은 가장 오래된 기록으로 친다
  const oldest = placed.reduce((max, r) => Math.max(max, r.age ?? 0), 0)

  const expectedAt = perStep((step) => {
    const near = placed.filter((r) => Math.abs(r.step - step) <= STEP_RANGE)
    if (near.length < EXPECTED_MIN) return null
    return weightedMedian(
      near.map((r) => ({
        value: r.score,
        weight: Math.exp(-(r.age ?? oldest) / RECENCY_DAYS - ((r.step - step) / STEP_WIDTH) ** 2 / 2),
      })),
    )
  })

  const riseAt = perStep((step): Rise | null => {
    const near = placed.filter((r) => Math.abs(r.step - step) <= RISE_RANGE)
    const fresh = near.filter((r) => r.age != null && r.age <= RISE_DAYS)
    const earlier = near.filter((r) => r.age == null || r.age > RISE_DAYS)
    if (fresh.length < RISE_MIN || earlier.length < RISE_MIN) return null
    if (new Set(fresh.map((r) => Math.floor(r.age!))).size < RISE_MIN_DAYS) return null
    const before = median(earlier.map((r) => r.score))
    const after = median(fresh.map((r) => r.score))
    const closed = (after - before) / Math.max(100 - before, ROOM_MIN)
    if (closed < RISE_RATIO) return null
    let wins = 0
    for (const a of fresh) for (const b of earlier) wins += a.score > b.score ? 1 : a.score === b.score ? 0.5 : 0
    return wins / (fresh.length * earlier.length) >= RISE_WINS ? { count: fresh.length, before, after } : null
  })

  return {
    gain(songId, pattern, level) {
      const mine = djPowers.get(archiveIdKey(button, pattern as Difficulty, songId))
      const max = mine?.max ?? (typeof level === 'number' ? maxByLevel.get(`${pattern === 'SC'}|${level}`) : undefined)
      if (max == null) return null
      const now = mine?.djpower ?? 0
      // 구곡은 구곡 70위, 신곡은 신곡 30위 커트라인. TOP100 안이면 지금 값에서, 밖이면 커트라인에서부터 늘어난다
      return Math.max(0, max - Math.max(now, isNew(songId) ? cutoffNew : cutoffOld))
    },
    record(songId, pattern, floor) {
      const mine = djPowers.get(archiveIdKey(button, pattern as Difficulty, songId))
      const expected = expectedAt(floor)
      return {
        score: mine?.score ?? null,
        ageDays: ageOf(mine?.updatedAt),
        expected,
        shortfall:
          mine && expected != null ? (expected - mine.score) / Math.max(100 - expected, ROOM_MIN) : null,
      }
    },
    rise: riseAt,
  }
}
