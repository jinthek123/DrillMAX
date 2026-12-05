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
import { RecordToggle } from './RecordToggle'
import { ThemeToggle } from './ThemeToggle'
import { GearIcon, IdCardIcon, ScrollAddIcon } from './SidebarIcons'
import { UpdateCheckButton } from './UpdateCheckButton'
import { TrashIcon } from './TrashIcon'

interface SidebarProps {
  charts: Chart[]
  songIndex: SongIndex
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  onDelete: (id: string) => void
  onReorder: (orderedIds: string[]) => void
  onOpenApiSettings?: () => void
  theme: ThemeMode
  onThemeChange: (theme: ThemeMode) => void
  /** 차트 등록 시작/중지 (어느 탭에서든 바로 누를 수 있게 해 · 달 옆에 둔다) */
  recording: boolean
  onRecordingChange: (recording: boolean) => void
  /** 톱니바퀴: 단축키 · 캡쳐 디스플레이 · GEAR 설정 창 */
  onOpenSettings: () => void
}

export function Sidebar({
  charts,
  songIndex,
  selectedId,
  onSelect,
  onAdd,
  onDelete,
  onReorder,
  onOpenApiSettings,
  theme,
  onThemeChange,
  recording,
  onRecordingChange,
  onOpenSettings,
}: SidebarProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()
  const { drag, setListNode, beginDrag, moveDrag, endDrag } = useListReorder(
    charts.map((chart) => chart.id),
    // 카드 사이 간격 (App.css .chart-list gap과 같아야 끌 때 자리가 맞는다)
    14,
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
        <div className="sidebar-toggles">
          <ThemeToggle theme={theme} onChange={onThemeChange} />
          <RecordToggle recording={recording} onRecordingChange={onRecordingChange} />
        </div>
      </div>

      {/* 아이콘 2x2 (사분면): 2 신분증 · 1 업데이트 / 3 차트 추가 · 4 톱니바퀴 */}
      <div className="sidebar-icon-grid">
        {onOpenApiSettings ? (
          <button
            type="button"
            className="sidebar-icon-btn"
            aria-label="V-ARCHIVE 연동 설정 (API 토큰 · account.txt)"
            title="V-ARCHIVE 연동 설정 (API 토큰 · account.txt)"
            onClick={onOpenApiSettings}
          >
            <IdCardIcon />
          </button>
        ) : (
          <span />
        )}
        <UpdateCheckButton />
        <button
          type="button"
          className="sidebar-icon-btn is-primary"
          aria-label="차트 추가"
          title="차트 추가"
          onClick={onAdd}
        >
          <ScrollAddIcon />
        </button>
        <button
          type="button"
          className="sidebar-icon-btn"
          aria-label="설정 (단축키 · 캡쳐 디스플레이 · GEAR)"
          title="설정 (단축키 · 캡쳐 디스플레이 · GEAR)"
          onClick={onOpenSettings}
        >
          <GearIcon />
        </button>
      </div>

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
