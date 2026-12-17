import { chartJudge } from './chartIdentity'
import { sanitizeAppData } from './dailyBest'
import { canonicalSongTitle, findSongById, resolveSongId, type SongIndex } from './songCatalog'
import type { AppData, Chart } from '../types'

/**
 * 기록을 songs.json 곡 번호 기준으로 맞춘다 (곡 목록을 받을 때마다 한 번).
 * - 곡 번호가 없는 차트에 번호를 붙인다. 제목만으로 어느 곡인지 정할 수 없는 동명곡(`Alone` 등)은 그대로 둔다.
 * - 차트 제목을 songs.json 표기로 맞춘다 (동명곡은 `제목 (작곡가)`).
 * - 같은 곡 · 버튼 · 난이도 · 판정 모드인데 제목 글자만 달라 둘로 나뉜 차트는 하나로 합친다
 *   (플레이는 남는 차트로 옮기고, V-Archive 최고 기록은 높은 쪽).
 * 바뀐 게 없으면 받은 data를 그대로 돌려준다.
 */
export function attachSongIds(data: AppData, index: SongIndex): AppData {
  if (index.byId.size === 0) return data
  let changed = false

  const charts: Chart[] = data.charts.map((chart) => {
    // 저장된 번호가 목록에 없으면(신곡 임시 번호 9001~ → V-ARCHIVE 진짜 번호) 제목으로 다시 찾는다
    const song =
      findSongById(index, chart.titleId) ?? findSongById(index, resolveSongId(index, chart.title))
    // 합칠 때 고쳐 쓰므로 원본(React 상태)은 건드리지 않게 늘 복사한다
    if (!song || typeof song.title !== 'number') return { ...chart }
    const title = canonicalSongTitle(index, song)
    if (chart.titleId === song.title && chart.title === title) return { ...chart }
    changed = true
    return { ...chart, titleId: song.title, title }
  })

  // 같은 곡 차트 합치기: 위(정렬 순서가 앞)에 있는 차트를 남긴다
  const keeperByKey = new Map<string, Chart>()
  const mergedInto = new Map<string, string>()
  const ordered = charts
    .map((chart, i) => ({ chart, i }))
    .sort(
      (a, b) =>
        (a.chart.order ?? Number.MAX_SAFE_INTEGER) - (b.chart.order ?? Number.MAX_SAFE_INTEGER) ||
        a.i - b.i,
    )
  for (const { chart } of ordered) {
    if (typeof chart.titleId !== 'number') continue
    const key = `${chart.titleId}|${chart.button}|${chart.difficulty}|${chartJudge(chart)}`
    const keeper = keeperByKey.get(key)
    if (!keeper) {
      keeperByKey.set(key, chart)
      continue
    }
    mergedInto.set(chart.id, keeper.id)
    if (chart.archiveBest != null && chart.archiveBest > (keeper.archiveBest ?? 0)) {
      keeper.archiveBest = chart.archiveBest
    }
    if (chart.createdAt < keeper.createdAt) keeper.createdAt = chart.createdAt
  }

  if (!changed && mergedInto.size === 0) return data
  if (mergedInto.size === 0) return { ...data, charts }

  const keptCharts = charts.filter((chart) => !mergedInto.has(chart.id))
  // 두 차트에 똑같이 들어간 플레이(같은 시각 · 같은 정확도)는 하나만 남긴다
  const seen = new Set<string>()
  const plays = data.plays.flatMap((play) => {
    const chartId = mergedInto.get(play.chartId) ?? play.chartId
    const key = `${chartId}|${play.playedAt}|${play.accuracy}`
    if (seen.has(key)) return []
    seen.add(key)
    return [chartId === play.chartId ? play : { ...play, chartId }]
  })
  const dailyBests = (data.dailyBests ?? []).map((d) => {
    const chartId = mergedInto.get(d.chartId)
    return chartId ? { ...d, chartId } : d
  })
  return sanitizeAppData({ ...data, charts: keptCharts, plays, dailyBests })
}
