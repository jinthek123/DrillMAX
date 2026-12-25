import { recordArchiveHistory } from './archiveHistory'
import { archiveUrl } from './bridgeUrl'
import { loadSettings } from './settings'
import type { ButtonMode, Difficulty } from '../types'

export interface ArchiveRecord {
  /** 곡 번호 (songs.json title). 오면 동명곡도 구분된다. */
  title?: number
  name: string
  pattern: string
  /** 판정 모드 (NM · HD · MX). 지금 조회 API는 주지 않지만, 오면 노말 기록만 쓴다. */
  judge?: string | null
  score: number
  maxCombo?: boolean | number
  button?: number
  /** 이 기록의 DJ POWER (테이블에 없으면 0) */
  djpower?: number
  /** 이 패턴의 최대 DJ POWER (정보 없으면 null) */
  maxDjpower?: number | null
  /** 패턴 레벨 (1~15) */
  level?: number
  /** 층 정수값 (141 = 14.1층). 층이 없는 패턴은 null */
  floor?: number | null
  /** 신곡 여부 (DJ CLASS TOP100은 구곡 70 + 신곡 30) */
  newTab?: boolean
  /** 이 기록을 갱신한 때 (ISO 8601) */
  updatedAt?: string | null
}

interface ArchiveResponse {
  success?: boolean
  /** 유저 번호 (닉네임과 달리 바뀌지 않는다) */
  userNo?: number
  nickname?: string
  records?: ArchiveRecord[]
  data?: ArchiveRecord[]
}

const BUTTONS: ButtonMode[] = ['4B', '5B', '6B', '8B']

function buttonNumber(button: ButtonMode): number {
  return Number(button.replace('B', ''))
}

/** Open API 조회토큰 — Bearer 유무 모두 허용 */
function authHeader(token: string): string {
  const t = token.trim()
  if (/^bearer\s+/i.test(t)) return t
  return t
}

export function archiveKey(
  button: ButtonMode,
  difficulty: Difficulty,
  title: string,
): string {
  return `${button}|${difficulty}|${title}`
}

function extractRecords(json: unknown): ArchiveRecord[] {
  if (!json || typeof json !== 'object') return []
  if (Array.isArray(json)) return json as ArchiveRecord[]
  const obj = json as Record<string, unknown>
  for (const key of ['records', 'data', 'list', 'patterns']) {
    const v = obj[key]
    if (Array.isArray(v)) return v as ArchiveRecord[]
  }
  for (const v of Object.values(obj)) {
    if (
      Array.isArray(v) &&
      v[0] &&
      typeof v[0] === 'object' &&
      'name' in (v[0] as object)
    ) {
      return v as ArchiveRecord[]
    }
  }
  return []
}

async function fetchButtonRecords(
  button: ButtonMode,
  opts: { token?: string; nickname?: string },
): Promise<{ nickname: string | null; userNo?: number; records: ArchiveRecord[] }> {
  const btn = buttonNumber(button)
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }

  let url: string
  if (opts.token?.trim()) {
    url = archiveUrl(`/api/v2/open-token/archive/button/${btn}`)
    headers.Authorization = authHeader(opts.token)
  } else if (opts.nickname?.trim()) {
    url = archiveUrl(
      `/api/v2/archive/${encodeURIComponent(opts.nickname.trim())}/button/${btn}`,
    )
  } else {
    throw new Error('API 토큰 또는 닉네임이 필요합니다.')
  }

  const res = await fetch(url, { headers })
  if (!res.ok) {
    let detail = ''
    try {
      const errJson = (await res.json()) as { message?: string }
      if (errJson.message) detail = `: ${errJson.message}`
    } catch {
      /* ignore */
    }
    throw new Error(`기록 조회 실패 (${button}, HTTP ${res.status})${detail}`)
  }
  const json = (await res.json()) as ArchiveResponse
  if (json.success === false) {
    throw new Error('토큰이 유효하지 않거나 기록을 찾을 수 없습니다.')
  }
  return {
    nickname: json.nickname ?? opts.nickname ?? null,
    userNo: json.userNo,
    records: extractRecords(json),
  }
}

/** 토큰 유효성 검사 (4B 한 번 조회) + userNo 캐시 */
export async function validateApiToken(token: string): Promise<{
  ok: boolean
  nickname: string | null
  userNo?: string | null
  message?: string
}> {
  try {
    const { nickname, records } = await fetchButtonRecords('4B', { token })
    // 송신용 userNo 미리 캐시 (실패해도 조회 검증은 통과)
    let userNo: string | null = null
    try {
      const { fetchArchiveUserNo } = await import('./archiveUpload')
      userNo = await fetchArchiveUserNo(token)
    } catch {
      /* ignore */
    }
    return {
      ok: true,
      nickname,
      userNo,
      message: `연결됨 · 4B 기록 ${records.length}건`,
    }
  } catch (e) {
    return {
      ok: false,
      nickname: null,
      message: e instanceof Error ? e.message : '검증 실패',
    }
  }
}

export type ArchiveBestMap = Map<string, number>
/** 패턴별 내 기록 (DJ POWER · 최대 DJ POWER · 정확도 · 레벨 · 층 · 갱신한 때). 키는 `archiveIdKey` (곡 번호). */
export type ArchiveDjPowerMap = Map<
  string,
  {
    djpower: number
    max: number
    score: number
    sc: boolean
    newTab: boolean
    level?: number
    floor?: number
    /** 갱신한 때 (ms) */
    updatedAt?: number
  }
>
/** 패턴별 V-Archive 기록 갱신 일시 (ISO). 키는 `ArchiveBestMap`과 같다 */
export type ArchiveUpdatedAtMap = Map<string, string>
/** V-Archive에 MAX COMBO(또는 PP)로 기록된 패턴 키 */
export type ArchiveMaxComboSet = Set<string>

/** 곡 번호 기준 키. 동명곡(Alone 등)은 이름 키가 겹치므로 번호 키를 먼저 본다. */
export function archiveIdKey(
  button: ButtonMode,
  difficulty: Difficulty,
  songId: number,
): string {
  return `${button}|${difficulty}|#${songId}`
}

/**
 * 기록을 찾을 키. V-Archive 기록에는 곡 번호(title)가 늘 온다. 번호를 알면 번호로만 본다:
 * 이름으로 다시 찾으면 동명곡(Urban Night 170/267 등)의 다른 곡 점수를 빌려 오게 된다.
 */
export function archiveLookupKey(button: ButtonMode, difficulty: Difficulty, name: string, songId?: number): string {
  return typeof songId === 'number' ? archiveIdKey(button, difficulty, songId) : archiveKey(button, difficulty, name)
}

/** V-Archive 기준 이 패턴의 현재 기록. `best`가 null이면 기록 없음. */
export interface ArchiveStanding {
  best: number | null
  maxCombo: boolean
  /** 이 기록 전에 마지막으로 갱신한 때 (ISO). 모르면 null (`lastRenewedAt`) */
  renewedAt?: string | null
}

export function lookupArchiveStanding(
  bests: ArchiveBestMap,
  maxCombos: ArchiveMaxComboSet,
  button: ButtonMode,
  difficulty: Difficulty,
  name: string,
  songId?: number,
): ArchiveStanding {
  const key = archiveLookupKey(button, difficulty, name, songId)
  return { best: bests.get(key) ?? null, maxCombo: maxCombos.has(key) }
}

/** 4/5/6/8B 전체 PB를 맵으로 가져옴 */
export async function fetchAllArchiveBests(opts: {
  token?: string
  nickname?: string
}): Promise<{
  nickname: string | null
  bests: ArchiveBestMap
  maxCombos: ArchiveMaxComboSet
  djPowers: ArchiveDjPowerMap
  updatedAts: ArchiveUpdatedAtMap
}> {
  const bests: ArchiveBestMap = new Map()
  const maxCombos: ArchiveMaxComboSet = new Set()
  const djPowers: ArchiveDjPowerMap = new Map()
  const updatedAts: ArchiveUpdatedAtMap = new Map()
  let nickname: string | null = null

  for (const button of BUTTONS) {
    const result = await fetchButtonBests(button, opts)
    if (result.nickname) nickname = result.nickname
    for (const [key, score] of result.bests) bests.set(key, score)
    for (const key of result.maxCombos) maxCombos.add(key)
    for (const [key, power] of result.djPowers) djPowers.set(key, power)
    for (const [key, at] of result.updatedAts) updatedAts.set(key, at)
  }

  return { nickname, bests, maxCombos, djPowers, updatedAts }
}

/** 버튼 하나의 V-Archive 기록 (키는 모두 `버튼|…`로 시작). */
export async function fetchButtonBests(
  button: ButtonMode,
  opts: { token?: string; nickname?: string },
): Promise<{
  nickname: string | null
  bests: ArchiveBestMap
  maxCombos: ArchiveMaxComboSet
  djPowers: ArchiveDjPowerMap
  updatedAts: ArchiveUpdatedAtMap
}> {
  const bests: ArchiveBestMap = new Map()
  const maxCombos: ArchiveMaxComboSet = new Set()
  const djPowers: ArchiveDjPowerMap = new Map()
  const updatedAts: ArchiveUpdatedAtMap = new Map()
  const result = await fetchButtonRecords(button, opts)
  for (const r of result.records) {
    const diff = String(r.pattern || '').toUpperCase() as Difficulty
    if (!r.name || typeof r.score !== 'number') continue
    // 하판 · 맥저 기록이 노말 최고 기록에 섞이지 않게
    if (r.judge && r.judge !== 'NM') continue
    if (!['NM', 'HD', 'MX', 'SC'].includes(diff)) continue
    const score = Math.round(r.score * 100) / 100
    const keys = [archiveKey(button, diff, r.name)]
    if (typeof r.title === 'number') keys.push(archiveIdKey(button, diff, r.title))
    const mc = Boolean(r.maxCombo) || score >= 100
    for (const key of keys) {
      const prev = bests.get(key)
      if (prev == null || score > prev) {
        bests.set(key, score)
        if (r.updatedAt) updatedAts.set(key, r.updatedAt)
        else updatedAts.delete(key)
      }
      if (mc) maxCombos.add(key)
    }
    if (
      typeof r.title === 'number' &&
      typeof r.maxDjpower === 'number' &&
      r.maxDjpower > 0 &&
      typeof r.djpower === 'number'
    ) {
      const updatedAt = r.updatedAt ? Date.parse(r.updatedAt) : NaN
      djPowers.set(archiveIdKey(button, diff, r.title), {
        djpower: r.djpower,
        max: r.maxDjpower,
        score,
        sc: diff === 'SC',
        newTab: r.newTab === true,
        level: typeof r.level === 'number' ? r.level : undefined,
        floor: typeof r.floor === 'number' ? r.floor : undefined,
        updatedAt: Number.isFinite(updatedAt) ? updatedAt : undefined,
      })
    }
  }
  const account = result.userNo != null ? `no:${result.userNo}` : result.nickname
  if (account) recordArchiveHistory(account, [button], djPowers)
  return { nickname: result.nickname, bests, maxCombos, djPowers, updatedAts }
}

/** 버튼별 DJ CLASS. 티어 점수는 쓰지 않는다. */
export interface DjClassInfo {
  /** 예: `HIGH CLASS II` */
  djClass: string
  /** DJ POWER 합계 환산점수 */
  djPowerConversion: number
}

export type DjClassMap = Partial<Record<ButtonMode, DjClassInfo>>

/** 버튼 하나의 DJ CLASS. 그 버튼 DJ CLASS 정보가 없으면(404) null. */
export async function fetchDjClass(
  button: ButtonMode,
  opts: { token?: string; nickname?: string },
): Promise<DjClassInfo | null> {
  const btn = buttonNumber(button)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let url: string
  if (opts.token?.trim()) {
    url = archiveUrl(`/api/v2/open-token/archive/djClass/${btn}`)
    headers.Authorization = authHeader(opts.token)
  } else if (opts.nickname?.trim()) {
    url = archiveUrl(`/api/v2/archive/${encodeURIComponent(opts.nickname.trim())}/djClass/${btn}`)
  } else {
    throw new Error('API 토큰 또는 닉네임이 필요합니다.')
  }
  const res = await fetch(url, { headers })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`DJ CLASS 조회 실패 (${button}, HTTP ${res.status})`)
  const json = (await res.json()) as { success?: boolean; djClass?: unknown; djPowerConversion?: unknown }
  if (json.success === false || typeof json.djClass !== 'string') return null
  return {
    djClass: json.djClass,
    djPowerConversion: typeof json.djPowerConversion === 'number' ? json.djPowerConversion : 0,
  }
}

/** 받아 둔 DJ CLASS (계정별). 탭에 들어갈 때마다 다시 받지 않게 한다. */
let djClassCache: { account: string; map: DjClassMap; buttons: Set<ButtonMode> } | null = null

/**
 * 설정의 토큰(없으면 닉네임)으로 버튼들의 DJ CLASS를 읽는다. 토큰·닉네임이 없으면 null.
 * - `fresh`가 아니면 받아 둔 버튼은 다시 받지 않는다 (탭 열기 등).
 * - `fresh`면 새로 받는다 (송신 직후처럼 바뀌었을 수 있을 때).
 * 버튼 하나가 실패해도 나머지는 돌려준다 (V-ARCHIVE API는 언제든 바뀌거나 멈출 수 있다).
 */
export async function loadDjClasses(
  buttons: readonly ButtonMode[] = BUTTONS,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<DjClassMap | null> {
  const settings = loadSettings()
  const opts = { token: settings.apiToken || undefined, nickname: settings.nickname || undefined }
  if (!opts.token && !opts.nickname) return null
  const account = opts.token ? `token:${opts.token}` : `nick:${opts.nickname}`
  if (djClassCache?.account !== account) djClassCache = { account, map: {}, buttons: new Set() }
  const cache = djClassCache
  for (const button of buttons) {
    if (!fresh && cache.buttons.has(button)) continue
    try {
      const info = await fetchDjClass(button, opts)
      if (info) cache.map[button] = info
      else delete cache.map[button]
      cache.buttons.add(button)
    } catch {
      /* 그 버튼만 비운다 (다음에 다시 시도) */
    }
  }
  const out: DjClassMap = {}
  for (const button of buttons) {
    const info = cache.map[button]
    if (info) out[button] = info
  }
  return out
}

/** 송신 전후 DJ CLASS 변화 문구 (바뀐 버튼만). 없으면 빈 목록. */
export function describeDjClassChange(
  before: DjClassMap | null,
  after: DjClassMap | null,
  buttons: readonly ButtonMode[],
): string[] {
  if (!before || !after) return []
  const lines: string[] = []
  for (const button of buttons) {
    const a = before[button]
    const b = after[button]
    if (!b) continue
    const gain = a ? Math.round((b.djPowerConversion - a.djPowerConversion) * 100) / 100 : null
    const power = gain == null ? '' : gain > 0 ? ` · DJ POWER +${gain.toFixed(2)}` : ''
    if (!a) lines.push(`${button} DJ CLASS ${b.djClass}`)
    else if (a.djClass !== b.djClass) lines.push(`${button} DJ CLASS ${a.djClass} → ${b.djClass}${power}`)
    else if (gain != null && gain > 0) lines.push(`${button} DJ CLASS ${b.djClass}${power}`)
  }
  return lines
}

export async function fetchArchiveBest(
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  opts: { token?: string; nickname?: string; songId?: number },
): Promise<number | null> {
  const { records } = await fetchButtonRecords(button, {
    ...opts,
  })
  const want = title.trim()
  let best: number | null = null
  for (const r of records) {
    if (!r.name || typeof r.score !== 'number') continue
    // 곡 번호를 알면 번호로 (동명곡 구분), 모르면 이름으로
    if (typeof opts.songId === 'number') {
      if (r.title !== opts.songId) continue
    } else if (r.name.trim() !== want) continue
    if (String(r.pattern || '').toUpperCase() !== difficulty) continue
    const score = Math.round(r.score * 100) / 100
    if (best == null || score > best) best = score
  }
  return best
}

/** settings + nickname으로 단일 차트 PB 조회 (실패 시 null) */
export async function resolveArchiveBest(
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  nickname?: string | null,
  songId?: number,
): Promise<number | null> {
  try {
    const settings = loadSettings()
    return await fetchArchiveBest(title, button, difficulty, {
      token: settings.apiToken || undefined,
      nickname: settings.nickname || nickname || undefined,
      songId,
    })
  } catch {
    return null
  }
}

export function lookupBest(
  bests: ArchiveBestMap | null | undefined,
  button: ButtonMode,
  difficulty: Difficulty,
  title: string,
  songId?: number,
): number | null {
  if (!bests) return null
  const key =
    typeof songId === 'number'
      ? archiveIdKey(button, difficulty, songId)
      : archiveKey(button, difficulty, title)
  return bests.get(key) ?? null
}
