import {
  appendPlay,
  isDiscardAccuracy,
} from '../dailyBest'
import {
  createChart,
  findChart,
  isNearDuplicatePlay,
} from '../chartIdentity'
import { round2 } from '../math'
import type { AppData, ButtonMode, Chart, Difficulty, Play, JudgementCode } from '../../types'

function uid(): string {
  return crypto.randomUUID()
}

/** 차트 없으면 만들고 charts 배열을 갱신한다. */
export function ensureChart(
  charts: Chart[],
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  create = true,
  /** 0 = 노말, 1 = 하판, 2 = 맥저 차트 */
  judgement: JudgementCode = 0,
): { charts: Chart[]; chart: Chart } | null {
  const existing = findChart(charts, title, button, difficulty, judgement)
  if (existing) return { charts, chart: existing }
  if (!create) return null
  const chart = createChart(title, button, difficulty, uid(), judgement)
  return { charts: [...charts, chart], chart }
}

export interface UpsertPlayInput {
  accuracy: number
  playedAt: string
  maxCombo?: boolean
  source: Play['source']
  status?: Play['status']
  nearDupMs?: number
  /** 같은 점수 [미갱신]을 이 status로 승격 (캡쳐 ✓) */
  promoteMiss?: boolean
}

/**
 * 차트에 플레이 1건 반영.
 * - promoteMiss: 미갱신→성공 승격
 * - near-dup: maxCombo만 올리거나 스킵
 * - 그 외 appendPlay
 */
export function upsertChartPlay(
  data: AppData,
  charts: Chart[],
  chartId: string,
  input: UpsertPlayInput,
): { data: AppData; accepted: boolean } {
  const rounded = round2(input.accuracy)
  if (isDiscardAccuracy(rounded)) {
    return {
      data: charts !== data.charts ? { ...data, charts } : data,
      accepted: false,
    }
  }

  const combo = Boolean(input.maxCombo) || rounded >= 100
  const nearDupMs = input.nearDupMs ?? 2000

  if (input.promoteMiss) {
    let upgradeIdx = -1
    for (let i = data.plays.length - 1; i >= 0; i--) {
      const p = data.plays[i]
      if (
        p.chartId === chartId &&
        round2(p.accuracy) === rounded &&
        p.status === '미갱신'
      ) {
        upgradeIdx = i
        break
      }
    }
    if (upgradeIdx < 0) {
      upgradeIdx = isNearDuplicatePlay(
        data.plays,
        chartId,
        rounded,
        input.playedAt,
        nearDupMs,
      )
    }
    if (upgradeIdx >= 0) {
      const plays = data.plays.map((p, i) =>
        i === upgradeIdx
          ? {
              ...p,
              maxCombo: combo || p.maxCombo || undefined,
              status: (input.status ?? '성공') as Play['status'],
              playedAt: p.playedAt || input.playedAt,
            }
          : p,
      )
      return { data: { ...data, charts, plays }, accepted: true }
    }
  } else {
    const dupIdx = isNearDuplicatePlay(
      data.plays,
      chartId,
      rounded,
      input.playedAt,
      nearDupMs,
    )
    if (dupIdx >= 0) {
      if (combo && !data.plays[dupIdx].maxCombo) {
        const plays = data.plays.map((p, i) =>
          i === dupIdx ? { ...p, maxCombo: true } : p,
        )
        return { data: { ...data, charts, plays }, accepted: true }
      }
      return {
        data: charts !== data.charts ? { ...data, charts } : data,
        accepted: false,
      }
    }
  }

  const play: Play = {
    id: uid(),
    chartId,
    accuracy: rounded,
    playedAt: input.playedAt,
    maxCombo: combo || undefined,
    source: input.source,
    status: input.status,
  }
  const applied = appendPlay({ ...data, charts }, play)
  return { data: applied.data, accepted: applied.accepted }
}
