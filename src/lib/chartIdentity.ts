import type { ButtonMode, Chart, Difficulty, JudgementCode } from '../types'

/** 차트의 판정 모드 (0 = 노말, 1 = 하판, 2 = 맥저) */
export function chartJudgement(chart: Pick<Chart, 'judgement'>): JudgementCode {
  return chart.judgement === 1 || chart.judgement === 2 ? chart.judgement : 0
}

/** 곡·버튼·난이도·판정 모드가 같은 차트. 판정 모드를 안 주면 노말 차트만 찾는다. */
export function findChart(
  charts: Chart[],
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  judgement: JudgementCode = 0,
): Chart | undefined {
  return charts.find(
    (c) =>
      c.title === title &&
      c.button === button &&
      c.difficulty === difficulty &&
      chartJudgement(c) === judgement,
  )
}

export function compareChartOrder(a: Chart, b: Chart): number {
  const ao = a.order ?? Number.MAX_SAFE_INTEGER
  const bo = b.order ?? Number.MAX_SAFE_INTEGER
  if (ao !== bo) return ao - bo
  return `${a.button}${a.difficulty}${a.title}`.localeCompare(
    `${b.button}${b.difficulty}${b.title}`,
    'ko',
  )
}

export function createChart(
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  id: string = crypto.randomUUID(),
  judgement: JudgementCode = 0,
): Chart {
  const chart: Chart = {
    id,
    title,
    button,
    difficulty,
    createdAt: new Date().toISOString(),
  }
  if (judgement === 1 || judgement === 2) chart.judgement = judgement
  return chart
}

/** 동일 곡·점수·근접 시각 플레이인지 (로그/LIVE 중복 스킵) */
export function isNearDuplicatePlay(
  plays: Array<{ chartId: string; accuracy: number; playedAt: string }>,
  chartId: string,
  accuracy: number,
  playedAt: string,
  windowMs: number,
): number {
  const t = new Date(playedAt).getTime()
  return plays.findIndex(
    (p) =>
      p.chartId === chartId &&
      p.accuracy === accuracy &&
      Math.abs(new Date(p.playedAt).getTime() - t) < windowMs,
  )
}
