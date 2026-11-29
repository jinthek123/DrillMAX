import { compareChartOrder } from './chartIdentity'
import type { ChartOverviewRow } from './overviewStats'

export type OverviewSortKey =
  | 'manual'
  | 'dashboard'
  | 'title'
  | 'oldest'
  | 'plays'
  | 'latest'
  | 'pending'
  | 'gainDesc'
  | 'gainAsc'

export function sortOverviewRows(
  rows: ChartOverviewRow[],
  key: OverviewSortKey,
): ChartOverviewRow[] {
  const copy = rows.slice()
  copy.sort((a, b) => {
    switch (key) {
      case 'plays':
        return b.playCount - a.playCount
      case 'pending':
        return b.pendingCount - a.pendingCount
      case 'gainDesc':
        return b.recordGain - a.recordGain
      case 'gainAsc':
        return a.recordGain - b.recordGain
      case 'latest':
        return (b.latestAt ?? 0) - (a.latestAt ?? 0)
      case 'oldest':
        return (
          (a.latestAt ?? Number.POSITIVE_INFINITY) -
          (b.latestAt ?? Number.POSITIVE_INFINITY)
        )
      case 'manual':
      case 'dashboard':
        return compareChartOrder(a.chart, b.chart)
      case 'title':
      default:
        return (
          a.chart.button.localeCompare(b.chart.button) ||
          a.chart.difficulty.localeCompare(b.chart.difficulty) ||
          a.chart.title.localeCompare(b.chart.title, 'ko')
        )
    }
  })
  return copy
}
