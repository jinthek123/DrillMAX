import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { groupBoxId, groupHeadId, groupItemId } from '../hooks/useSidebarDnd'
import type { ChartGroup } from '../types'

/**
 * 사이드바 묶음 상자 (맨 위 목록의 정렬 항목 + 안쪽 차트 목록).
 * - 제목 줄은 버튼 · 이름 칸을 뺀 어디를 잡아도 묶음 째로 끈다.
 * - 끄는 동안 이 자리는 제목 줄 높이의 점선 빈 칸으로 줄어든다 (긴 묶음도 옮길 자리가 한눈에 보이게).
 * - 제목 줄(head:)과 안쪽(box:)은 카드가 놓일 곳이다.
 */
export function SidebarGroup({
  group,
  chartIds,
  head,
  children,
  emptyHint,
  editing,
  className,
  dragDisabled,
}: {
  group: ChartGroup
  /** 지금 안에 있는 차트 id (끄는 중 배치) */
  chartIds: string[]
  /** 제목 줄 안쪽 (손잡이 · 접기 · 이름 · 버튼 · 게이지) */
  head: ReactNode
  children: ReactNode
  /** 비었을 때 안내 */
  emptyHint: ReactNode
  /** 이름 고치는 중이면 끌지 않는다 */
  editing: boolean
  /** 강조 class (is-drop-over 등) */
  className: string
  /** 카드를 끄는 중에는 묶음 자체 끌기를 쉰다 */
  dragDisabled?: boolean
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: groupItemId(group.id), disabled: editing || dragDisabled })
  const headDrop = useDroppable({ id: groupHeadId(group.id) })
  const boxDrop = useDroppable({ id: groupBoxId(group.id), disabled: group.collapsed || isDragging })

  // 제목 줄 안 버튼 · 이름 칸에서 시작한 누르기 · 키는 끌기로 보지 않는다
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, input')) return
    listeners?.onPointerDown?.(event)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    listeners?.onKeyDown?.(event)
  }

  return (
    <li
      ref={setNodeRef}
      data-group-id={group.id}
      data-block-id={groupItemId(group.id)}
      className={`chart-group${isDragging ? ' is-drag-placeholder' : ''}${className ? ` ${className}` : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <div
        ref={(node) => {
          headDrop.setNodeRef(node)
          setActivatorNodeRef(node)
        }}
        className="chart-group-head"
        title="끌어서 묶음 옮기기"
        {...(editing ? {} : { ...attributes, onPointerDown, onKeyDown })}
      >
        {head}
      </div>
      {!group.collapsed && !isDragging && (
        <SortableContext id={group.id} items={chartIds} strategy={verticalListSortingStrategy}>
          <ul ref={boxDrop.setNodeRef} className="chart-group-list">
            {chartIds.length === 0 ? emptyHint : null}
            {children}
          </ul>
        </SortableContext>
      )}
    </li>
  )
}
