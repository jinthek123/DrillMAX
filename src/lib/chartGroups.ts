import { compareChartOrder } from './chartIdentity'
import type { Chart, ChartGroup } from '../types'

/** 사이드바 한 덩어리: 묶음 밖 차트 하나, 또는 묶음 하나(제목 + 그 안 차트들) */
export type SidebarBlock =
  | { kind: 'chart'; chart: Chart }
  | { kind: 'group'; group: ChartGroup; charts: Chart[] }

/** 덩어리 이름표 (끌어서 옮길 때 data-block-id) */
export function blockKey(block: SidebarBlock): string {
  return block.kind === 'chart' ? block.chart.id : `group:${block.group.id}`
}

const LAST = Number.MAX_SAFE_INTEGER

/**
 * 사이드바에 그릴 순서. 묶음은 안의 가장 위 차트 자리에 한 덩어리로 모이고,
 * 빈 묶음은 묶음의 order 자리에 놓인다 (없으면 맨 아래). 없는 묶음을 가리키는 차트는 묶음 밖으로 본다.
 */
export function sidebarBlocks(charts: Chart[], groups: ChartGroup[] | undefined): SidebarBlock[] {
  const known = new Map((groups ?? []).map((g) => [g.id, g]))
  const sorted = [...charts].sort(compareChartOrder)
  const members = new Map<string, Chart[]>()
  const entries: Array<{ at: number; seq: number; block: SidebarBlock }> = []
  sorted.forEach((chart, seq) => {
    const group = chart.groupId ? known.get(chart.groupId) : undefined
    if (!group) {
      entries.push({ at: chart.order ?? LAST, seq, block: { kind: 'chart', chart } })
      return
    }
    const list = members.get(group.id)
    if (list) {
      list.push(chart)
      return
    }
    const fresh = [chart]
    members.set(group.id, fresh)
    entries.push({ at: chart.order ?? LAST, seq, block: { kind: 'group', group, charts: fresh } })
  })
  ;(groups ?? []).forEach((group, i) => {
    if (members.has(group.id)) return
    entries.push({ at: group.order ?? LAST, seq: sorted.length + i, block: { kind: 'group', group, charts: [] } })
  })
  // 같은 자리면 빈 묶음이 먼저 (빈 묶음 order = 그 자리의 다음 차트와 같은 번호)
  return entries
    .sort((a, b) => a.at - b.at || a.seq - b.seq)
    .map((e) => e.block)
}

/** 덩어리 순서대로 차트 · 묶음 order를 0부터 다시 매긴다 (같은 묶음 차트가 늘 붙어 있게). */
export function applyBlockOrder(
  blocks: SidebarBlock[],
  charts: Chart[],
  groups: ChartGroup[] | undefined,
): { charts: Chart[]; groups: ChartGroup[] | undefined } {
  const chartOrder = new Map<string, number>()
  const groupOrder = new Map<string, number>()
  let n = 0
  for (const block of blocks) {
    if (block.kind === 'chart') {
      chartOrder.set(block.chart.id, n++)
      continue
    }
    groupOrder.set(block.group.id, n)
    if (block.charts.length === 0) n++
    for (const chart of block.charts) chartOrder.set(chart.id, n++)
  }
  return {
    charts: charts.map((chart) => {
      const next = chartOrder.get(chart.id)
      return next == null || next === chart.order ? chart : { ...chart, order: next }
    }),
    groups: groups?.map((group) => {
      const next = groupOrder.get(group.id)
      return next == null || next === group.order ? group : { ...group, order: next }
    }),
  }
}

/** 지금 order로 덩어리를 모은 뒤 order를 다시 매긴다. */
export function renumberByBlocks(
  charts: Chart[],
  groups: ChartGroup[] | undefined,
): { charts: Chart[]; groups: ChartGroup[] | undefined } {
  return applyBlockOrder(sidebarBlocks(charts, groups), charts, groups)
}

/** 사이드바 배치 한 덩어리 (끌어서 놓은 결과): 묶음 밖 차트, 또는 묶음과 그 안 차트 id 순서 */
export type SidebarLayoutItem =
  | { kind: 'chart'; id: string }
  | { kind: 'group'; id: string; charts: string[] }
