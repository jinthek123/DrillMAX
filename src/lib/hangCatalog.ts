import type { ButtonMode } from '../types'

export interface HangSong {
  title: string
  /** songs.json 곡 번호 (행이봇 title_index). 동명곡은 이것으로 구분한다 */
  titleId?: number
  pattern: string
  /** 게임 표기 레벨. SC 배지 색 구간용 */
  level?: number
  floor: number
  floorName: string
  tags?: Record<string, number>
  /** title_index와 같은 이름의 자켓 파일 */
  title_jacket?: string
}

interface HangFile {
  button: number
  syncId: string
  songs: HangSong[]
}

const BUTTONS: ButtonMode[] = ['4B', '5B', '6B', '8B']

function emptyFile(button: ButtonMode): HangFile {
  return { button: Number(button.replace('B', '')), syncId: '', songs: [] }
}

const catalogs: Record<ButtonMode, HangFile> = {
  '4B': emptyFile('4B'),
  '5B': emptyFile('5B'),
  '6B': emptyFile('6B'),
  '8B': emptyFile('8B'),
}

const listeners = new Set<() => void>()

export function subscribeHangCatalog(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notifyHangCatalog() {
  for (const listener of listeners) listener()
}

export function hangCatalog(button: ButtonMode): HangFile {
  return catalogs[button]
}

/** 곡 배열만 비운다. 동기화 번호는 남긴다. */
export function dropHangSongs(button: ButtonMode) {
  if (catalogs[button].songs.length === 0) return
  catalogs[button] = { ...catalogs[button], songs: [] }
}

/** 추천 화면을 닫으면 태그까지 든 곡 목록을 놓는다. */
export function releaseHangSongs() {
  for (const key of BUTTONS) dropHangSongs(key)
}

/** 지금 보는 버튼만 곡 목록을 들고 있는다. 동기화 번호는 남겨 둔다. */
export function focusHangCatalog(button: ButtonMode) {
  for (const key of BUTTONS) {
    if (key === button || catalogs[key].songs.length === 0) continue
    catalogs[key] = { ...catalogs[key], songs: [] }
  }
}

interface RawHangSong {
  title?: unknown
  pattern?: unknown
  level?: unknown
  floor?: unknown
  floorName?: unknown
  tags?: unknown
  title_jacket?: unknown
  title_index?: unknown
  sync_run_id?: unknown
}

/** 자켓 경로. 행이봇 서버 데이터에는 없으므로 곡 번호로 만든다 (jackets/{title_index}.webp). */
export function hangJacketPath(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const song = value as RawHangSong
  if (typeof song.title_jacket === 'string' && song.title_jacket) return song.title_jacket
  return typeof song.title_index === 'number' ? `jackets/${song.title_index}.webp` : ''
}

export function readSyncId(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  const id = (value as RawHangSong).sync_run_id
  return typeof id === 'string' ? id : ''
}

function copyTags(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const tags: Record<string, number> = {}
  for (const [name, score] of Object.entries(value)) {
    if (!name.trim() || typeof score !== 'number' || !Number.isFinite(score) || score <= 0) {
      continue
    }
    tags[name] = score
  }
  return Object.keys(tags).length > 0 ? tags : undefined
}

function asHangSong(value: unknown): HangSong | null {
  if (!value || typeof value !== 'object') return null
  const song = value as RawHangSong
  if (typeof song.pattern !== 'string' || !song.pattern) return null
  if (typeof song.floor !== 'number' || !Number.isFinite(song.floor)) return null
  if (typeof song.floorName !== 'string' || !song.floorName) return null
  if (song.title != null && typeof song.title !== 'string') return null
  const jacket = hangJacketPath(song)
  return {
    title: typeof song.title === 'string' ? song.title : '',
    titleId: typeof song.title_index === 'number' ? song.title_index : undefined,
    pattern: song.pattern,
    level: typeof song.level === 'number' ? song.level : undefined,
    floor: song.floor,
    floorName: song.floorName,
    tags: copyTags(song.tags),
    title_jacket: jacket || undefined,
  }
}

export function installHangCatalog(
  button: ButtonMode,
  rawSongs: unknown[],
  knownSyncId = '',
): boolean {
  const songs: HangSong[] = []
  let syncId = knownSyncId
  for (const raw of rawSongs) {
    if (!syncId) syncId = readSyncId(raw)
    const song = asHangSong(raw)
    if (song) songs.push(song)
  }
  if (songs.length === 0 || !syncId) return false
  catalogs[button] = {
    button: Number(button.replace('B', '')),
    syncId,
    songs,
  }
  notifyHangCatalog()
  return true
}
