/**
 * 하드 판정(HJ) · 맥스 판정(MJ) 성과.
 * V-Archive 조회 API는 판정 모드 기록을 주지 않으므로, 노말과 따로 판정 모드별 내 기록으로 관리한다.
 * - 판정 모드 + 곡 + 버튼 + 난이도마다 등록한 최고 기록(정확도, MC 여부)을 둔다.
 * - 새 캡쳐가 그 기록(과 아직 등록 안 한 성과 카드)보다 정확도가 높거나 첫 MC면 성과, 아니면 미갱신.
 * - 첫 MC인데 정확도가 낮으면 정확도는 더 높은 기존 기록을 유지한다 (노말과 같은 규칙).
 */
import type { Chart, JudgedPlay, Play } from '../../types'
import { judgedMode } from '../judge'
import type { CaptureAchievementMeta, CaptureQueueItem } from './captureResult'
import { captureAccuracy, captureButtonMode } from './captureResult'

/** 예전(drillMax.json 저장 전) 판정 기록. 한 번 drillMax.json 플레이로 옮기고 지운다. */
const RECORDS_KEY = 'drillmax-judged-records-v1'

export interface JudgedRecord {
  /** 정확도 × 100 */
  rate: number
  /** MAX COMBO (또는 PP) 해 봤는지 */
  mc: boolean
  /** 최고 정확도에 처음 닿은 때 (ISO) */
  at?: string
}

export type JudgedRecords = Record<string, JudgedRecord>

function hasMaxCombo(item: Pick<CaptureQueueItem, 'combo'>): boolean {
  return item.combo === 'MaxCombo' || item.combo === 'PerfectPlay'
}

function keyOf(judge: string, title: string, button: number, difficulty: string): string {
  return `${judge}|${title}|${button}|${difficulty}`
}

/** 판정 모드 · 곡 · 버튼 · 난이도. 넷 중 하나라도 모르면 null. */
export function judgedKey(item: CaptureQueueItem): string | null {
  const judge = judgedMode(item.judge)
  if (!judge || !item.title || !item.button || !item.difficulty) return null
  return keyOf(judge, item.title, item.button, item.difficulty)
}

/** 하판·맥저 차트의 플레이 → 판정 모드·곡·버튼·난이도별 최고 기록 (정확도 최고, MC는 한 번이라도). */
export function judgedRecordsFromData(charts: Chart[], plays: Play[]): JudgedRecords {
  const out: JudgedRecords = {}
  const judgedCharts = new Map(charts.filter((c) => c.judge).map((c) => [c.id, c]))
  for (const play of plays) {
    const chart = judgedCharts.get(play.chartId)
    if (!chart?.judge) continue
    const key = keyOf(
      chart.judge,
      chart.title,
      Number.parseInt(chart.button, 10),
      chart.difficulty,
    )
    const rate = Math.round(play.accuracy * 100)
    const mc = play.maxCombo === true || play.accuracy >= 100
    const prev = out[key]
    const better = !prev || rate > prev.rate || (rate === prev.rate && play.playedAt < (prev.at ?? play.playedAt))
    out[key] = {
      rate: prev ? Math.max(prev.rate, rate) : rate,
      mc: (prev?.mc ?? false) || mc,
      at: better ? play.playedAt : prev.at,
    }
  }
  return out
}

/** 성과 카드 → drillMax.json에 넣을 하판·맥저 플레이. 칸을 모르면 null. */
export function judgedPlayFromCapture(item: CaptureQueueItem): JudgedPlay | null {
  const button = captureButtonMode(item.button)
  const accuracy = captureAccuracy(item.rate)
  const judge = judgedMode(item.judge)
  if (!judge || !item.title || !button || !item.difficulty || accuracy == null) return null
  const play: JudgedPlay = {
    judge,
    title: item.title,
    button,
    difficulty: item.difficulty,
    accuracy,
    playedAt: item.capturedAt,
  }
  if (hasMaxCombo(item) || accuracy >= 100) play.maxCombo = true
  return play
}

/** 예전 localStorage 기록 → 하판·맥저 플레이 (한 번만 옮긴다). 옮길 게 없으면 빈 목록. */
export function takeLegacyJudgedRecords(): JudgedPlay[] {
  const legacy = loadJudgedRecords()
  const out: JudgedPlay[] = []
  const at = new Date().toISOString()
  for (const [key, record] of Object.entries(legacy)) {
    const parts = key.split('|')
    if (parts.length < 4) continue
    const difficulty = parts[parts.length - 1]
    const button = captureButtonMode(Number(parts[parts.length - 2]))
    const title = parts.slice(1, -2).join('|')
    const judge = judgedMode(parts[0])
    if (!judge || !button || !title) continue
    if (difficulty !== 'NM' && difficulty !== 'HD' && difficulty !== 'MX' && difficulty !== 'SC') continue
    const play: JudgedPlay = {
      judge,
      title,
      button,
      difficulty,
      accuracy: record.rate / 100,
      playedAt: at,
    }
    if (record.mc) play.maxCombo = true
    out.push(play)
  }
  try {
    localStorage.removeItem(RECORDS_KEY)
  } catch {
    // 지우지 못해도 다음에 같은 기록이 한 번 더 옮겨질 뿐이다
  }
  return out
}

function loadJudgedRecords(): JudgedRecords {
  try {
    const raw = localStorage.getItem(RECORDS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    const out: JudgedRecords = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      const v = value as Partial<JudgedRecord> | null
      if (v && typeof v.rate === 'number' && Number.isFinite(v.rate)) {
        out[key] = { rate: v.rate, mc: v.mc === true }
      }
    }
    return out
  } catch {
    return {}
  }
}

/**
 * 새 캡쳐가 성과인지. 기준 = 등록한 기록 + 아직 등록 안 한 같은 칸 성과 카드.
 * 성과면 달성 메타, 아니면 null.
 */
export function evaluateJudgedAchievement(
  item: CaptureQueueItem,
  records: JudgedRecords,
  pending: CaptureQueueItem[],
): CaptureAchievementMeta | null {
  const key = judgedKey(item)
  const rate = item.rate
  if (!key || typeof rate !== 'number' || !Number.isFinite(rate)) return null

  let prevRate: number | null = records[key]?.rate ?? null
  let prevMc = records[key]?.mc ?? false
  let previousAt = records[key]?.at ?? null
  for (const card of pending) {
    if (judgedKey(card) !== key) continue
    const r = card.achievement?.effectiveRate ?? card.rate
    if (typeof r === 'number') prevRate = prevRate == null ? r : Math.max(prevRate, r)
    if (hasMaxCombo(card)) prevMc = true
    if (previousAt == null || card.capturedAt > previousAt) previousAt = card.capturedAt
  }

  if (prevRate == null || rate > prevRate) {
    return { kind: 'rate', effectiveRate: rate, previousRate: prevRate, previousAt }
  }
  if (hasMaxCombo(item) && !prevMc) {
    return { kind: 'first-mc', effectiveRate: prevRate, previousRate: prevRate, previousAt }
  }
  return null
}
