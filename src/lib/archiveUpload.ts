import {
  captureAccuracy,
  captureButtonMode,
  captureHasMaxCombo,
  type CaptureQueueItem,
} from './capture'
import { archiveUrl } from './bridgeUrl'
import { loadSettings, saveSettings } from './settings'
import { findSongExact, type SongIndex } from './songCatalog'
import { judgedMode } from './judge'
import type { Difficulty } from '../types'

/** 기록 등록용 — account.txt 의 userNo + token */
export interface ArchiveUploadAuth {
  userNo: string
  token: string
}

const WRITE_ACCOUNT_KEY = 'drillmax-archive-write-account-v1'
const USER_NO_KEY = 'drillmax-archive-user-no-v1'

function patternName(difficulty: Difficulty): string {
  switch (difficulty) {
    case 'NM':
      return 'NORMAL'
    case 'HD':
      return 'HARD'
    case 'MX':
      return 'MAXIMUM'
    case 'SC':
      return 'SC'
  }
}

function openApiAuthHeader(token: string): string {
  const t = token.trim()
  if (/^bearer\s+/i.test(t)) return t
  return `Bearer ${t}`
}

export function loadWriteAccount(): ArchiveUploadAuth | null {
  try {
    const raw = localStorage.getItem(WRITE_ACCOUNT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ArchiveUploadAuth>
    if (
      typeof parsed.userNo === 'string' &&
      /^\d+$/.test(parsed.userNo.trim()) &&
      typeof parsed.token === 'string' &&
      parsed.token.trim()
    ) {
      return { userNo: parsed.userNo.trim(), token: parsed.token.trim() }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function saveWriteAccount(account: ArchiveUploadAuth): void {
  localStorage.setItem(WRITE_ACCOUNT_KEY, JSON.stringify(account))
  localStorage.setItem(USER_NO_KEY, account.userNo)
}

export function clearWriteAccount(): void {
  localStorage.removeItem(WRITE_ACCOUNT_KEY)
}

/** `account.txt` 한 줄: `{userNo} {token}` */
export function parseAccountTxt(text: string): ArchiveUploadAuth | null {
  const line = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0)
  if (!line) return null
  const parts = line.split(/\s+/)
  if (parts.length < 2) return null
  const userNo = parts[0]
  const token = parts.slice(1).join(' ')
  if (!/^\d+$/.test(userNo) || !token) return null
  return { userNo, token }
}

/** Open API 조회토큰으로 userNo 조회 (조회·캐시용) */
export async function fetchArchiveUserNo(token: string): Promise<string | null> {
  const res = await fetch(archiveUrl('/api/v2/open-token/user'), {
    headers: {
      Authorization: openApiAuthHeader(token),
      'Content-Type': 'application/json',
    },
  })
  if (!res.ok) return null
  const json = (await res.json()) as {
    success?: boolean
    userNo?: number | string
    nickname?: string
  }
  if (json.success === false) return null
  const raw = json.userNo
  if (raw == null) return null
  const userNo = String(raw)
  if (!/^\d+$/.test(userNo)) return null
  if (typeof json.nickname === 'string' && json.nickname.trim()) {
    const settings = loadSettings()
    if (settings.nickname !== json.nickname.trim()) {
      saveSettings({ ...settings, nickname: json.nickname.trim() })
    }
  }
  localStorage.setItem(USER_NO_KEY, userNo)
  return userNo
}

export type ArchiveUploadResult = {
  ok: boolean
  updated: boolean
  title: string
  message?: string
}

export async function uploadCaptureToArchive(
  item: CaptureQueueItem,
  songIndex: SongIndex,
  auth: ArchiveUploadAuth,
): Promise<ArchiveUploadResult> {
  const title = item.title?.trim() || ''
  const button = captureButtonMode(item.button)
  const difficulty = item.difficulty
  const accuracy =
    item.achievement != null
      ? Math.round(item.achievement.effectiveRate) / 100
      : captureAccuracy(item.rate)

  if (!title || !button || !difficulty || accuracy == null) {
    return { ok: false, updated: false, title: title || '?', message: '인식 정보 부족' }
  }

  const song = findSongExact(songIndex, title)
  const maxCombo = captureHasMaxCombo(accuracy, item.combo) ? 1 : 0
  const body: Record<string, unknown> = {
    // 동명곡 `제목 (작곡가)`는 곡 목록의 제목 + composer로 보낸다.
    name: song?.name ?? title,
    button: Number(button.replace('B', '')),
    pattern: patternName(difficulty),
    score: accuracy,
    maxCombo,
  }
  if (song?.composer) body.composer = song.composer
  // 하판 · 맥저만 judge를 넣는다 (생략하면 V-ARCHIVE가 NM으로 본다)
  const judge = judgedMode(item.judge)
  if (judge) body.judge = judge

  // 기록 등록 API는 account.txt 토큰(Bearer 없음)을 쓴다.
  const res = await fetch(
    archiveUrl(`/client/open/${encodeURIComponent(auth.userNo)}/score`),
    {
      method: 'POST',
      headers: {
        Authorization: auth.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  )

  let json: {
    success?: boolean
    update?: boolean
    message?: string
    errorCode?: number
  } = {}
  try {
    json = (await res.json()) as typeof json
  } catch {
    /* ignore */
  }

  if (!res.ok || json.success === false) {
    const hint =
      res.status === 401 || /token|auth|권한|인증/i.test(json.message ?? '')
        ? ' (기록 등록은 Open API 조회 토큰이 아니라 account.txt 인증이 필요합니다)'
        : ''
    return {
      ok: false,
      updated: false,
      title,
      message: (json.message || `HTTP ${res.status}`) + hint,
    }
  }

  return {
    ok: true,
    updated: json.update === true,
    title,
  }
}

export async function uploadCaptureQueue(
  items: CaptureQueueItem[],
  songIndex: SongIndex,
  auth: ArchiveUploadAuth,
): Promise<{ ok: number; fail: number; results: ArchiveUploadResult[] }> {
  const results: ArchiveUploadResult[] = []
  let ok = 0
  let fail = 0
  for (const item of items) {
    const result = await uploadCaptureToArchive(item, songIndex, auth)
    results.push(result)
    if (result.ok) ok += 1
    else fail += 1
  }
  return { ok, fail, results }
}
