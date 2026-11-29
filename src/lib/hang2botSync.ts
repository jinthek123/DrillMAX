import bundledHangUrl from '../../app-data/hang2bot-data/hang2bot_constant.json?url'
import {
  dropHangSongs,
  focusHangCatalog,
  hangCatalog,
  installHangCatalog,
  readSyncId,
  releaseHangSongs,
} from './hangCatalog'
import { localDateKey } from './dates'
import { API_HANG2BOT_FILE, readApiData, writeApiData } from './apiData'
import { bridgeUrl, isTauri } from './bridgeUrl'
import type { ButtonMode } from '../types'

interface BundledHang {
  songs: Record<string, unknown>
  /** 번들 파일을 받을 때 가장 최근 변경 기록 시각 (증분 갱신의 시작점) */
  latestChangeAt: string
}

/**
 * 앱에 들어 있는 행이봇 데이터 한 파일 (hang2bot_constant.json). `songs`가 버튼별 목록이다.
 * 여러 버튼이 같은 파일을 쓰므로 한 번만 읽어 둔다.
 */
let bundledHang: Promise<BundledHang | null> | null = null

function loadBundled(): Promise<BundledHang | null> {
  bundledHang ??= fetch(bundledHangUrl)
    .then((response) => (response.ok ? response.json() : null))
    .then(
      (data: { songs?: unknown; latest_change_at?: unknown; change_events?: unknown } | null) => {
        if (!data || !data.songs || typeof data.songs !== 'object') return null
        // 번들에는 마지막 변경 시각만 들어 있다 (예전 형식이면 변경 기록에서 찾는다)
        const latestChangeAt =
          typeof data.latest_change_at === 'string'
            ? data.latest_change_at
            : newestChangeAt(Array.isArray(data.change_events) ? data.change_events : [], '')
        return { songs: data.songs as Record<string, unknown>, latestChangeAt }
      },
    )
    .catch(() => null)
  return bundledHang
}

function bundledSongs(button: ButtonMode): Promise<unknown[] | null> {
  return loadBundled().then((bundle) => {
    const rows = bundle?.songs[button]
    return Array.isArray(rows) ? rows : null
  })
}

/**
 * 앱에서 받은 행이봇 데이터: `data/api-data/hang2bot_constant.json`.
 * 번들 파일과 같은 `songs`(버튼별 원본 행) + 버튼별 동기화 번호 + 마지막으로 반영한 변경 시각.
 * 앱이 아니면(웹 미리보기) 예전처럼 브라우저 저장소(IndexedDB·localStorage)를 쓴다.
 */
interface SavedHang {
  songs: Partial<Record<ButtonMode, unknown[]>>
  sync_ids: Partial<Record<ButtonMode, string>>
  latest_change_at: string
}

/** 파일은 크니 한 번만 읽어 둔다. 저장하면 비운다. */
let savedHang: Promise<SavedHang | null> | null = null

function readSavedHang(): Promise<SavedHang | null> {
  savedHang ??= readSavedHangFile()
  return savedHang
}

async function readSavedHangFile(): Promise<SavedHang | null> {
  if (!isTauri()) return null
  const text = await readApiData(API_HANG2BOT_FILE)
  if (!text) return null
  try {
    const data = JSON.parse(text) as Partial<SavedHang>
    if (!data.songs || typeof data.songs !== 'object') return null
    return {
      songs: data.songs,
      sync_ids: data.sync_ids ?? {},
      latest_change_at: typeof data.latest_change_at === 'string' ? data.latest_change_at : '',
    }
  } catch {
    return null
  }
}

/** 저장본에서 버튼 하나. 앱은 api-data 파일 → (예전에 받은 것) IndexedDB 순. */
async function readStoredButton(
  button: ButtonMode,
): Promise<{ syncId: string; songs: unknown[] } | null> {
  const saved = await readSavedHang()
  const rows = saved?.songs[button]
  if (saved && Array.isArray(rows) && rows.length > 0) {
    return { syncId: saved.sync_ids[button] || `change:${saved.latest_change_at}`, songs: rows }
  }
  try {
    const db = await openDb()
    try {
      return parseStored(await idbGet(db, button))
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}

const DAY_KEY = 'drillmax-hang2bot-sync'
/** 마지막으로 반영한 행이봇 변경 기록 시각 (changed_at). 다음 갱신은 이 뒤의 변경만 받는다. */
const LAST_CHANGE_KEY = 'drillmax-hang2bot-last-change'
const DB_NAME = 'drillmax-hang2bot'
const STORE = 'catalogs'
const BUTTONS = [4, 5, 6, 8] as const
/** 변경 기록 한 번에 받는 건수와 최대 페이지 (보통 1페이지면 끝난다) */
const EVENT_LIMIT = 100
const MAX_EVENT_PAGES = 30
/** 새 곡 확인: 곡 번호 내림차순으로 이만큼씩, 아는 곡이 나올 때까지 */
const NEW_SONG_LIMIT = 20
const MAX_NEW_SONG_PAGES = 5

export type HangSyncStatus = 'limited' | 'unchanged' | 'updated' | 'partial' | 'failed'

interface SyncRecord {
  day: string
  status: HangSyncStatus
}

export function readHangSync(): SyncRecord | null {
  try {
    const raw = localStorage.getItem(DAY_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SyncRecord
    if (!parsed || parsed.day !== localDateKey() || !parsed.status) return null
    return parsed
  } catch {
    return null
  }
}

export function hangSyncUsedToday() {
  return readHangSync() != null
}

function writeHangSync(status: HangSyncStatus) {
  const record: SyncRecord = { day: localDateKey(), status }
  localStorage.setItem(DAY_KEY, JSON.stringify(record))
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function idbGet(db: IDBDatabase, key: string) {
  return idbRequest(db.transaction(STORE, 'readonly').objectStore(STORE).get(key))
}

function idbPut(db: IDBDatabase, key: string, value: unknown) {
  return idbRequest(db.transaction(STORE, 'readwrite').objectStore(STORE).put(value, key))
}

interface SongPage {
  total: number
  songs: unknown[]
}

function asPage(value: unknown): SongPage | null {
  if (!value || typeof value !== 'object') return null
  const page = value as { total?: unknown; songs?: unknown }
  if (typeof page.total !== 'number' || !Array.isArray(page.songs)) return null
  return { total: page.total, songs: page.songs }
}

async function hangGetOnce(path: string): Promise<unknown> {
  // 앱의 로컬 서버(/hang)가 행이봇 API로 넘겨 준다 (V-ARCHIVE /proxy와 같은 방식)
  const response = await fetch(bridgeUrl(`/hang${path}`), {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

async function hangGet(path: string): Promise<unknown> {
  let last: unknown
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await hangGetOnce(path)
    } catch (error) {
      last = error
      await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
    }
  }
  throw last
}

function buttonMode(button: number): ButtonMode {
  return `${button}B` as ButtonMode
}

/** 저장본 형식: `{ syncId, songs }`. songs는 행이봇 원본 행(곡 번호 title_index 포함). */
function parseStored(value: unknown): { syncId: string; songs: unknown[] } | null {
  if (Array.isArray(value)) {
    const syncId = value.reduce<string>((found, song) => found || readSyncId(song), '')
    return syncId ? { syncId, songs: value } : null
  }
  if (!value || typeof value !== 'object') return null
  const record = value as { syncId?: unknown; songs?: unknown }
  if (typeof record.syncId !== 'string' || !record.syncId || !Array.isArray(record.songs)) {
    return null
  }
  return { syncId: record.syncId, songs: record.songs }
}

/** 행이봇 변경 기록 한 건 (https://hang2bot.vercel.app/changes) */
interface HangChangeEvent {
  button: string
  title_index: number
  pattern: string
  field: string
  new_value: unknown
  changes?: { tag: string; new_value: number }[]
  changed_at: string
}

function asChangeEvent(value: unknown): HangChangeEvent | null {
  if (!value || typeof value !== 'object') return null
  const e = value as Partial<HangChangeEvent>
  if (typeof e.button !== 'string' || typeof e.title_index !== 'number') return null
  if (typeof e.pattern !== 'string' || typeof e.field !== 'string') return null
  if (typeof e.changed_at !== 'string' || !e.changed_at) return null
  return e as HangChangeEvent
}

function newestChangeAt(events: unknown[], fallback: string): string {
  let newest = fallback
  for (const raw of events) {
    const event = asChangeEvent(raw)
    if (event && event.changed_at > newest) newest = event.changed_at
  }
  return newest
}

async function readLastChangeAt(): Promise<string> {
  const saved = await readSavedHang()
  if (saved?.latest_change_at) return saved.latest_change_at
  try {
    return localStorage.getItem(LAST_CHANGE_KEY) ?? ''
  } catch {
    return ''
  }
}

/** `since` 이후 변경만 받는다. 기록은 최신순이라 `since` 이하가 나오면 멈춘다. 반환은 오래된 순. */
async function fetchChangesSince(since: string): Promise<HangChangeEvent[]> {
  const fresh: HangChangeEvent[] = []
  for (let page = 1; page <= MAX_EVENT_PAGES; page += 1) {
    const data = (await hangGet(`/change-events?page=${page}&limit=${EVENT_LIMIT}`)) as {
      events?: unknown
    } | null
    const events = Array.isArray(data?.events) ? data.events : null
    if (!events) throw new Error('events')
    let reachedOld = false
    for (const raw of events) {
      const event = asChangeEvent(raw)
      if (!event) continue
      if (since && event.changed_at <= since) {
        reachedOld = true
        break
      }
      fresh.push(event)
    }
    if (reachedOld || events.length < EVENT_LIMIT) return fresh.reverse()
  }
  throw new Error('too many changes')
}

type RawRow = Record<string, unknown>

function rowKey(titleIndex: unknown, pattern: unknown): string {
  return `${String(titleIndex)}|${String(pattern)}`
}

/** 변경 한 건을 곡 행에 적용한다. 바뀌었으면 true. */
function applyChange(row: RawRow, event: HangChangeEvent): boolean {
  if (event.field === 'description') {
    const next = typeof event.new_value === 'string' ? event.new_value : ''
    if (row.description === next) return false
    row.description = next
    return true
  }
  const tags: Record<string, number> = { ...((row.tags as Record<string, number>) ?? {}) }
  let changed = false
  const setTag = (name: string, value: unknown) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return
    if ((tags[name] ?? 0) === value) return
    tags[name] = value
    changed = true
  }
  if (event.field === 'tags') {
    if (Array.isArray(event.changes)) {
      for (const change of event.changes) setTag(change.tag, change.new_value)
    } else if (event.new_value && typeof event.new_value === 'object') {
      for (const [name, value] of Object.entries(event.new_value)) setTag(name, value)
    }
  } else if (event.field.startsWith('tag.')) {
    setTag(event.field.slice(4), event.new_value)
  }
  if (changed) row.tags = tags
  return changed
}

function hasTitleIndex(row: unknown): boolean {
  return !!row && typeof row === 'object' && typeof (row as RawRow).title_index === 'number'
}

/**
 * 갱신의 바탕이 될 원본 행. 곡 번호(title_index)가 있는 저장본이면 그것을,
 * 아니면(저장본 없음·예전 저장 형식) 앱에 들어 있는 번들을 쓴다.
 */
async function baseRows(
  button: ButtonMode,
): Promise<{ rows: RawRow[]; fromBundle: boolean } | null> {
  const parsed = await readStoredButton(button)
  if (parsed && parsed.songs.length > 0 && parsed.songs.every(hasTitleIndex)) {
    return { rows: parsed.songs.map((row) => ({ ...(row as RawRow) })), fromBundle: false }
  }
  const bundled = await bundledSongs(button)
  return bundled ? { rows: bundled.map((row) => ({ ...(row as RawRow) })), fromBundle: true } : null
}

/** 곡 번호 내림차순으로 앞쪽만 받아, 모르는 패턴(새 곡)을 돌려준다. */
async function fetchNewSongs(button: number, known: Set<string>): Promise<RawRow[]> {
  const fresh: RawRow[] = []
  for (let page = 1; page <= MAX_NEW_SONG_PAGES; page += 1) {
    const data = asPage(
      await hangGet(`/songs/${button}?page=${page}&limit=${NEW_SONG_LIMIT}&sort=id_desc`),
    )
    if (!data) throw new Error('songs')
    let sawKnown = false
    for (const raw of data.songs) {
      if (!raw || typeof raw !== 'object') continue
      const row = raw as RawRow
      if (known.has(rowKey(row.title_index, row.pattern))) sawKnown = true
      else fresh.push(row)
    }
    if (sawKnown || data.songs.length < NEW_SONG_LIMIT) break
  }
  return fresh
}

/** 갱신 결과를 저장한다. 앱은 4개 버튼을 한 파일(api-data)로, 웹은 버튼별 IndexedDB. */
async function saveAll(
  all: Map<ButtonMode, { rows: RawRow[]; syncId: string }>,
  latestChangeAt: string,
) {
  if (isTauri()) {
    const prev = await readSavedHang()
    const file: SavedHang = {
      songs: { ...(prev?.songs ?? {}) },
      sync_ids: { ...(prev?.sync_ids ?? {}) },
      latest_change_at: latestChangeAt || prev?.latest_change_at || '',
    }
    for (const [button, { rows, syncId }] of all) {
      file.songs[button] = rows
      file.sync_ids[button] = syncId
    }
    await writeApiData(API_HANG2BOT_FILE, JSON.stringify(file))
    savedHang = Promise.resolve(file)
  } else {
    const db = await openDb()
    try {
      for (const [button, { rows, syncId }] of all) {
        await idbPut(db, button, { syncId, songs: rows })
      }
    } finally {
      db.close()
    }
    if (latestChangeAt) localStorage.setItem(LAST_CHANGE_KEY, latestChangeAt)
  }
  for (const [button, { rows, syncId }] of all) installIfShown(button, rows, syncId)
}

function installIfShown(button: ButtonMode, rows: RawRow[], syncId: string) {
  // 지금 곡 목록이 올라와 있는 버튼이면 바로 바꿔 끼운다.
  if (hangCatalog(button).songs.length > 0) {
    installHangCatalog(button, rows, syncId)
    if (retainButton !== button) dropHangSongs(button)
  }
}

let refreshing = false

/**
 * 최신 행이봇 상수 불러오기 (증분).
 * 마지막으로 반영한 변경 시각 이후의 변경 기록(태그 상수·설명)만 받아 해당 곡에 적용하고,
 * 버튼마다 곡 번호 내림차순 앞쪽만 받아 새 곡을 더한다. 전체 상수표는 다시 받지 않는다.
 * 층(서열) 변경은 변경 기록에 없으므로 앱 업데이트로 들어오는 번들 데이터를 따른다.
 */
export async function refreshHangCatalogs(
  opts: { force?: boolean } = {},
): Promise<HangSyncStatus> {
  // force: 처음 설정 때 반드시 받는 경우 (하루 제한 없이). 이미 받는 중이면 겹치지 않게 막는다.
  if (refreshing || (!opts.force && hangSyncUsedToday())) return 'limited'
  refreshing = true
  writeHangSync('failed')
  try {
    // 앱에 든 사본은 받아 둔 데이터(api-data)가 없을 때만 읽는다 (평소엔 메모리에 올리지 않음)
    let since = await readLastChangeAt()
    const bases = new Map<ButtonMode, { rows: RawRow[]; fromBundle: boolean }>()
    for (const button of BUTTONS) {
      const mode = buttonMode(button)
      const base = await baseRows(mode)
      if (!base) throw new Error('base')
      bases.set(mode, base)
      // 사본에서 시작하는 버튼이 있으면 사본 시점 이후 변경을 모두 받아야 한다.
      if (base.fromBundle) {
        const bundle = await loadBundled()
        if (bundle && (!since || bundle.latestChangeAt < since)) since = bundle.latestChangeAt
      }
    }
    const events = await fetchChangesSince(since)
    const newest = newestChangeAt(events, since)
    let updated = 0
    let failed = 0
    const toSave = new Map<ButtonMode, { rows: RawRow[]; syncId: string }>()
    for (const button of BUTTONS) {
      const mode = buttonMode(button)
      const base = bases.get(mode)!
      const rows = base.rows
      const index = new Map(rows.map((row) => [rowKey(row.title_index, row.pattern), row]))
      let changed = false
      try {
        for (const row of await fetchNewSongs(button, new Set(index.keys()))) {
          rows.push(row)
          index.set(rowKey(row.title_index, row.pattern), row)
          changed = true
        }
      } catch {
        failed += 1
      }
      for (const event of events) {
        if (event.button !== mode) continue
        const row = index.get(rowKey(event.title_index, event.pattern))
        if (row && applyChange(row, event)) changed = true
      }
      if (changed) updated += 1
      // 바뀐 게 없어도 번들에서 시작했으면 곡 번호가 있는 형식으로 저장해 둔다.
      if (changed || base.fromBundle) toSave.set(mode, { rows, syncId: `change:${newest}` })
    }
    // 바뀐 게 없어도 마지막 반영 시각은 남긴다 (다음엔 그 뒤만 받는다)
    await saveAll(toSave, newest)
    const status: HangSyncStatus =
      updated > 0 && failed > 0
        ? 'partial'
        : updated > 0
          ? 'updated'
          : failed > 0
            ? 'failed'
            : 'unchanged'
    writeHangSync(status)
    return status
  } catch {
    writeHangSync('failed')
    return 'failed'
  } finally {
    refreshing = false
    // 받아서 저장했으면 사본은 더 쓸 일이 없다 → 메모리에서 놓는다
    bundledHang = null
  }
}

const loading = new Map<ButtonMode, Promise<void>>()
let retainButton: ButtonMode | null = null
let catalogEpoch = 0

/** 추천 탭을 떠나면 곡 목록을 놓는다. 진행 중이던 적재가 끝나도 다시 들고 있지 않는다. */
export function releaseHangCatalogs() {
  catalogEpoch += 1
  retainButton = null
  // 진행 중이던 적재는 이제 목록을 넣지 않고 끝난다. 다시 들어오면 그 작업을 기다리지 말고 새로 읽게 비운다.
  // (안 비우면 첫 진입에 빈 목록으로 "상수가 배정되지 않았습니다"가 뜬다)
  loading.clear()
  releaseHangSongs()
}

async function loadHangButton(button: ButtonMode): Promise<void> {
  const epoch = catalogEpoch
  const stillCurrent = () => epoch === catalogEpoch
  try {
    try {
      const parsed = await readStoredButton(button)
      if (!stillCurrent()) return
      if (parsed && installHangCatalog(button, parsed.songs, parsed.syncId)) return
    } catch {
      // 저장본이 없으면 앱에 들어 있는 목록을 쓴다.
    }
    if (!stillCurrent()) return
    try {
      const songs = await bundledSongs(button)
      if (!stillCurrent() || !songs) return
      installHangCatalog(button, songs)
    } catch {
      // 목록을 못 읽으면 상수 없음으로 둔다.
    }
  } finally {
    if (stillCurrent() && retainButton) focusHangCatalog(retainButton)
  }
}

export function ensureHangCatalog(button: ButtonMode): Promise<void> {
  retainButton = button
  if (hangCatalog(button).songs.length > 0) {
    focusHangCatalog(button)
    return Promise.resolve()
  }
  const pending = loading.get(button)
  if (pending) return pending
  const job: Promise<void> = loadHangButton(button).finally(() => {
    // 비운 뒤 새로 시작한 작업의 자리는 지우지 않는다.
    if (loading.get(button) === job) loading.delete(button)
  })
  loading.set(button, job)
  return job
}
