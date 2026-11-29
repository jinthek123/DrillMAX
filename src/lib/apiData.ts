import { exists, mkdir, readTextFile, writeTextFile } from '@tauri-apps/plugin-fs'
import { resolvePersistPath } from './autoPersist'
import { isTauri } from './bridgeUrl'
import { joinPath } from './pathJoin'
import { loadSettings } from './settings'

/**
 * 앱 안에서 받은 데이터(V-Archive 곡 목록, 행이봇 상수)를 두는 곳: 데이터 파일(drillMax.json) 옆 `api-data` 폴더.
 * 데이터 폴더를 따로 지정했으면 그 폴더 안의 `api-data`.
 */
export const API_DATA_DIR = 'api-data'
export const API_SONGS_FILE = 'songs.json'
export const API_HANG2BOT_FILE = 'hang2bot_constant.json'

/** `api-data` 폴더 경로. 앱(Tauri)이 아니면 null. */
export async function apiDataDir(): Promise<string | null> {
  if (!isTauri()) return null
  const target = await resolvePersistPath(loadSettings().backupDir || undefined)
  if (!target) return null
  const dataDir = target.path.replace(/[/\\][^/\\]+$/, '')
  return joinPath(dataDir && dataDir !== target.path ? dataDir : '.', API_DATA_DIR)
}

export async function apiDataPath(name: string): Promise<string | null> {
  const dir = await apiDataDir()
  return dir ? joinPath(dir, name) : null
}

/** 저장해 둔 파일 내용. 없거나 앱이 아니면 null. */
export async function readApiData(name: string): Promise<string | null> {
  try {
    const path = await apiDataPath(name)
    if (!path || !(await exists(path))) return null
    return await readTextFile(path)
  } catch {
    return null
  }
}

/** 파일을 통째로 바꿔 쓴다. 반환: 저장한 경로 (앱이 아니면 null) */
export async function writeApiData(name: string, text: string): Promise<string | null> {
  const dir = await apiDataDir()
  if (!dir) return null
  try {
    await mkdir(dir, { recursive: true })
  } catch {
    /* 이미 있음 */
  }
  const path = joinPath(dir, name)
  await writeTextFile(path, text)
  return path
}

/**
 * 받아 둔 데이터가 쓸 만한지. 앱(Tauri)이 아니면 확인하지 않는다(항상 true).
 * songs: 곡 500개 이상 / hang2bot: 4개 버튼 목록이 모두 있음.
 */
export async function apiDataReady(): Promise<{ songs: boolean; hang2bot: boolean }> {
  if (!isTauri()) return { songs: true, hang2bot: true }
  const songsOk = await readApiData(API_SONGS_FILE).then((text) => {
    try {
      const rows = text ? (JSON.parse(text) as unknown[]) : null
      return Array.isArray(rows) && rows.length >= 500
    } catch {
      return false
    }
  })
  const hangOk = await readApiData(API_HANG2BOT_FILE).then((text) => {
    try {
      const data = text ? (JSON.parse(text) as { songs?: Record<string, unknown> }) : null
      return ['4B', '5B', '6B', '8B'].every(
        (b) => Array.isArray(data?.songs?.[b]) && (data!.songs![b] as unknown[]).length > 0,
      )
    } catch {
      return false
    }
  })
  return { songs: songsOk, hang2bot: hangOk }
}
