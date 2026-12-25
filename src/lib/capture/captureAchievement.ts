import { findChart } from '../chartIdentity'
import {
  captureAccuracy,
  captureButtonMode,
  type CaptureCombo,
  type CaptureResult,
} from './captureResult'
import { computeLocalHighest } from '../highest'
import type { Chart, Play } from '../../types'
import type { ArchiveStanding } from '../archiveApi'

/** 캡쳐 카드/큐에 남길 성과 판정. */
export type CaptureAchievement = {
  /**
   * rate = 로컬 정확도 PB 갱신
   * first-mc = 첫 MAX COMBO (점수는 기존 PB 유지)
   * archive-pending = 로컬 그래프엔 이미 있으나 V-Archive(archiveBest)엔 아직 없음
   */
  kind: 'rate' | 'first-mc' | 'archive-pending'
  /** 그래프/송신에 쓸 정확도 (%) */
  effectiveAccuracy: number
  /** 비교한 이전 기록 (%) — V-Archive 기록(받았으면) 또는 로컬 최고. 첫 기록이면 null */
  previousAccuracy: number | null
  /** 이 기록 전에 마지막으로 갱신한 때 (ISO). null = 없거나 모름, undefined = V-Archive를 못 받아 아직 모름 */
  previousAt?: string | null
}

/** 이번 점수가 V-Archive PB보다 높거나, 아카이브 기록이 없으면 미송신으로 본다. */
export function isArchivePending(
  accuracy: number,
  archiveBest: number | null | undefined,
): boolean {
  if (!Number.isFinite(accuracy) || accuracy <= 0) return false
  if (archiveBest == null || archiveBest <= 0) return true
  return accuracy > archiveBest
}

export function captureHasMaxCombo(
  accuracy: number,
  combo: CaptureCombo | null | undefined,
): boolean {
  return (
    accuracy >= 100 ||
    combo === 'MaxCombo' ||
    combo === 'PerfectPlay'
  )
}

/** 로컬 플레이 기준, 해당 차트에 MC/PP가 이미 있는지. */
export function chartHadMaxCombo(
  plays: Play[],
  chartId: string,
): boolean {
  for (const play of plays) {
    if (play.chartId !== chartId) continue
    if (play.maxCombo || play.accuracy >= 100) return true
  }
  return false
}

/**
 * 로컬 그래프 달성 기준 (브이아카 archiveBest 무관):
 * 1) 기존 로컬 최고보다 높은 정확도 (또는 첫 기록)
 * 2) 점수가 낮아도 첫 MAX COMBO → 저장 점수는 max(기존, 이번)
 */
export function evaluateCaptureAchievement(
  accuracy: number | null,
  combo: CaptureCombo | null | undefined,
  previousHighest: number | null,
  hadMaxCombo: boolean,
): CaptureAchievement | null {
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 0) {
    return null
  }

  const rateUp = previousHighest == null || accuracy > previousHighest
  const firstMc = captureHasMaxCombo(accuracy, combo) && !hadMaxCombo

  if (!rateUp && !firstMc) return null

  const effectiveAccuracy =
    previousHighest == null
      ? accuracy
      : Math.max(previousHighest, accuracy)

  return {
    kind: rateUp ? 'rate' : 'first-mc',
    effectiveAccuracy,
    previousAccuracy: previousHighest,
  }
}

/**
 * V-Archive [달성] 기준 (둘 중 하나라도 맞으면 달성, 아니면 미갱신):
 * 1) V-Archive 기존 기록보다 정확도가 높다 (기록이 없으면 높은 것으로 본다)
 * 2) V-Archive에 MC가 없던 패턴의 첫 MAX COMBO
 * 예) DIE IN 8B SC 99.00%, V-Archive 99.11% (MC 아님 또는 이미 MC) → 미갱신.
 * 기록 점수(HR)는 V-Archive와 이번 중 높은 쪽 (첫 MC로 달성했지만 점수가 낮으면 V-Archive 점수 유지).
 */
export function evaluateArchiveAchievement(
  accuracy: number | null,
  combo: CaptureCombo | null | undefined,
  standing: ArchiveStanding,
): CaptureAchievement | null {
  if (accuracy == null || !Number.isFinite(accuracy) || accuracy <= 0) {
    return null
  }
  const rateUp = standing.best == null || accuracy > standing.best
  const firstMc = captureHasMaxCombo(accuracy, combo) && !standing.maxCombo
  if (!rateUp && !firstMc) return null
  return {
    kind: rateUp ? 'rate' : 'first-mc',
    effectiveAccuracy: Math.max(standing.best ?? 0, accuracy),
    previousAccuracy: standing.best,
    previousAt: standing.renewedAt,
  }
}

export function evaluateCaptureResultAchievement(
  result: CaptureResult,
  charts: Chart[],
  plays: Play[],
): CaptureAchievement | null {
  const title = result.title?.trim() || null
  const button = captureButtonMode(result.button)
  const difficulty = result.difficulty
  const accuracy = captureAccuracy(result.rate)
  if (!title || !button || !difficulty || accuracy == null) return null

  const chart = findChart(charts, title, button, difficulty)
  const previous = chart
    ? computeLocalHighest(plays.filter((p) => p.chartId === chart.id))
    : null
  const hadMc = chart ? chartHadMaxCombo(plays, chart.id) : false
  const local = evaluateCaptureAchievement(
    accuracy,
    result.combo,
    previous,
    hadMc,
  )
  if (local) return local

  // 로컬 그래프 PB와 같거나 낮아도, V-Archive에 아직 없으면 카드 유지
  if (isArchivePending(accuracy, chart?.archiveBest)) {
    return {
      kind: 'archive-pending',
      effectiveAccuracy: accuracy,
      previousAccuracy: chart?.archiveBest ?? null,
    }
  }
  return null
}

/** 달성 시 큐에 넣을 rate(×100). 첫 MC면 기존 PB를 유지한다. */
export function achievementRate(achievement: CaptureAchievement): number {
  return Math.round(achievement.effectiveAccuracy * 100)
}
