import {
  achievementRate,
  evaluateArchiveAchievement,
  evaluateCaptureResultAchievement,
} from './captureAchievement'
import type { ArchiveStanding } from '../archiveApi'
import {
  captureAccuracy,
  toCaptureQueueItem,
  type CaptureQueueItem,
  type CaptureResult,
} from './captureResult'
import type { Chart, Play } from '../../types'

export type CaptureRouteAction =
  | { type: 'discard' }
  | { type: 'graph'; tab?: 'chart' }
  | { type: 'queue'; item: CaptureQueueItem; tab: 'capture' }
  | {
      type: 'graph+queue'
      item: CaptureQueueItem
      tab: 'capture'
    }

/** 캡쳐 결과의 V-Archive 현재 기록. V-Archive 기록을 아직 못 받았으면 null. */
export type ArchiveStandingLookup = (result: CaptureResult) => ArchiveStanding | null

/**
 * 캡쳐 결과 라우팅
 * 달성 판정은 V-Archive 기준 (`evaluateArchiveAchievement`). V-Archive 기록을 아직 못 받았으면 로컬 그래프 기준.
 * 미달성은 [미갱신]으로 간다.
 * 1) 미달성 + recording 아님 → 폐기
 * 2) 미달성 + recording → 그래프만
 * 3) 달성 + recording 아님 → 캡쳐 성과만
 * 4) 달성 + recording → 캡쳐 성과 + 그래프
 */
export function routeCaptureResult(
  result: CaptureResult,
  charts: Chart[],
  plays: Play[],
  recording: boolean,
  graphChartId: string | null,
  archiveStanding?: ArchiveStandingLookup,
): CaptureRouteAction {
  const standing = archiveStanding?.(result) ?? null
  const achievement = standing
    ? evaluateArchiveAchievement(captureAccuracy(result.rate), result.combo, standing)
    : evaluateCaptureResultAchievement(result, charts, plays)

  if (!achievement && !recording) return { type: 'discard' }

  if (!achievement && recording) {
    return graphChartId
      ? { type: 'graph', tab: 'chart' }
      : { type: 'discard' }
  }

  // 달성 (V-Archive 기준, 또는 V-Archive를 못 받았을 때 로컬 기준)
  const graphed =
    (recording && graphChartId != null) ||
    achievement!.kind === 'archive-pending'
  const previous = achievement!.previousAccuracy
  const item = toCaptureQueueItem(
    result,
    {
      kind: achievement!.kind,
      effectiveRate: achievementRate(achievement!),
      previousRate: previous == null ? null : Math.round(previous * 100),
      previousAt: achievement!.previousAt,
    },
    { alreadyOnGraph: graphed },
  )

  if (recording) {
    return { type: 'graph+queue', item, tab: 'capture' }
  }
  return { type: 'queue', item, tab: 'capture' }
}

/** 예전 큐(달성 메타 없음)를 현재 기준으로 한 번 걸러낸다. */
export function refreshCaptureQueueAchievements(
  queue: CaptureQueueItem[],
  charts: Chart[],
  plays: Play[],
): CaptureQueueItem[] {
  let changed = false
  const next: CaptureQueueItem[] = []
  for (const item of queue) {
    if (item.achievement) {
      next.push(item)
      continue
    }
    const achievement = evaluateCaptureResultAchievement(item, charts, plays)
    if (!achievement) {
      changed = true
      continue
    }
    changed = true
    next.push({
      ...item,
      rate: achievementRate(achievement),
      achievement: {
        kind: achievement.kind,
        effectiveRate: achievementRate(achievement),
        previousRate:
          achievement.previousAccuracy == null ? null : Math.round(achievement.previousAccuracy * 100),
      },
    })
  }
  return changed ? next : queue
}
