import { archiveUrl } from './bridgeUrl'
import { loadSettings } from './settings'
import type { ButtonMode, Difficulty } from '../types'

export interface ArchiveRecord {
  /** 곡 번호 (songs.json title). 오면 동명곡도 구분된다. */
  title?: number
  name: string
  pattern: string
  score: number
  maxCombo?: boolean | number
  button?: number
}

interface ArchiveResponse {
  success?: boolean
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
): Promise<{ nickname: string | null; records: ArchiveRecord[] }> {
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

/** V-Archive 기준 이 패턴의 현재 기록. `best`가 null이면 기록 없음. */
export interface ArchiveStanding {
  best: number | null
  maxCombo: boolean
}

export function lookupArchiveStanding(
  bests: ArchiveBestMap,
  maxCombos: ArchiveMaxComboSet,
  button: ButtonMode,
  difficulty: Difficulty,
  name: string,
  songId?: number,
): ArchiveStanding {
  // V-Archive 기록에는 곡 번호(title)가 늘 온다. 번호를 알면 번호로만 본다:
  // 이름으로 다시 찾으면 동명곡(Urban Night 170/267 등)의 다른 곡 점수를 빌려 오게 된다.
  const key =
    typeof songId === 'number'
      ? archiveIdKey(button, difficulty, songId)
      : archiveKey(button, difficulty, name)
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
}> {
  const bests: ArchiveBestMap = new Map()
  const maxCombos: ArchiveMaxComboSet = new Set()
  let nickname: string | null = null

  for (const button of BUTTONS) {
    const result = await fetchButtonBests(button, opts)
    if (result.nickname) nickname = result.nickname
    for (const [key, score] of result.bests) bests.set(key, score)
    for (const key of result.maxCombos) maxCombos.add(key)
  }

  return { nickname, bests, maxCombos }
}

/** 버튼 하나의 V-Archive 기록 (키는 모두 `버튼|…`로 시작). */
export async function fetchButtonBests(
  button: ButtonMode,
  opts: { token?: string; nickname?: string },
): Promise<{ nickname: string | null; bests: ArchiveBestMap; maxCombos: ArchiveMaxComboSet }> {
  const bests: ArchiveBestMap = new Map()
  const maxCombos: ArchiveMaxComboSet = new Set()
  const result = await fetchButtonRecords(button, opts)
  for (const r of result.records) {
    const diff = String(r.pattern || '').toUpperCase() as Difficulty
    if (!r.name || typeof r.score !== 'number') continue
    if (!['NM', 'HD', 'MX', 'SC'].includes(diff)) continue
    const score = Math.round(r.score * 100) / 100
    const keys = [archiveKey(button, diff, r.name)]
    if (typeof r.title === 'number') keys.push(archiveIdKey(button, diff, r.title))
    const mc = Boolean(r.maxCombo) || score >= 100
    for (const key of keys) {
      const prev = bests.get(key)
      if (prev == null || score > prev) bests.set(key, score)
      if (mc) maxCombos.add(key)
    }
  }
  return { nickname: result.nickname, bests, maxCombos }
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
