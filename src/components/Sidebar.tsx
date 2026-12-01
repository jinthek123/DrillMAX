import { useState } from 'react'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { confirmDelete } from '../lib/confirmDelete'
import type { ThemeMode } from '../lib/settings'
import { chartFloorName, chartLevel, type SongIndex } from '../lib/songCatalog'
import type { Chart } from '../types'
import { cardShift, useListReorder } from '../hooks/useListReorder'
import { ChartBadges } from './ChartBadges'
import { FloorOrJudgement } from './JudgementChips'
import { OrderHandle } from './OrderHandle'
import { ThemeToggle } from './ThemeToggle'
import { UpdateCheckButton } from './UpdateCheckButton'
import { TrashIcon } from './TrashIcon'

interface SidebarProps {
  charts: Chart[]
  songIndex: SongIndex
  selectedId: string | null
  playCounts: Record<string, number>
  onSelect: (id: string) => void
  onAdd: () => void
  onDelete: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onOpenApiSettings?: () => void
  theme: ThemeMode
  onThemeChange: (theme: ThemeMode) => void
}

export function Sidebar({
  charts,
  songIndex,
  selectedId,
  playCounts,
  onSelect,
  onAdd,
  onDelete,
  onReorder,
  onOpenApiSettings,
  theme,
  onThemeChange,
}: SidebarProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()
  const { drag, setListNode, beginDrag, moveDrag, endDrag } = useListReorder(
    charts.map((chart) => chart.id),
    10,
    onReorder,
  )

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="brand-row">
          <img className="brand-icon" src="./app-icon.png" alt="" />
          <div>
            <span className="brand">DrillMAX</span>
            <p className="brand-sub">for DJMAX RESPECT V</p>
          </div>
        </div>
        <ThemeToggle theme={theme} onChange={onThemeChange} />
      </div>

      <button type="button" className="btn-primary sidebar-add" onClick={onAdd}>
        + 차트 추가
      </button>
      {onOpenApiSettings && (
        <div className="sidebar-actions">
          <button
            type="button"
            className="btn-ghost sidebar-add"
            onClick={onOpenApiSettings}
          >
            API 키 설정
          </button>
          <UpdateCheckButton />
        </div>
      )}

      <ul
        ref={setListNode}
        className={`chart-list${drag ? ' is-reordering' : ''}`}
      >
        {charts.length === 0 && (
          <li className="chart-empty">아직 차트가 없습니다</li>
        )}
        {charts.map((c, index) => {
          const active = c.id === selectedId
          const lifted = drag?.id === c.id
          const sliding = drag != null && drag.id !== c.id
          return (
            <li
              key={c.id}
              data-chart-id={c.id}
              className={`${lifted ? 'is-lifted' : ''}${sliding ? ' is-shifting' : ''}`}
              style={
                lifted || sliding
                  ? { transform: `translateY(${cardShift(index, drag)}px)` }
                  : undefined
              }
            >
              <div className={`chart-item${active ? ' active' : ''}`}>
                <OrderHandle
                  onPointerDown={(event) => beginDrag(event, c.id)}
                  onPointerMove={moveDrag}
                  onPointerUp={() => endDrag(true)}
                  onPointerCancel={() => endDrag(false)}
                />
                <button
                  type="button"
                  className="chart-item-main"
                  onClick={() => onSelect(c.id)}
                >
                  <span className="chart-item-marks">
                    <ChartBadges
                      button={c.button}
                      difficulty={c.difficulty}
                      level={chartLevel(songIndex, c)}
                    />
                    <FloorOrJudgement chart={c} floorName={chartFloorName(songIndex, c)} />
                  </span>
                  <span className="chart-item-label">{c.title}</span>
                  <span className="chart-item-meta">
                    {playCounts[c.id] ?? 0}회
                  </span>
                </button>
              {active && (
                <button
                  type="button"
                  className="icon-delete chart-delete"
                  aria-label="삭제"
                  title="차트 삭제"
                  disabled={confirmingId != null}
                  onClick={() => {
                    if (confirmingId) return
                    const id = c.id
                    setConfirmingId(id)
                    void confirmDelete(confirm, notice, () => onDelete(id)).finally(
                      () => setConfirmingId(null),
                    )
                  }}
                >
                  <TrashIcon />
                </button>
              )}
              </div>
            </li>
          )
        })}
      </ul>
      {dialog}
    </aside>
  )
}
