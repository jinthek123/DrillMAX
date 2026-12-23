import { memo, type ReactNode } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { chartFloorName, chartLevel, displaySongTitle, type SongIndex } from '../lib/songCatalog'
import type { Chart } from '../types'
import { ChartBadges } from './ChartBadges'
import { FloorOrJudgement } from './JudgementChips'
import { OrderHandle } from './OrderHandle'
import { FolderIcon } from './SidebarIcons'
import { TrashIcon } from './TrashIcon'

interface CardBodyProps {
  chart: Chart
  active: boolean
  songIndex: SongIndex
  /** 왼쪽 끌기 손잡이 */
  handle: ReactNode
  /** 열린 묶음 고르기 메뉴 (고른 카드만) */
  menu?: ReactNode
  menuOpen?: boolean
  deleteDisabled?: boolean
  onSelect?: (id: string) => void
  onToggleMenu?: (id: string) => void
  onDelete?: (id: string) => void
}

/** 카드 겉모양 (목록 안 카드 · 끌 때 떠 있는 카드 공용) */
export function SidebarCardBody({
  chart,
  active,
  songIndex,
  handle,
  menu,
  menuOpen = false,
  deleteDisabled = false,
  onSelect,
  onToggleMenu,
  onDelete,
}: CardBodyProps) {
  return (
    <div className={`chart-item${active ? ' active' : ''}`}>
      {handle}
      <button type="button" className="chart-item-main" onClick={() => onSelect?.(chart.id)}>
        <span className="chart-item-marks">
          <ChartBadges button={chart.button} difficulty={chart.difficulty} level={chartLevel(songIndex, chart)} />
          <FloorOrJudgement chart={chart} floorName={chartFloorName(songIndex, chart)} />
        </span>
        <span className="chart-item-label" title={chart.title}>
          {displaySongTitle(chart, songIndex)}
        </span>
      </button>
      {active && onToggleMenu && onDelete && (
        <>
          <button
            type="button"
            className="icon-delete chart-group-pick"
            aria-label="묶음 고르기"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            title="묶음에 넣기 · 빼기"
            onClick={() => onToggleMenu(chart.id)}
          >
            <FolderIcon />
          </button>
          {menu}
          <button
            type="button"
            className="icon-delete chart-delete"
            aria-label="삭제"
            title="차트 삭제"
            disabled={deleteDisabled}
            onClick={() => onDelete(chart.id)}
          >
            <TrashIcon />
          </button>
        </>
      )}
    </div>
  )
}

/**
 * 사이드바 차트 카드 한 장 (끌어서 옮기는 정렬 항목).
 * 끄는 동안 이 자리는 점선 빈 칸이 되고, 카드 모양은 DragOverlay가 포인터를 따라 그린다.
 */
export const SidebarCard = memo(function SidebarCard({
  chart,
  topLevel,
  active,
  songIndex,
  menu,
  menuOpen,
  deleteDisabled,
  onSelect,
  onToggleMenu,
  onDelete,
}: {
  chart: Chart
  /** 맨 위 덩어리 (묶음 밖) */
  topLevel: boolean
  active: boolean
  songIndex: SongIndex
  menu: ReactNode
  menuOpen: boolean
  deleteDisabled: boolean
  onSelect: (id: string) => void
  onToggleMenu: (id: string) => void
  onDelete: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: chart.id })
  return (
    <li
      ref={setNodeRef}
      data-chart-id={chart.id}
      data-block-id={topLevel ? chart.id : undefined}
      className={isDragging ? 'is-drag-placeholder' : undefined}
      // 크기가 다른 항목(카드 · 묶음)이 섞여 있어 scale 없이 위치만 옮긴다
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <SidebarCardBody
        chart={chart}
        active={active}
        songIndex={songIndex}
        handle={<OrderHandle handleRef={setActivatorNodeRef} {...attributes} {...listeners} />}
        menu={menu}
        menuOpen={menuOpen}
        deleteDisabled={deleteDisabled}
        onSelect={onSelect}
        onToggleMenu={onToggleMenu}
        onDelete={onDelete}
      />
    </li>
  )
})
