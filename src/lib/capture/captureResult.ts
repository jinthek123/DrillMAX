import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import type { ButtonMode, Difficulty } from '../../types'
import { isTauri } from '../bridgeUrl'

export type CaptureCombo = 'PerfectPlay' | 'MaxCombo' | 'None'
/** 판정 모드. 판정 뱃지가 있는 화면(라운드 결과)에서만 온다. 없으면 노말. */
export type CaptureJudgement = 'NORMAL' | 'HARD' | 'MAX'

/** 네이티브 캡쳐 인식 결과 (`capture-result` 이벤트). Type1/Type2 공통 페이로드. */
export interface CaptureResult {
  button: number | null
  difficulty: Difficulty | null
  title: string | null
  title_ocr?: string | null
  title_score?: number | null
  /** 정확도 × 100 (`99.86%` → 9986) */
  rate: number | null
  combo: CaptureCombo | null
  judgement?: CaptureJudgement
}

/** 로컬 그래프 [달성] 또는 V-Archive 미송신으로 큐에 들어온 캡쳐 메타. */
export interface CaptureAchievementMeta {
  /** archive-pending = 로컬 그래프엔 있으나 V-Archive 미송신 */
  kind: 'rate' | 'first-mc' | 'archive-pending'
  /** 그래프/송신 기준 정확도 ×100 (`99.94%` → 9994) */
  effectiveRate: number
  /** 비교한 이전 기록 ×100 (V-Archive 또는 로컬). 첫 기록이면 null, 예전 카드는 없음 */
  previousRate?: number | null
}

/** UI 큐에 쌓는 캡쳐 한 건. */
export interface CaptureQueueItem extends CaptureResult {
  id: string
  capturedAt: string
  achievement?: CaptureAchievementMeta
  /** recording 중 달성이라 그래프에 이미 [미갱신]으로 넣은 경우 */
  alreadyOnGraph?: boolean
  /** V-Archive로 송신함. 카드는 남기고(성과 이미지용) 다음 송신에서는 뺀다. */
  archiveSent?: boolean
}

export const CAPTURE_RESULT_EVENT = 'capture-result'
export const CAPTURE_NOTICE_EVENT = 'capture-notice'
const CAPTURE_QUEUE_KEY = 'drillmax-capture-queue-v1'
/** Insert로 인식했지만 기록 갱신이 아니었던 캡쳐 (미갱신 목록). */
const CAPTURE_UNIMPROVED_KEY = 'drillmax-capture-unimproved-v1'
/** 하드(HJ) · 맥스(MJ) 판정 캡쳐. 노말 그래프·V-Archive 송신과 따로 둔다. */
const CAPTURE_JUDGED_KEY = 'drillmax-capture-judged-v1'
/** 등록 대기 큐 상한. 넘치면 오래된 것부터 자른다. */
export const CAPTURE_QUEUE_LIMIT = 50

export function captureButtonMode(button: number | null | undefined): ButtonMode | null {
  if (button === 4 || button === 5 || button === 6 || button === 8) {
    return `${button}B`
  }
  return null
}

export function captureAccuracy(rate: number | null | undefined): number | null {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return null
  return Math.round(rate) / 100
}

export function formatCaptureRate(rate: number | null | undefined): string {
  const accuracy = captureAccuracy(rate)
  if (accuracy == null) return '—'
  return `${accuracy.toFixed(2)}%`
}

/** `R` → `RESPECT`. 그 외 코드는 그대로. */
export function formatDlcCode(code: string | null | undefined): string | undefined {
  const trimmed = code?.trim()
  if (!trimmed) return undefined
  return trimmed.toUpperCase() === 'R' ? 'RESPECT' : trimmed
}

function newCaptureId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `cap-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function toCaptureQueueItem(
  result: CaptureResult,
  achievement?: CaptureAchievementMeta,
  opts?: { alreadyOnGraph?: boolean },
): CaptureQueueItem {
  const effectiveRate = achievement?.effectiveRate
  return {
    ...result,
    // 첫 MC 등은 그래프 저장 점수(기존 로컬 PB)로 표기
    rate:
      typeof effectiveRate === 'number' && Number.isFinite(effectiveRate)
        ? effectiveRate
        : result.rate,
    id: newCaptureId(),
    capturedAt: new Date().toISOString(),
    achievement,
    alreadyOnGraph: opts?.alreadyOnGraph || undefined,
  }
}

function asDifficulty(value: unknown): Difficulty | null {
  return value === 'NM' || value === 'HD' || value === 'MX' || value === 'SC'
    ? value
    : null
}

function asCombo(value: unknown): CaptureCombo | null {
  return value === 'PerfectPlay' || value === 'MaxCombo' || value === 'None'
    ? value
    : null
}

function asJudgement(value: unknown): CaptureJudgement | undefined {
  return value === 'HARD' || value === 'MAX' || value === 'NORMAL' ? value : undefined
}

function asQueueItem(value: unknown): CaptureQueueItem | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if (typeof row.id !== 'string' || !row.id) return null
  if (typeof row.capturedAt !== 'string' || !row.capturedAt) return null
  const button =
    typeof row.button === 'number' && Number.isFinite(row.button) ? row.button : null
  const rate =
    typeof row.rate === 'number' && Number.isFinite(row.rate) ? row.rate : null
  const achievementRaw = row.achievement
  let achievement: CaptureAchievementMeta | undefined
  if (achievementRaw && typeof achievementRaw === 'object') {
    const meta = achievementRaw as Record<string, unknown>
    const kind =
      meta.kind === 'rate' ||
      meta.kind === 'first-mc' ||
      meta.kind === 'archive-pending'
        ? meta.kind
        : null
    const effectiveRate =
      typeof meta.effectiveRate === 'number' && Number.isFinite(meta.effectiveRate)
        ? meta.effectiveRate
        : null
    if (kind && effectiveRate != null) {
      achievement = { kind, effectiveRate }
      if (meta.previousRate === null) achievement.previousRate = null
      else if (typeof meta.previousRate === 'number' && Number.isFinite(meta.previousRate)) {
        achievement.previousRate = meta.previousRate
      }
    }
  }

  return {
    id: row.id,
    capturedAt: row.capturedAt,
    button,
    difficulty: asDifficulty(row.difficulty),
    title: typeof row.title === 'string' ? row.title : null,
    title_ocr: typeof row.title_ocr === 'string' ? row.title_ocr : undefined,
    title_score:
      typeof row.title_score === 'number' && Number.isFinite(row.title_score)
        ? row.title_score
        : undefined,
    rate,
    combo: asCombo(row.combo),
    judgement: asJudgement(row.judgement),
    achievement,
    alreadyOnGraph: row.alreadyOnGraph === true ? true : undefined,
    archiveSent: row.archiveSent === true ? true : undefined,
  }
}

export function loadCaptureQueue(): CaptureQueueItem[] {
  return loadQueue(CAPTURE_QUEUE_KEY)
}

export function saveCaptureQueue(queue: CaptureQueueItem[]): void {
  saveQueue(CAPTURE_QUEUE_KEY, queue)
}

/** 하드 · 맥스 판정이면 true. 이런 캡쳐는 노말 그래프에 넣거나 V-Archive로 보내지 않는다. */
export function isJudgedCapture(item: Pick<CaptureResult, 'judgement'>): boolean {
  return item.judgement === 'HARD' || item.judgement === 'MAX'
}

export function loadJudgedCaptures(): CaptureQueueItem[] {
  return loadQueue(CAPTURE_JUDGED_KEY)
}

export function saveJudgedCaptures(queue: CaptureQueueItem[]): void {
  saveQueue(CAPTURE_JUDGED_KEY, queue)
}

/** 하드 · 맥스 판정 미갱신 캡쳐 */
const CAPTURE_JUDGED_UNIMPROVED_KEY = 'drillmax-capture-judged-unimproved-v1'

export function loadJudgedUnimproved(): CaptureQueueItem[] {
  return loadQueue(CAPTURE_JUDGED_UNIMPROVED_KEY)
}

export function saveJudgedUnimproved(queue: CaptureQueueItem[]): void {
  saveQueue(CAPTURE_JUDGED_UNIMPROVED_KEY, queue)
}

export function loadUnimprovedCaptures(): CaptureQueueItem[] {
  return loadQueue(CAPTURE_UNIMPROVED_KEY)
}

export function saveUnimprovedCaptures(queue: CaptureQueueItem[]): void {
  saveQueue(CAPTURE_UNIMPROVED_KEY, queue)
}

/**
 * HJ · MJ 보관함: ✓로 등록한 하판 · 맥저 성과 카드.
 * V-Archive가 판정 모드 기록을 받게 될 때까지 임시로 모아 둔다. 개수 제한 없음.
 */
const CAPTURE_JUDGED_ARCHIVE_KEY = 'drillmax-capture-judged-archive-v1'

export function loadJudgedArchive(): CaptureQueueItem[] {
  return loadQueue(CAPTURE_JUDGED_ARCHIVE_KEY, Number.POSITIVE_INFINITY)
}

export function saveJudgedArchive(items: CaptureQueueItem[]): void {
  saveQueue(CAPTURE_JUDGED_ARCHIVE_KEY, items, Number.POSITIVE_INFINITY)
}

function loadQueue(key: string, limit: number = CAPTURE_QUEUE_LIMIT): CaptureQueueItem[] {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(asQueueItem)
      .filter((item): item is CaptureQueueItem => item != null)
      .slice(0, limit)
  } catch {
    return []
  }
}

function saveQueue(key: string, queue: CaptureQueueItem[], limit: number = CAPTURE_QUEUE_LIMIT): void {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(queue.slice(0, limit)),
    )
  } catch (e) {
    console.warn('[drillmax] capture queue save:', e)
  }
}

export function subscribeCaptureResult(
  onResult: (result: CaptureResult) => void,
): () => void {
  if (!isTauri()) return () => {}

  let disposed = false
  let unlisten: UnlistenFn | undefined

  void listen<CaptureResult>(CAPTURE_RESULT_EVENT, (event) => {
    if (disposed) return
    try {
      onResult(event.payload)
    } catch (e) {
      console.warn('[drillmax] capture-result handler:', e)
    }
  }).then((fn) => {
    if (disposed) fn()
    else unlisten = fn
  })

  return () => {
    disposed = true
    unlisten?.()
  }
}

export function subscribeCaptureNotice(
  onNotice: (message: string) => void,
): () => void {
  if (!isTauri()) return () => {}

  let disposed = false
  let unlisten: UnlistenFn | undefined

  void listen<string>(CAPTURE_NOTICE_EVENT, (event) => {
    if (disposed) return
    try {
      onNotice(event.payload)
    } catch (e) {
      console.warn('[drillmax] capture-notice handler:', e)
    }
  }).then((fn) => {
    if (disposed) fn()
    else unlisten = fn
  })

  return () => {
    disposed = true
    unlisten?.()
  }
}
