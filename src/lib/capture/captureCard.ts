import { judgedMode } from '../judge'
import {
  achievementRate,
  chartHadMaxCombo,
  evaluateCaptureAchievement,
} from './captureAchievement'
import { findChart } from '../chartIdentity'
import {
  captureAccuracy,
  captureButtonMode,
  formatDlcCode,
  formatCaptureRate,
  type CaptureCombo,
  type CaptureQueueItem,
} from './captureResult'
import { computeLocalHighest } from '../highest'
import { jacketSrcForChart } from '../jacketSrc'
import { renewalDays } from '../renewal'
import { findSongExact, type SongIndex } from '../songCatalog'
import type { ButtonMode, Chart, Difficulty, Play, JudgedMode } from '../../types'

export interface CaptureCardView {
  id: string
  title: string | null
  button: ButtonMode | null
  difficulty: Difficulty | null
  composer?: string
  dlcCode?: string
  level?: number
  floorName?: string
  jacketUrl?: string
  accuracyLabel: string
  /** 이전 기록보다 오른 폭 (`▲0.42%`). 첫 기록이거나 모르거나 그대로면 없음 */
  gainLabel?: string
  /** 갱신 뱃지: 첫 기록이면 `NEW!`, 아니면 마지막 갱신 뒤 며칠째인지 (`DAY +38`). 모르면 없음 */
  renewal?: { label: string; isNew: boolean }
  /** 그래프 등록 기준 정확도 (%) */
  effectiveAccuracy: number
  comboKind: CaptureCombo | null
  capturedAt: string
  /** 로컬 그래프 달성 → BEST */
  isBest: boolean
  /** 로컬 그래프 달성 → 반짝이 */
  isNewBest: boolean
  /** V-Archive로 이미 송신함 */
  sent?: boolean
  /** 하드(HJ) · 맥스(MJ) 판정. 노말은 없음 */
  judge?: JudgedMode
}

/** chartId → 로컬 그래프 PB (브이아카 archiveBest 제외). */
export function buildHighestByChartId(
  charts: Chart[],
  plays: Play[],
): Map<string, number | null> {
  const playsByChart = new Map<string, Array<Pick<Play, 'accuracy' | 'status'>>>()
  for (const play of plays) {
    const list = playsByChart.get(play.chartId)
    if (list) list.push(play)
    else playsByChart.set(play.chartId, [play])
  }

  const highest = new Map<string, number | null>()
  for (const chart of charts) {
    highest.set(chart.id, computeLocalHighest(playsByChart.get(chart.id)))
  }
  return highest
}

export function deriveCaptureCard(
  result: CaptureQueueItem,
  songIndex: SongIndex,
  charts: Chart[],
  highestByChartId: Map<string, number | null>,
  plays: Play[],
): CaptureCardView | null {
  const title = result.title?.trim() || null
  const button = captureButtonMode(result.button)
  const difficulty = result.difficulty
  const chart =
    title && button && difficulty
      ? findChart(charts, title, button, difficulty)
      : undefined

  // 캡쳐 시점에 찍힌 달성은 그대로 유지. 미표기 옛 큐만 현재 기준으로 재판정.
  let effectiveRate = result.achievement?.effectiveRate ?? null
  let archivePendingOnly = result.achievement?.kind === 'archive-pending'
  if (effectiveRate == null) {
    const accuracy = captureAccuracy(result.rate)
    const previous = chart ? (highestByChartId.get(chart.id) ?? null) : null
    const hadMc = chart ? chartHadMaxCombo(plays, chart.id) : false
    const achievement = evaluateCaptureAchievement(
      accuracy,
      result.combo,
      previous,
      hadMc,
    )
    if (achievement) {
      effectiveRate = achievementRate(achievement)
    } else if (
      accuracy != null &&
      (chart?.archiveBest == null ||
        chart.archiveBest <= 0 ||
        accuracy > chart.archiveBest)
    ) {
      // 로컬 그래프엔 있어도 V-Archive 미송신이면 카드 유지
      effectiveRate = Math.round(accuracy * 100)
      archivePendingOnly = true
    } else {
      return null
    }
  }

  return buildCardView(result, songIndex, effectiveRate, !archivePendingOnly)
}

/** 이전 기록 대비 오른 폭. 첫 기록 · 이전 기록 모름 · 그대로(첫 MC 등)면 없음. */
function gainLabel(achievement: CaptureQueueItem['achievement'], effectiveRate: number): string | undefined {
  if (achievement?.previousRate == null) return undefined
  const diff = Math.round(effectiveRate - achievement.previousRate)
  return diff > 0 ? `▲${(diff / 100).toFixed(2)}%` : undefined
}

function renewalBadge({ achievement, archiveSent, capturedAt }: CaptureQueueItem): CaptureCardView['renewal'] {
  if (!achievement) return undefined
  const { previousRate, previousAt } = achievement
  if (previousAt) {
    const days = renewalDays(previousAt, capturedAt)
    return days == null ? undefined : { label: `DAY +${days}`, isNew: false }
  }
  // 이전 기록이 없다고 확인된 카드만 (송신한 예전 카드는 이전 정확도로 이미 확인했다)
  return previousRate === null && (previousAt === null || archiveSent) ? { label: 'NEW!', isNew: true } : undefined
}

/** 큐 한 건 → 카드. `best`면 BEST 표시·반짝임. */
function buildCardView(
  result: CaptureQueueItem,
  songIndex: SongIndex,
  effectiveRate: number,
  best: boolean,
): CaptureCardView {
  const title = result.title?.trim() || null
  const button = captureButtonMode(result.button)
  const difficulty = result.difficulty
  const song = title ? findSongExact(songIndex, title) : undefined
  const pattern =
    button && difficulty ? song?.patterns[button]?.[difficulty] : undefined
  return {
    id: result.id,
    title,
    button,
    difficulty,
    composer: song?.composer || undefined,
    dlcCode: formatDlcCode(song?.dlcCode),
    level: pattern?.level,
    floorName: pattern?.floorName || undefined,
    jacketUrl:
      title && button && difficulty
        ? jacketSrcForChart({
            title,
            button,
            difficulty,
            titleId: song?.title,
          })
        : undefined,
    accuracyLabel: formatCaptureRate(effectiveRate),
    gainLabel: gainLabel(result.achievement, effectiveRate),
    renewal: renewalBadge(result),
    effectiveAccuracy: Math.round(effectiveRate) / 100,
    comboKind: result.combo,
    capturedAt: result.capturedAt,
    isBest: best,
    isNewBest: best,
    sent: result.archiveSent || undefined,
    judge: judgedMode(result.judge),
  }
}

/** HJ · MJ 성과 목록: 판정 모드별 기록보다 나았던 캡쳐 (모두 BEST). */
export function deriveJudgedCards(
  results: CaptureQueueItem[],
  songIndex: SongIndex,
): CaptureCardView[] {
  return results.map((item) =>
    buildCardView(item, songIndex, item.achievement?.effectiveRate ?? item.rate ?? 0, true),
  )
}

/** 미갱신 목록: 기록 갱신이 아니었던 캡쳐를 인식한 점수 그대로 보여 준다. */
export function deriveUnimprovedCards(
  results: CaptureQueueItem[],
  songIndex: SongIndex,
): CaptureCardView[] {
  return results.map((item) => buildCardView(item, songIndex, item.rate ?? 0, false))
}

export function deriveCaptureCards(
  results: CaptureQueueItem[],
  songIndex: SongIndex,
  charts: Chart[],
  plays: Play[],
): CaptureCardView[] {
  if (results.length === 0) return []
  const highestByChartId = buildHighestByChartId(charts, plays)
  return results.flatMap((item) => {
    const card = deriveCaptureCard(
      item,
      songIndex,
      charts,
      highestByChartId,
      plays,
    )
    return card ? [card] : []
  })
}
