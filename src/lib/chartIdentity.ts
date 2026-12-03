import type { ButtonMode, Chart, Difficulty, JudgementCode } from '../types'
import { activeSongIndex, canonicalSongTitle, findSongById, resolveSongId } from './songCatalog'

/** 차트의 판정 모드 (0 = 노말, 1 = 하판, 2 = 맥저) */
export function chartJudgement(chart: Pick<Chart, 'judgement'>): JudgementCode {
  return chart.judgement === 1 || chart.judgement === 2 ? chart.judgement : 0
}

/** 차트의 songs.json 곡 번호. 저장된 번호가 없으면 제목으로 찾는다 (동명곡은 정할 수 있을 때만). */
export function chartSongId(chart: Pick<Chart, 'title' | 'titleId'>): number | undefined {
  return chart.titleId ?? resolveSongId(activeSongIndex(), chart.title)
}

/**
 * 곡·버튼·난이도·판정 모드가 같은 차트. 판정 모드를 안 주면 노말 차트만 찾는다.
 * 곡은 songs.json 곡 번호로 맞춘다 (동명곡 · 표기만 다른 제목도 같은 곡이면 같은 차트).
 * 번호를 모를 때(곡 목록 밖 · 제목만으로는 정할 수 없는 동명곡)만 제목 글자로 맞춘다.
 */
export function findChart(
  charts: Chart[],
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  judgement: JudgementCode = 0,
  songId?: number,
): Chart | undefined {
  const id = songId ?? resolveSongId(activeSongIndex(), title)
  return charts.find(
    (c) =>
      c.button === button &&
      c.difficulty === difficulty &&
      chartJudgement(c) === judgement &&
      (id != null ? chartSongId(c) === id : c.title === title),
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

/**
 * 새 차트. 곡 번호를 알면 같이 저장하고, 제목은 songs.json 표기로 맞춘다 (동명곡은 `제목 (작곡가)`).
 */
export function createChart(
  title: string,
  button: ButtonMode,
  difficulty: Difficulty,
  id: string = crypto.randomUUID(),
  judgement: JudgementCode = 0,
  songId?: number,
): Chart {
  const index = activeSongIndex()
  const song = findSongById(index, songId ?? resolveSongId(index, title))
  const chart: Chart = {
    id,
    title: song ? canonicalSongTitle(index, song) : title,
    button,
    difficulty,
    createdAt: new Date().toISOString(),
  }
  if (typeof song?.title === 'number') chart.titleId = song.title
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
