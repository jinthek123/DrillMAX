import { invoke } from '@tauri-apps/api/core'
import { archiveUrl, isTauri } from './bridgeUrl'
import { API_SONGS_FILE, apiDataPath, readApiData, writeApiData } from './apiData'
import bundledSongsUrl from '../../app-data/songs/songs.json?url'
import upcomingFile from '../../app-data/songs/upcoming.json'
import type { ButtonMode, Difficulty } from '../types'
const CACHE_KEY = 'drillmax-song-catalog-v1'
const BUTTONS: ButtonMode[] = ['4B', '5B', '6B', '8B']
const DIFFS: Difficulty[] = ['NM', 'HD', 'MX', 'SC']

export interface SongPatternMeta {
  level?: number
  floor?: number | null
  floorName?: string | null
}

export interface SongEntry {
  /** songs.json 의 title (곡 ID) */
  title?: number
  name: string
  composer: string
  dlcCode: string
  /** 신곡 탭 곡인지 (DJ CLASS TOP100은 구곡 70 + 신곡 30) */
  newTab?: boolean
  patterns: Partial<
    Record<ButtonMode, Partial<Record<Difficulty, SongPatternMeta>>>
  >
}

interface CachePayload {
  fetchedAt: number
  songs: SongEntry[]
}

export function normalizeSongKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

export interface SongIndex {
  byName: Map<string, SongEntry>
  /** songs.json 곡 번호(title) → 곡. 앱 안에서 곡을 가리키는 기준 */
  byId: Map<number, SongEntry>
  entries: Array<{ song: SongEntry; name: string; composer: string }>
}

let memoryPayload: CachePayload | null = null
let cacheNeedsRewrite = false

function slimMeta(value: unknown): SongPatternMeta | undefined {
  if (!value || typeof value !== 'object') return undefined
  const row = value as Record<string, unknown>
  const meta: SongPatternMeta = {}
  if (typeof row.level === 'number' && Number.isFinite(row.level)) meta.level = row.level
  if (typeof row.floor === 'number' && Number.isFinite(row.floor)) meta.floor = row.floor
  else if (row.floor === null) meta.floor = null
  if (typeof row.floorName === 'string') meta.floorName = row.floorName
  else if (row.floorName === null) meta.floorName = null
  if (meta.level == null && meta.floor == null && meta.floorName == null) return undefined
  return meta
}

/** 자동완성과 배지에 쓰는 칸만 남긴다. rating·standard·tags 는 메모리에 두지 않는다. */
function slimPatterns(value: unknown): SongEntry['patterns'] {
  const patterns: SongEntry['patterns'] = {}
  if (!value || typeof value !== 'object') return patterns
  const raw = value as Record<string, unknown>
  for (const button of BUTTONS) {
    const bag = raw[button]
    if (!bag || typeof bag !== 'object') continue
    const next: Partial<Record<Difficulty, SongPatternMeta>> = {}
    for (const diff of DIFFS) {
      const meta = slimMeta((bag as Record<string, unknown>)[diff])
      if (meta) next[diff] = meta
    }
    if (Object.keys(next).length > 0) patterns[button] = next
  }
  return patterns
}

function songsAreFat(songs: SongEntry[]): boolean {
  for (const song of songs) {
    for (const bag of Object.values(song.patterns)) {
      if (!bag) continue
      for (const meta of Object.values(bag)) {
        if (!meta || typeof meta !== 'object') continue
        if ('rating' in meta || 'standard' in meta || 'tags' in meta) return true
      }
    }
  }
  return false
}

function readCache(): CachePayload | null {
  if (memoryPayload) return memoryPayload
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CachePayload
    if (!parsed || !Array.isArray(parsed.songs)) return null
    memoryPayload = parsed
    return parsed
  } catch {
    return null
  }
}

function rememberCache(payload: CachePayload) {
  memoryPayload = payload
  localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
}

export function loadCachedSongs(): SongEntry[] {
  const parsed = readCache()
  if (!parsed) return []
  if (!songsAreFat(parsed.songs)) return parsed.songs
  const songs = parsed.songs.map((song) => ({
    ...song,
    patterns: slimPatterns(song.patterns),
  }))
  memoryPayload = { fetchedAt: parsed.fetchedAt, songs }
  cacheNeedsRewrite = true
  return songs
}

/** 화면을 그린 뒤에 호출한다. 렌더 중에 localStorage 를 다시 쓰지 않는다. */
export function rewriteSlimSongCache() {
  if (!cacheNeedsRewrite || !memoryPayload) return
  cacheNeedsRewrite = false
  rememberCache(memoryPayload)
}

/**
 * 지금 앱이 쓰는 곡 목록. 컴포넌트 밖(자켓 찾기 등)에서도 같은 목록을 보게 useSongCatalog가 채운다.
 */
let activeIndex: SongIndex = { byName: new Map(), byId: new Map(), entries: [] }

export function setActiveSongIndex(index: SongIndex) {
  activeIndex = index
}

export function activeSongIndex(): SongIndex {
  return activeIndex
}

/**
 * V-ARCHIVE에 아직 없는 신곡 (`app-data/songs/upcoming.json`, 임시 곡 번호 9001~).
 * V-ARCHIVE 곡 목록에 같은 제목이 생기면 그 곡을 쓰고 이 곡은 뺀다 (기록은 attachSongIds가 진짜 번호로 옮긴다).
 */
const UPCOMING_SONGS: SongEntry[] = slimSongs(upcomingFile.songs as RawSong[])

/** 곡 목록에 아직 없는 신곡을 덧붙인다. 빈 목록(아직 못 읽음)에는 붙이지 않는다. */
function withUpcomingSongs(songs: SongEntry[]): SongEntry[] {
  if (songs.length === 0) return songs
  const known = new Set(songs.map((song) => normalizeSongKey(song.name)))
  const missing = UPCOMING_SONGS.filter((song) => !known.has(normalizeSongKey(song.name)))
  return missing.length > 0 ? [...songs, ...missing] : songs
}

/** 임시 번호 신곡의 자켓 번호: 진짜 번호를 받은 뒤에도 자켓 파일을 바꿀 때까지 임시 자켓을 쓴다 */
export function upcomingJacketId(name: string): number | undefined {
  const key = normalizeSongKey(name)
  return UPCOMING_SONGS.find((song) => normalizeSongKey(song.name) === key)?.title
}

export function buildSongIndex(catalog: SongEntry[]): SongIndex {
  const songs = withUpcomingSongs(catalog)
  const byName = new Map<string, SongEntry>()
  const byId = new Map<number, SongEntry>()
  const entries = songs.map((song) => {
    const name = normalizeSongKey(song.name)
    const composer = normalizeSongKey(song.composer)
    if (!byName.has(name)) byName.set(name, song)
    if (typeof song.title === 'number') byId.set(song.title, song)
    return { song, name, composer }
  })
  return { byName, byId, entries }
}

type RawSong = {
  title?: number
  name?: string
  composer?: string
  dlcCode?: string
  newTab?: boolean
  patterns?: SongEntry['patterns']
}

function slimSongs(data: RawSong[]): SongEntry[] {
  return data
    .filter((s) => typeof s.name === 'string' && s.name.trim())
    .map((s) => ({
      title: typeof s.title === 'number' ? s.title : undefined,
      name: s.name!.trim(),
      composer: (s.composer ?? '').trim(),
      dlcCode: (s.dlcCode ?? '').trim(),
      newTab: s.newTab === true ? true : undefined,
      patterns: slimPatterns(s.patterns),
    }))
}

/** 앱에 같이 들어 있는 songs.json. 아직 최신 서열표를 받은 적이 없으면 이것을 쓴다. */
export async function loadBundledSongs(): Promise<SongEntry[]> {
  const res = await fetch(bundledSongsUrl)
  if (!res.ok) throw new Error(`내장 곡 목록 로드 실패 (${res.status})`)
  return slimSongs((await res.json()) as RawSong[])
}

/** 인식(OCR)도 이 파일의 곡 이름을 쓰게 한다. */
async function pointOcrAt(path: string) {
  await invoke('use_song_catalog_file', { path })
}

/**
 * 받아 둔 최신 서열표 (`data/api-data/songs.json`). 앱이 아니면 브라우저 저장본.
 * 앱에서는 인식(OCR)도 같은 파일을 보게 한다. 받은 적이 없으면 null (→ 앱에 든 songs.json).
 */
export async function loadSavedSongs(): Promise<SongEntry[] | null> {
  if (!isTauri()) {
    const cached = loadCachedSongs()
    return cached.length > 0 ? cached : null
  }
  const raw = await readApiData(API_SONGS_FILE)
  if (!raw) return null
  try {
    const songs = slimSongs(JSON.parse(raw) as RawSong[])
    if (songs.length < 500) return null
    const path = await apiDataPath(API_SONGS_FILE)
    if (path) await pointOcrAt(path).catch(() => {})
    return songs
  } catch {
    return null
  }
}

/**
 * V-Archive songs.json을 받아 앱의 곡 목록을 통째로 갈아끼운다.
 * 앱에서는 `data/api-data/songs.json`에 그대로 저장하고 인식(OCR) 곡 목록도 바꾼다.
 */
export async function fetchSongCatalog(): Promise<SongEntry[]> {
  const res = await fetch(archiveUrl('/db/v2/songs.json'))
  if (!res.ok) throw new Error(`곡 목록 로드 실패 (${res.status})`)
  const raw = await res.text()
  const songs = slimSongs(JSON.parse(raw) as RawSong[])
  if (songs.length < 500) throw new Error(`곡 목록이 너무 짧습니다 (${songs.length}곡)`)
  if (isTauri()) {
    const path = await writeApiData(API_SONGS_FILE, raw)
    if (path) await pointOcrAt(path)
  } else {
    rememberCache({ fetchedAt: Date.now(), songs })
  }
  return songs
}

export function availableButtons(song: SongEntry): ButtonMode[] {
  const order: ButtonMode[] = ['4B', '5B', '6B', '8B']
  return order.filter((b) => song.patterns[b] && Object.keys(song.patterns[b]!).length > 0)
}

export function availableDifficulties(
  song: SongEntry,
  button: ButtonMode,
): Difficulty[] {
  const order: Difficulty[] = ['NM', 'HD', 'MX', 'SC']
  const bag = song.patterns[button]
  if (!bag) return []
  return order.filter((d) => bag[d] != null)
}

/**
 * 제목 → 곡. songs.json 곡 번호로 하나로 정해질 때만 돌려준다 ([[resolveSongId]]).
 * 동명곡을 제목만으로 물으면(`Alone`) 어느 곡인지 모르므로 undefined (예전처럼 첫 곡을 빌려 오지 않는다).
 */
export function findSongExact(
  index: SongIndex,
  title: string,
): SongEntry | undefined {
  return findSongById(index, resolveSongId(index, title))
}

/**
 * 동명곡은 인식 결과가 `제목 (작곡가)`로 온다 (예: `Alone (Nauts)`).
 * 곡 목록에는 제목과 작곡가가 따로 있으므로 둘 다 맞는 곡을 찾는다.
 */
function findSongByComposerSuffix(
  index: SongIndex,
  title: string,
): SongEntry | undefined {
  const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(title)
  if (!m) return undefined
  const base = m[1]
  const composer = normalizeSongKey(m[2])
  const sameName = index.entries.filter(
    (e) => e.song.name === base || e.name === normalizeSongKey(base),
  )
  return (
    sameName.find((e) => e.composer === composer)?.song ??
    sameName.find(
      (e) =>
        e.composer !== '' &&
        (e.composer.includes(composer) || composer.includes(e.composer)),
    )?.song
  )
}

/** 곡 번호로 곡을 찾는다. */
export function findSongById(index: SongIndex, id: number | null | undefined): SongEntry | undefined {
  return typeof id === 'number' ? index.byId.get(id) : undefined
}

/**
 * 제목(인식 결과 · 차트 제목)을 songs.json 곡 번호로 바꾼다. 하나로 정할 수 없으면 undefined.
 * - 원문과 똑같은 제목이 한 곡뿐이면 그 곡 (Burn It Down / Burn it Down처럼 대소문자만 다른 곡도 구분)
 * - 동명곡(Alone 등)은 `제목 (작곡가)`일 때만 정한다. 제목만으로는 어느 곡인지 모르므로 고르지 않는다.
 */
const resolvedIds = new WeakMap<SongIndex, Map<string, number | undefined>>()

export function resolveSongId(index: SongIndex, title: string): number | undefined {
  let memo = resolvedIds.get(index)
  if (!memo) {
    memo = new Map()
    resolvedIds.set(index, memo)
  }
  if (memo.has(title)) return memo.get(title)
  const id = resolveSongIdUncached(index, title)
  memo.set(title, id)
  return id
}

function resolveSongIdUncached(index: SongIndex, title: string): number | undefined {
  const trimmed = title.trim()
  if (!trimmed) return undefined
  const exact = index.entries.filter((e) => e.song.name === trimmed)
  if (exact.length === 1) return exact[0].song.title
  if (exact.length === 0) {
    const key = normalizeSongKey(trimmed)
    const loose = index.entries.filter((e) => e.name === key)
    if (loose.length === 1) return loose[0].song.title
  }
  return findSongByComposerSuffix(index, trimmed)?.title
}

/** 같은 제목(원문 그대로)이 다른 곡에도 있는지 */
function hasSameNameSong(index: SongIndex, song: SongEntry): boolean {
  return index.entries.some((e) => e.song !== song && e.song.name === song.name)
}

/** 저장할 제목. 동명곡은 어느 곡인지 남도록 인식 결과와 같은 `제목 (작곡가)`. 화면에는 [[displaySongTitle]] */
export function canonicalSongTitle(index: SongIndex, song: SongEntry): string {
  return hasSameNameSong(index, song) && song.composer ? `${song.name} (${song.composer})` : song.name
}

/**
 * 화면에 보일 제목. 동명곡 `Urban Night (Electronic Boutique)`는 저장 표기에만 작곡가를 두고 제목만 보인다.
 * 원래 제목에 괄호가 있는 곡(`Cross Destiny (feat. Moreen)`)은 그대로.
 */
export function displaySongTitle(
  chart: { title: string; titleId?: number },
  index: SongIndex = activeSongIndex(),
): string {
  const song = chartSong(index, chart)
  return song && song.name !== chart.title && hasSameNameSong(index, song) ? song.name : chart.title
}

type ChartFacts = {
  title: string
  button: ButtonMode
  difficulty: Difficulty
  titleId?: number
  level?: number
  floorName?: string
}

/** 차트의 곡: 곡 번호가 있으면 번호로, 없으면 제목으로 (동명곡은 정할 수 있을 때만) */
export function chartSong(
  index: SongIndex,
  chart: { title: string; titleId?: number },
): SongEntry | undefined {
  return findSongById(index, chart.titleId ?? resolveSongId(index, chart.title))
}

export function chartPattern(
  index: SongIndex,
  chart: { title: string; titleId?: number; button: ButtonMode; difficulty: Difficulty },
): SongPatternMeta | undefined {
  return chartSong(index, chart)?.patterns[chart.button]?.[chart.difficulty]
}

/** 레벨은 songs.json(최신 서열표)이 기준. 곡 목록에 없을 때만 기록에 남은 값을 쓴다. */
export function chartLevel(index: SongIndex, chart: ChartFacts): number | undefined {
  return chartPattern(index, chart)?.level ?? chart.level
}

/** 층 이름도 songs.json이 기준. 곡 목록에 없을 때만 기록에 남은 값을 쓴다. */
export function chartFloorName(index: SongIndex, chart: ChartFacts): string | undefined {
  const pattern = chartPattern(index, chart)
  if (pattern) return pattern.floorName || undefined
  return chart.floorName || undefined
}

/** 부분 일치 + 시작 일치 우선 정렬. 이름 정규화는 인덱스를 만들 때 한 번만 한다. */
export function searchSongs(
  index: SongIndex,
  query: string,
  limit = 12,
): SongEntry[] {
  const q = normalizeSongKey(query)
  if (!q) return []

  const scored: { song: SongEntry; score: number }[] = []
  for (const entry of index.entries) {
    let score = -1
    if (entry.name === q) score = 100
    else if (entry.name.startsWith(q)) score = 80
    else if (entry.name.includes(q)) score = 60
    else if (entry.composer.startsWith(q)) score = 40
    else if (entry.composer.includes(q)) score = 20
    if (score >= 0) scored.push({ song: entry.song, score })
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.song.name.localeCompare(b.song.name, 'ko')
  })

  return scored.slice(0, limit).map((s) => s.song)
}

/** 최신 서열표 상수 불러오기: 1시간에 한 번. 받은 목록으로 갈아끼운다. */
const SONG_SYNC_KEY = 'drillmax-song-sync'
export const SONG_SYNC_INTERVAL_MS = 1000 * 60 * 60
export type SongSyncStatus = 'limited' | 'unchanged' | 'updated' | 'failed'

export function readSongSync(): { at: number; status: SongSyncStatus } | null {
  try {
    const raw = localStorage.getItem(SONG_SYNC_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { at?: unknown; status?: unknown }
    if (typeof parsed?.at !== 'number' || typeof parsed.status !== 'string') return null
    return { at: parsed.at, status: parsed.status as SongSyncStatus }
  } catch {
    return null
  }
}

/** 다음 불러오기까지 남은 시간(ms). 0이면 지금 가능. */
export function songSyncWaitMs(now = Date.now()): number {
  const last = readSongSync()
  if (!last) return 0
  return Math.max(0, last.at + SONG_SYNC_INTERVAL_MS - now)
}

function writeSongSync(status: SongSyncStatus) {
  try {
    localStorage.setItem(SONG_SYNC_KEY, JSON.stringify({ at: Date.now(), status }))
  } catch {
    // 저장 못 해도 불러오기 결과는 쓴다
  }
}

/** V-Archive songs.json을 다시 받아 캐시를 바꾼다. 바뀐 게 있으면 `songs`를 돌려준다. */
export async function refreshSongCatalog(
  current: SongEntry[],
  opts: { force?: boolean } = {},
): Promise<{ status: SongSyncStatus; songs?: SongEntry[] }> {
  // force: 처음 설정 때 반드시 받는 경우 (1시간 제한 없이)
  if (!opts.force && songSyncWaitMs() > 0) return { status: 'limited' }
  try {
    const next = await fetchSongCatalog()
    const status: SongSyncStatus =
      JSON.stringify(next) === JSON.stringify(current) ? 'unchanged' : 'updated'
    writeSongSync(status)
    return status === 'updated' ? { status, songs: next } : { status }
  } catch {
    writeSongSync('failed')
    return { status: 'failed' }
  }
}
