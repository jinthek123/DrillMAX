import { floorStep } from './floorStep'
import { hangCatalog, type HangSong } from './hangCatalog'
import { patternThemes } from './patternThemes'
import type { PlayerFit, PlayerRecord, Rise } from './playerFit'
import type { ButtonMode, Difficulty } from '../types'

// 층 거리는 모두 "칸" 단위다. 층 이름 12.1·12.2·12.3은 12층 하·중·상이고 13.3 다음 칸은 14.1이다.
/** 추천곡: 기준 곡에서 위아래 이 칸 수까지 */
const FLOOR_LIMIT = 3
/** 쉬는곡: 기준 곡보다 이 칸 수 아래(또는 그보다 낮은 가장 가까운 층)에서 고른다 */
const REST_FLOOR_DROP = 5
/** 기준 곡이 이 층 이하(22 = 2.2층)면 쉬는곡을 가장 낮은 층(1층)부터 고른다 (-5칸이 1.1층 아래로 내려가서) */
const REST_FROM_BOTTOM_FLOOR = 22
const PICK_SIZE = 5
const REST_SIZE = 5
const REST_LOWER_COUNT = 2
/** 쉬는곡 보조 층: 쉬는곡 층에서 이 칸 수 안의 다음 층 (보통 더 낮은 층, 1층부터 고를 때는 바로 위 층) */
const REST_LOWER_SPAN = 3

export interface TagChip {
  name: string
  score: number
}

export interface RecommendPick {
  title: string
  pattern: string
  level?: number
  floorName: string
  floorDelta: number
  titleJacket?: string
  /** 기준 곡과 같은 패턴 주제(플레이리스트 묶음). 순위에만 쓰고 화면에는 행이봇 상수만 보여 준다. */
  sharedThemes: string[]
  tags: TagChip[]
  /** TOP100에 넣어 더 얻을 수 있는 DJ POWER (점수). 모르면 없음 */
  djPowerGain?: number
  /** 내 기록과 요즘 실력으로 본 예상 정확도. V-ARCHIVE 기록이 없으면 없음 */
  record?: PlayerRecord
}

export interface ElixirRecommendation {
  button: string
  title: string
  pattern: string
  level?: number
  floorName: string
  titleJacket?: string
  tags: TagChip[]
  picks: RecommendPick[]
  rests: RecommendPick[]
  /** 최근 폼 · 상승세 반영: 1 = 한 칸 위, −1 = 한 칸 아래, 0 = 그대로 */
  shift: -1 | 0 | 1
  /** 가운데 곡 근처 층의 상승세 (V-ARCHIVE 갱신). 없으면 null */
  rise: Rise | null
}

function tagsOf(raw: Record<string, number> | undefined): Map<string, number> {
  const tags = new Map<string, number>()
  if (!raw) return tags
  for (const [name, score] of Object.entries(raw)) {
    if (!name.trim() || !Number.isFinite(score) || score <= 0) continue
    tags.set(name, score)
  }
  return tags
}

function chips(tags: Map<string, number>): TagChip[] {
  return [...tags.entries()]
    .map(([name, score]) => ({ name, score }))
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'ko'))
}

function similarity(seed: Map<string, number>, other: Map<string, number>): number {
  let dot = 0
  let seedNorm = 0
  let otherNorm = 0
  for (const score of seed.values()) seedNorm += score * score
  for (const score of other.values()) otherNorm += score * score
  if (seedNorm === 0 || otherNorm === 0) return 0
  for (const [name, score] of seed) {
    const otherScore = other.get(name)
    if (otherScore == null) continue
    dot += score * otherScore
  }
  return dot / Math.sqrt(seedNorm * otherNorm)
}

const TAG3_FLOOR_WORTH = 2
const COSINE_WEIGHT = 0.45
/**
 * 같은 패턴 주제(유저 플레이리스트: 드르륵·동치·폭타 …)를 공유하면 0.9칸 가까운 곡으로 친다.
 * 한 칸 차이를 넘지 않게 해서, 주로 같은 칸 안의 순서만 바꾼다. 주제는 하나만 센다.
 */
const THEME_FLOOR_WORTH = 0.9
const THEME_MAX = 1
/**
 * 내 기록 보정 (추천곡만). 모두 합쳐도 한 칸 안팎이라 층·상수로 정한 순서를 크게 뒤집지 않는다.
 * - TOP100에 넣어 더 얻을 DJ POWER: 추천 범위 안에서 가장 큰 곡을 0.6칸, 나머지는 그 비율만큼 (DJ CLASS가 실제로 오르는 곡).
 * - 요즘 실력으로 본 예상보다 낮게 친 만큼: 100%까지 남은 차이가 예상의 두 배면 0.4칸 (지금 치면 오를 곡).
 *   갱신한 지 180일이 되도록 묵은 기록이면 최대 0.2칸을 더한다.
 * - 3일 안에 갱신한 곡은 0.5칸 뒤로 (방금 올린 곡을 또 권하지 않는다).
 */
const DJ_POWER_GAIN_WORTH = 0.6
const SHORTFALL_WORTH = 0.4
const STALE_WORTH = 0.2
const STALE_DAYS = 180
const FRESH_WORTH = 0.5
const FRESH_DAYS = 3

/** 예상보다 낮은 기록 · 묵은 기록 · 방금 갱신한 기록 (칸) */
function recordFit(record: PlayerRecord | null): number {
  if (!record) return 0
  const age = record.ageDays
  const short = Math.min(Math.max(record.shortfall ?? 0, 0), 1)
  const stale = age == null ? 0 : Math.min(age / STALE_DAYS, 1)
  return short * (SHORTFALL_WORTH + stale * STALE_WORTH) - (age != null && age <= FRESH_DAYS ? FRESH_WORTH : 0)
}

/** 서로 상수 3인 태그 개수. 1·2와 깨진 큰 숫자는 넣지 않는다. */
function sharedTag3Count(seed: Map<string, number>, other: Map<string, number>): number {
  let count = 0
  for (const [name, score] of seed) {
    if (score === 3 && other.get(name) === 3) count += 1
  }
  return count
}

/**
 * 추천 적합도. 클수록 앞.
 * 가까운 층이 기본이고, 상수 3을 하나 공유하면 2칸 떨어진 것까지 같은 칸보다 앞선다 (13.3 기준 14.1·14.2도 해당).
 * 유사도는 그 차이를 뒤집지 못할 만큼만 더한다.
 */
function recommendFit(row: RankedSong, gainFull = 1, center = 0): number {
  return (
    row.sharedTag3 * TAG3_FLOOR_WORTH +
    Math.min(row.sharedThemes.length, THEME_MAX) * THEME_FLOOR_WORTH +
    Math.min((row.djPowerGain ?? 0) / gainFull, 1) * DJ_POWER_GAIN_WORTH +
    recordFit(row.record) +
    row.score * COSINE_WEIGHT -
    // 최근 폼에 따라 가장 가까운 칸을 한 칸 위(좋음) · 아래(나쁨)로 옮긴다
    Math.abs(row.floorDelta - center)
  )
}

interface RankedSong {
  song: HangSong
  tags: Map<string, number>
  score: number
  sharedTag3: number
  sharedThemes: string[]
  /** 칸 번호 (floorStep) */
  step: number
  /** 기준 곡과의 칸 차이 */
  floorDelta: number
  /** TOP100에 넣어 더 얻을 수 있는 DJ POWER. 모르면 null */
  djPowerGain: number | null
  /** 내 기록과 예상 정확도. V-ARCHIVE 기록이 없으면 null */
  record: PlayerRecord | null
}

/** `jackets/553.webp` → 553 (V-ARCHIVE 곡 번호) */
function songIdOfJacket(jacket: string | undefined): number | null {
  const m = jacket ? /(\d+)\.\w+$/.exec(jacket) : null
  return m ? Number(m[1]) : null
}

function restTagBlocked(row: RankedSong): boolean {
  return (row.tags.get('연타') ?? 0) >= 1 || (row.tags.get('따닥') ?? 0) >= 2
}

function byTitle(a: RankedSong, b: RankedSong): number {
  return a.song.title.localeCompare(b.song.title, 'ko')
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = items.slice()
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const swap = copy[i]
    copy[i] = copy[j]
    copy[j] = swap
  }
  return copy
}

function rollRandom(title: string, pattern: string, roll: number, salt: number) {
  let state = salt >>> 0
  const text = `${title}|${pattern}|${roll}`
  for (let i = 0; i < text.length; i++) {
    state = Math.imul(state ^ text.charCodeAt(i), 16777619)
  }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function rankSongs(
  songs: HangSong[],
  seed: HangSong,
  seedTags: Map<string, number>,
  button: string,
  fit?: PlayerFit | null,
): RankedSong[] {
  const seedThemes = new Set(patternThemes(button, seed.title, seed.pattern))
  const seedStep = floorStep(seed.floor)
  return songs
    // 가운데 곡 자신만 뺀다 (동명곡의 다른 곡은 추천 후보로 남긴다)
    .filter((song) => song !== seed && Number.isFinite(song.floor))
    .map((song) => {
      const tags = tagsOf(song.tags)
      return {
        song,
        tags,
        score: similarity(seedTags, tags),
        sharedTag3: sharedTag3Count(seedTags, tags),
        sharedThemes:
          seedThemes.size === 0
            ? []
            : patternThemes(button, song.title, song.pattern).filter((t) => seedThemes.has(t)),
        step: floorStep(song.floor),
        floorDelta: floorStep(song.floor) - seedStep,
        ...(() => {
          const id = songIdOfJacket(song.title_jacket)
          if (id == null || !fit) return { djPowerGain: null, record: null }
          return {
            djPowerGain: fit.gain(id, song.pattern, song.level),
            record: fit.record(id, song.pattern, song.floor),
          }
        })(),
      }
    })
}

function toPick(row: RankedSong): RecommendPick {
  return {
    title: row.song.title,
    pattern: row.song.pattern,
    level: row.song.level,
    floorName: row.song.floorName,
    floorDelta: row.floorDelta,
    titleJacket: row.song.title_jacket,
    sharedThemes: row.sharedThemes,
    tags: chips(row.tags),
    djPowerGain: row.djPowerGain ?? undefined,
    record: row.record ?? undefined,
  }
}

/** `step`보다 높은 칸 중 가장 낮은 칸. */
function nextStepAbove(rows: RankedSong[], step: number): number | null {
  let nearest: number | null = null
  for (const row of rows) {
    if (row.step <= step) continue
    if (nearest == null || row.step < nearest) nearest = row.step
  }
  return nearest
}

/** `step` 이하(below면 미만)인 칸 중 가장 높은 칸. */
function nearestStep(rows: RankedSong[], step: number, below: boolean): number | null {
  let nearest: number | null = null
  for (const row of rows) {
    if (below ? row.step >= step : row.step > step) continue
    if (nearest == null || row.step > nearest) nearest = row.step
  }
  return nearest
}

export function recommendForChart(
  chart: {
    title: string
    /** songs.json 곡 번호. 있으면 행이봇 곡을 번호로 찾는다 (동명곡 구분) */
    titleId?: number
    button: ButtonMode
    pattern: Difficulty
  },
  rolls?: { picks?: number; rests?: number },
  /** 내 V-ARCHIVE 기록 보정. 있으면 추천곡은 DJ POWER · 정확도로, 쉬는곡은 편한 곡 순으로 */
  fit?: PlayerFit | null,
  /**
   * 기준 곡의 최근 폼 판정 (`formShift`: DASHBOARD의 LAST 5 · STD). 1이면 추천곡 중심을 한 칸 위로, 쉬는곡은 한 칸 덜 내려가고,
   * −1이면 추천곡 중심을 한 칸 아래로, 쉬는곡은 한 칸 더 내려간다.
   */
  formShift: -1 | 0 | 1 = 0,
): ElixirRecommendation {
  const file = hangCatalog(chart.button)
  const seedSong = file.songs.find(
    (song) =>
      song.pattern === chart.pattern &&
      (chart.titleId != null && song.titleId != null
        ? song.titleId === chart.titleId
        : song.title === chart.title),
  )
  if (!seedSong) {
    return {
      button: chart.button,
      title: chart.title,
      pattern: chart.pattern,
      floorName: '',
      tags: [],
      picks: [],
      rests: [],
      shift: 0,
      rise: null,
    }
  }
  // 가운데 곡의 최근 폼에, 비슷한 층의 상승세를 더한다. V-ARCHIVE는 최고 기록만 있어 하락은 알 수 없다 (올리기만 한다)
  const rise = fit?.rise(seedSong.floor) ?? null
  const shift = Math.min(1, formShift + (rise ? 1 : 0)) as -1 | 0 | 1
  const seedTags = tagsOf(seedSong.tags)
  const ranked = rankSongs(file.songs, seedSong, seedTags, chart.button, fit)
  const eligible = ranked.filter((row) => Math.abs(row.floorDelta) <= FLOOR_LIMIT)
  // DJ POWER 가산은 추천 범위 안에서 가장 큰 값 대비 비율로 (커트라인보다 높은 층은 거의 다 크게 나와서)
  const gainFull = Math.max(1, ...eligible.map((row) => row.djPowerGain ?? 0))
  const pickRoll = rolls?.picks ?? 0
  const picks = (
    pickRoll === 0
      ? eligible
          .slice()
          .sort((a, b) => recommendFit(b, gainFull, shift) - recommendFit(a, gainFull, shift) || byTitle(a, b))
      : shuffle(
          eligible,
          rollRandom(seedSong.title, seedSong.pattern, pickRoll, 1),
        )
  ).slice(0, PICK_SIZE)
  // 쉬는곡 층: 기준에서 5칸 아래(없으면 그보다 낮은 가장 가까운 층).
  // 기준이 2.2층 이하면 5칸 아래가 1층보다 낮아서 가장 낮은 층(1층)부터 고르고, 보조 층은 그 바로 위 층.
  const fromBottom = seedSong.floor <= REST_FROM_BOTTOM_FLOOR
  const bottomStep = ranked.reduce<number | null>(
    (low, row) => (low == null || row.step < low ? row.step : low),
    null,
  )
  const restFloor = fromBottom
    ? bottomStep
    : nearestStep(ranked, floorStep(seedSong.floor) - (REST_FLOOR_DROP - shift), false)
  const otherCandidate =
    restFloor == null
      ? null
      : fromBottom
        ? nextStepAbove(ranked, restFloor)
        : nearestStep(ranked, restFloor, true)
  const lowerFloor =
    restFloor != null &&
    otherCandidate != null &&
    Math.abs(restFloor - otherCandidate) <= REST_LOWER_SPAN &&
    // 바닥부터 고를 때 보조 층이 기준 곡 층에 닿으면 쉬는곡이 아니다
    !(fromBottom && otherCandidate >= floorStep(seedSong.floor))
      ? otherCandidate
      : null
  const restRoll = rolls?.rests ?? 0
  const pickRest = (pool: RankedSong[], count: number, salt: number) => {
    if (count <= 0 || pool.length === 0) return []
    const random = rollRandom(seedSong.title, seedSong.pattern, restRoll, salt)
    // 쉬는곡 기본 순서: 예상 정확도 이상으로 친 편한 곡 → 안 친 곡 → 예상보다 낮게 친 곡, 그 안에서는 결이 다른 곡부터
    const ease = (row: RankedSong) => {
      const short = row.record?.shortfall
      return short == null ? 1 : short <= 0 ? 2 : 0
    }
    const ordered =
      restRoll === 0
        ? shuffle(pool, random).sort((a, b) => ease(b) - ease(a) || a.score - b.score)
        : shuffle(pool, random)
    return ordered.slice(0, count)
  }
  const mainPool =
    restFloor == null
      ? []
      : ranked.filter((row) => row.step === restFloor && !restTagBlocked(row))
  const lowerPool =
    lowerFloor == null
      ? []
      : ranked.filter((row) => row.step === lowerFloor && !restTagBlocked(row))
  const lowerCount = Math.min(REST_LOWER_COUNT, lowerPool.length, REST_SIZE)
  const main = pickRest(mainPool, REST_SIZE - lowerCount, 2)
  const lower = pickRest(lowerPool, REST_SIZE - main.length, 3)
  const rests = [...main, ...lower]

  return {
    button: chart.button,
    title: seedSong.title,
    pattern: seedSong.pattern,
    level: seedSong.level,
    floorName: seedSong.floorName,
    titleJacket: seedSong.title_jacket,
    tags: chips(seedTags),
    picks: picks.map((row) => toPick(row)),
    rests: rests.map((row) => toPick(row)),
    shift,
    rise,
  }
}

/** 층 차이 표시. 칸 수를 정수로 (13.3 → 14.1은 +1, 13.3 → 13.1은 -2). */
export function floorGapParen(delta: number): string {
  if (delta === 0) return '(±0)'
  const gap = String(Math.abs(delta))
  return delta > 0 ? `(+${gap})` : `(-${gap})`
}
