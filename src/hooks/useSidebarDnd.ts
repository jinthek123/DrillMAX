import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AutoScrollActivator,
  closestCenter,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { blockKey, type SidebarBlock, type SidebarLayoutItem } from '../lib/chartGroups'

/*
 * 사이드바 끌어서 옮기기 (dnd-kit 다중 목록 정렬).
 *
 * 목록은 두 층이다.
 *  - 맨 위 목록(top): 묶음 밖 차트 id와 묶음(`group:<id>`)이 섞여 있다.
 *  - 묶음마다 그 안 차트 id 목록.
 * 끄는 동안은 이 목록 사본(items)만 바꾸고, 놓을 때 한 번 onArrange로 넘긴다.
 *
 * 놓일 곳 id:
 *  - 차트 id · `group:<id>`  : 정렬 항목
 *  - `box:<id>`              : 펼친 묶음의 안쪽 (빈 묶음에 넣기)
 *  - `head:<id>`             : 묶음 제목 줄. 0.8초 머물면 그 묶음에 넣는다 (접힌 묶음은 제목만 있다)
 */

export const GROUP_PREFIX = 'group:'
const BOX_PREFIX = 'box:'
const HEAD_PREFIX = 'head:'
/** 묶음 제목 위에 이만큼 머물면 놓았을 때 그 묶음에 넣는다 */
const ARM_MS = 800

export const groupItemId = (groupId: string) => `${GROUP_PREFIX}${groupId}`
export const groupBoxId = (groupId: string) => `${BOX_PREFIX}${groupId}`
export const groupHeadId = (groupId: string) => `${HEAD_PREFIX}${groupId}`

const isGroupItem = (id: string) => id.startsWith(GROUP_PREFIX)
const after = (id: string, prefix: string) => (id.startsWith(prefix) ? id.slice(prefix.length) : null)

export interface SidebarItems {
  top: string[]
  groups: Record<string, string[]>
}

function itemsOf(blocks: SidebarBlock[]): SidebarItems {
  const groups: Record<string, string[]> = {}
  for (const b of blocks) if (b.kind === 'group') groups[b.group.id] = b.charts.map((c) => c.id)
  return { top: blocks.map(blockKey), groups }
}

function layoutOfItems(items: SidebarItems): SidebarLayoutItem[] {
  return items.top.map((id) => {
    const group = after(id, GROUP_PREFIX)
    return group != null
      ? { kind: 'group', id: group, charts: items.groups[group] ?? [] }
      : { kind: 'chart', id }
  })
}

/** 차트가 들어 있는 목록: null이면 맨 위 */
function containerOf(items: SidebarItems, chartId: string): string | null {
  for (const [group, ids] of Object.entries(items.groups)) if (ids.includes(chartId)) return group
  return null
}

function moveChart(items: SidebarItems, chartId: string, to: string | null, index: number): SidebarItems {
  const top = items.top.filter((id) => id !== chartId)
  const groups: Record<string, string[]> = {}
  for (const [g, ids] of Object.entries(items.groups)) groups[g] = ids.filter((id) => id !== chartId)
  const list = to == null ? top : groups[to]
  list.splice(Math.max(0, Math.min(index, list.length)), 0, chartId)
  return { top, groups }
}

export function useSidebarDnd({
  blocks,
  onArrange,
}: {
  blocks: SidebarBlock[]
  onArrange: (layout: SidebarLayoutItem[]) => void
}) {
  const base = useMemo(() => itemsOf(blocks), [blocks])
  /** 끄는 동안의 배치 사본 (끌지 않을 때는 null → 저장된 배치) */
  const [dragItems, setDragItems] = useState<SidebarItems | null>(null)
  const items = dragItems ?? base
  const [activeId, setActiveId] = useState<string | null>(null)
  /** 끌고 온 카드가 머무는 묶음 제목 / 0.8초가 차서 놓으면 들어갈 묶음 */
  const [hoverHead, setHoverHead] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)

  const itemsRef = useRef(items)
  itemsRef.current = items
  const lastOver = useRef<UniqueIdentifier | null>(null)
  /** 다른 목록으로 막 옮긴 직후: 배치가 바뀌어 놓일 곳이 앞뒤로 튀지 않게 한 프레임 붙잡는다 */
  const justMoved = useRef(false)
  const armTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justMoved.current = false
    })
    return () => cancelAnimationFrame(frame)
  }, [dragItems])
  useEffect(() => () => window.clearTimeout(armTimer.current), [])

  const sensors = useSensors(
    // 4px 움직여야 끌기 (그냥 누르기 · 고르기와 구분)
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const collisionDetection: CollisionDetection = (args) => {
    const active = String(args.active.id)
    const cur = itemsRef.current
    const topOnly = args.droppableContainers.filter((c) => cur.top.includes(String(c.id)))

    // 묶음은 맨 위 목록 안에서만 움직인다. 포인터가 올라간 덩어리 (사이 틈이면 가장 가까운 덩어리)
    if (isGroupItem(active)) {
      if (!args.pointerCoordinates) return closestCenter({ ...args, droppableContainers: topOnly })
      const hit = pointerWithin({ ...args, droppableContainers: topOnly })
      if (hit.length > 0) return [hit[0]]
      return closestCenter({ ...args, droppableContainers: topOnly })
    }

    if (!args.pointerCoordinates) return closestCenter(args)
    const hits = pointerWithin(args).map((c) => String(c.id))
    // 차트 > 묶음 제목 > 묶음 안쪽 순으로 본다 (겹쳐 있으면 가장 안쪽 것)
    let over: string | null =
      hits.find((id) => !isGroupItem(id) && after(id, BOX_PREFIX) == null && after(id, HEAD_PREFIX) == null) ??
      hits.find((id) => after(id, HEAD_PREFIX) != null) ??
      null
    if (over == null) {
      // 묶음 상자의 테두리 여백(제목 줄 위 · 목록 아래)은 놓일 곳으로 보지 않는다.
      // 그 위를 지나가기만 해도 묶음에 들어가 버리면 바로 아래 제목 줄에 올려 두는 0.8초 넣기를 쓸 수 없다
      const box = hits.map((id) => after(id, BOX_PREFIX)).find((g) => g != null) ?? null
      if (box != null) {
        // 묶음 안 빈 곳: 그 안 차트 중 가장 가까운 것, 비었으면 묶음 자체
        const inside = cur.groups[box] ?? []
        const near = closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((c) => inside.includes(String(c.id))),
        })[0]
        over = near ? String(near.id) : groupBoxId(box)
      }
    }
    if (over != null) {
      lastOver.current = over
      return [{ id: over }]
    }
    // 덩어리 사이 틈 · 목록 밖: 바로 전 자리를 그대로 (깜빡이지 않게)
    if (justMoved.current) lastOver.current = active
    return lastOver.current != null ? [{ id: lastOver.current }] : []
  }

  const clearArm = () => {
    window.clearTimeout(armTimer.current)
    setHoverHead(null)
    setArmed(null)
  }

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id))
    setDragItems(itemsOf(blocks))
    lastOver.current = active.id
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    const id = String(active.id)
    if (!over || isGroupItem(id)) return
    const overId = String(over.id)
    const cur = itemsRef.current
    const from = containerOf(cur, id)

    // 묶음 제목: 옮기지 않고 0.8초 게이지만
    const head = after(overId, HEAD_PREFIX)
    if (head != null) {
      if (head === from) {
        if (hoverHead || armed) clearArm()
      } else if (head !== hoverHead) {
        window.clearTimeout(armTimer.current)
        setHoverHead(head)
        setArmed(null)
        armTimer.current = window.setTimeout(() => setArmed(head), ARM_MS)
      }
      return
    }
    if (hoverHead || armed) clearArm()

    const box = after(overId, BOX_PREFIX)
    const to = box ?? (isGroupItem(overId) ? null : containerOf(cur, overId))
    if (to === from) return // 같은 목록 안 순서는 정렬 목록이 알아서 비켜 준다

    let index: number
    if (box != null) {
      index = (cur.groups[box] ?? []).length
    } else {
      const list = to == null ? cur.top : cur.groups[to]
      const at = list.indexOf(overId)
      const translated = active.rect.current.translated
      const below = translated && translated.top > over.rect.top + over.rect.height / 2 ? 1 : 0
      index = at >= 0 ? at + below : list.length
    }
    justMoved.current = true
    setDragItems(moveChart(cur, id, to, index))
  }

  const reset = () => {
    clearArm()
    setActiveId(null)
    setDragItems(null)
    lastOver.current = null
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id)
    let next = itemsRef.current
    if (!isGroupItem(id) && armed) {
      next = moveChart(next, id, armed, (next.groups[armed] ?? []).length)
    } else if (over) {
      const overId = String(over.id)
      const from = isGroupItem(id) ? null : containerOf(next, id)
      const list = from == null ? next.top : next.groups[from]
      const a = list.indexOf(id)
      const b = list.indexOf(overId)
      if (a >= 0 && b >= 0 && a !== b) {
        const moved = arrayMove(list, a, b)
        next = from == null ? { ...next, top: moved } : { ...next, groups: { ...next.groups, [from]: moved } }
      }
    }
    const layout = layoutOfItems(next)
    const before = layoutOfItems(base)
    reset()
    if (JSON.stringify(layout) !== JSON.stringify(before)) onArrange(layout)
  }

  const activeChartGroup = activeId && !isGroupItem(activeId) ? containerOf(items, activeId) : null

  return {
    items,
    activeId,
    /** 끌고 있는 것이 묶음이면 그 id */
    activeGroup: activeId ? after(activeId, GROUP_PREFIX) : null,
    hoverHead,
    armed,
    /** 끌고 있는 카드가 들어갈 묶음 (상자를 강조) */
    dropGroup: activeId && !isGroupItem(activeId) ? (armed ?? activeChartGroup) : null,
    contextProps: {
      sensors,
      collisionDetection,
      // 끄는 동안 묶음 상자가 늘고 줄어도 놓일 곳 위치를 다시 잰다
      measuring: { droppable: { strategy: MeasuringStrategy.Always } },
      // 큰 묶음을 끌어도 포인터가 가장자리에 닿을 때만 스크롤
      autoScroll: { activator: AutoScrollActivator.Pointer, threshold: { x: 0, y: 0.12 }, acceleration: 6 },
      onDragStart,
      onDragOver,
      onDragEnd,
      onDragCancel: reset,
    },
  }
}
