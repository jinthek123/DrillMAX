import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { DndContext, DragOverlay } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { confirmDelete } from '../lib/confirmDelete'
import type { ThemeMode } from '../lib/settings'
import type { SongIndex } from '../lib/songCatalog'
import type { Chart, ChartGroup } from '../types'
import { sidebarBlocks, type SidebarLayoutItem } from '../lib/chartGroups'
import { GROUP_PREFIX, useSidebarDnd } from '../hooks/useSidebarDnd'
import { GripIcon, OrderHandle } from './OrderHandle'
import { SidebarCard, SidebarCardBody } from './SidebarCard'
import { SidebarFoldButton } from './SidebarFoldButton'
import { SidebarGroup } from './SidebarGroup'
import { RecordToggle } from './RecordToggle'
import { ThemeToggle } from './ThemeToggle'
import { FolderAddIcon, GearIcon, IdCardIcon, PencilIcon, ScrollAddIcon } from './SidebarIcons'
import { UpdateCheckButton } from './UpdateCheckButton'
import { TrashIcon } from './TrashIcon'

interface SidebarProps {
  charts: Chart[]
  songIndex: SongIndex
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: () => void
  onDelete: (id: string) => void
  /** 끌어서 놓은 뒤의 사이드바 배치 (맨 위 덩어리 순서 · 묶음 안 차트 순서) */
  onArrange: (layout: SidebarLayoutItem[]) => void
  /** 차트 묶음 (미션곡 · 사설 단위인정 등) */
  groups: ChartGroup[]
  groupActions: {
    /** 새 묶음 (chartId를 주면 그 차트를 넣는다). 새 묶음 id */
    add: (name: string, chartId?: string) => string
    rename: (groupId: string, name: string) => void
    toggle: (groupId: string) => void
    /** 묶음만 푼다 (차트 · 기록은 남는다) */
    remove: (groupId: string) => void
    /** null이면 묶음에서 뺀다 */
    assign: (chartId: string, groupId: string | null) => void
  }
  onOpenApiSettings?: () => void
  theme: ThemeMode
  onThemeChange: (theme: ThemeMode) => void
  /** 차트 등록 시작/중지 (어느 탭에서든 바로 누를 수 있게 해 · 달 옆에 둔다) */
  recording: boolean
  onRecordingChange: (recording: boolean) => void
  /** 톱니바퀴: 단축키 · 캡쳐 디스플레이 · GEAR 설정 창 */
  onOpenSettings: () => void
  /** 사이드바 접기 */
  onFold: () => void
}

export function Sidebar({
  charts,
  songIndex,
  selectedId,
  onSelect,
  onAdd,
  onDelete,
  onArrange,
  groups,
  groupActions,
  onOpenApiSettings,
  theme,
  onThemeChange,
  recording,
  onRecordingChange,
  onOpenSettings,
  onFold,
}: SidebarProps) {
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()
  /** 묶음 고르기 메뉴를 연 차트 */
  const [menuFor, setMenuFor] = useState<string | null>(null)
  /** 이름을 고치는 중인 묶음 */
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)

  // 정렬 · 묶음 모으기는 차트 · 묶음이 바뀔 때만
  const blocks = useMemo(() => sidebarBlocks(charts, groups), [charts, groups])
  const chartById = useMemo(() => new Map(charts.map((c) => [c.id, c])), [charts])
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups])

  const { items, activeId, activeGroup, hoverHead, armed, dropGroup, contextProps } = useSidebarDnd({
    blocks,
    onArrange,
  })

  // 카드에 넘기는 콜백은 늘 같은 함수 (memo 카드가 다시 그려지지 않게). 안에서는 최신 값을 쓴다
  const live = useRef({ confirmingId, onDelete, confirm, notice })
  live.current = { confirmingId, onDelete, confirm, notice }
  const toggleMenu = useCallback((id: string) => setMenuFor((cur) => (cur === id ? null : id)), [])
  const askDelete = useCallback((id: string) => {
    const { confirmingId: busy, onDelete: remove, confirm: ask, notice: tell } = live.current
    if (busy) return
    setConfirmingId(id)
    void confirmDelete(ask, tell, () => remove(id)).finally(() => setConfirmingId(null))
  }, [])

  /** 새 묶음 이름: 묶음 1, 묶음 2 … 중 안 쓰는 것 */
  const nextGroupName = () => {
    const names = new Set(groups.map((g) => g.name))
    let n = groups.length + 1
    while (names.has(`묶음 ${n}`)) n += 1
    return `묶음 ${n}`
  }

  const commitRename = () => {
    if (!editing) return
    const name = editing.name.trim()
    if (name) groupActions.rename(editing.id, name)
    setEditing(null)
  }

  /** 묶음 제목 줄 안쪽 (끌기 · 놓일 곳은 SidebarGroup이 단다) */
  const renderGroupHead = (group: ChartGroup): ReactNode => (
    <>
      {/* 손잡이 모양만 (끌기는 제목 줄 전체가 받는다) */}
      <span className="order-handle chart-group-grip" aria-hidden="true">
        <GripIcon />
      </span>
      <button
        type="button"
        className={`chart-group-fold${group.collapsed ? ' is-collapsed' : ''}`}
        aria-expanded={!group.collapsed}
        aria-label={group.collapsed ? '묶음 펼치기' : '묶음 접기'}
        title={group.collapsed ? '펼치기' : '접기'}
        onClick={() => groupActions.toggle(group.id)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {editing?.id === group.id ? (
        <input
          className="chart-group-name-input"
          value={editing.name}
          autoFocus
          maxLength={40}
          aria-label="묶음 이름"
          onChange={(e) => setEditing({ id: group.id, name: e.target.value })}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename()
            else if (e.key === 'Escape') setEditing(null)
          }}
        />
      ) : (
        <span className="chart-group-name">{group.name}</span>
      )}
      <button
        type="button"
        className="icon-delete chart-group-edit"
        aria-label="묶음 이름 바꾸기"
        title="이름 바꾸기"
        onClick={() => setEditing({ id: group.id, name: group.name })}
      >
        <PencilIcon />
      </button>
      <button
        type="button"
        className="icon-delete chart-group-delete"
        aria-label="묶음 풀기"
        title="묶음 풀기 (차트와 기록은 지우지 않습니다)"
        onClick={() => {
          void confirm({
            title: '묶음 풀기',
            message: `'${group.name}' 묶음을 풉니다. 안의 차트와 기록은 지우지 않고 묶음 밖에 그대로 둡니다.`,
            okLabel: '풀기',
          }).then((ok) => {
            if (ok) groupActions.remove(group.id)
          })
        }}
      >
        <TrashIcon />
      </button>
      {(hoverHead === group.id || armed === group.id) && (
        // 끌고 온 카드를 0.8초 올려 두는 동안 차오르는 게이지. 다 차면 놓아서 넣는다
        <div
          className={`chart-group-gauge${armed === group.id ? ' is-full' : ''}`}
          role="status"
          aria-live="polite"
        >
          <span className="chart-group-gauge-track">
            <span className="chart-group-gauge-fill" />
          </span>
          {armed === group.id && (
            <span className="chart-group-gauge-label">{`놓으면 '${group.name}'에 넣기`}</span>
          )}
        </div>
      )}
    </>
  )

  const renderGroupMenu = (chart: Chart): ReactNode => (
    <>
      <button
        type="button"
        className="chart-group-menu-backdrop"
        aria-label="닫기"
        tabIndex={-1}
        onClick={() => setMenuFor(null)}
      />
      <div className="chart-group-menu" role="menu" aria-label="묶음 고르기">
        <p className="chart-group-menu-title">묶음</p>
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            role="menuitemradio"
            aria-checked={chart.groupId === g.id}
            className={chart.groupId === g.id ? 'is-current' : ''}
            onClick={() => {
              groupActions.assign(chart.id, g.id)
              setMenuFor(null)
            }}
          >
            {g.name}
          </button>
        ))}
        {chart.groupId && groups.some((g) => g.id === chart.groupId) ? (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              groupActions.assign(chart.id, null)
              setMenuFor(null)
            }}
          >
            묶음에서 빼기
          </button>
        ) : null}
        <button
          type="button"
          role="menuitem"
          className="chart-group-menu-new"
          onClick={() => {
            const name = nextGroupName()
            const id = groupActions.add(name, chart.id)
            setMenuFor(null)
            setEditing({ id, name })
          }}
        >
          + 새 묶음 만들어 넣기
        </button>
      </div>
    </>
  )

  const renderCard = (c: Chart, topLevel: boolean): ReactNode => {
    const active = c.id === selectedId
    return (
      <SidebarCard
        key={c.id}
        chart={c}
        topLevel={topLevel}
        active={active}
        songIndex={songIndex}
        menu={active && menuFor === c.id ? renderGroupMenu(c) : null}
        menuOpen={active && menuFor === c.id}
        deleteDisabled={active && confirmingId != null}
        onSelect={onSelect}
        onToggleMenu={toggleMenu}
        onDelete={askDelete}
      />
    )
  }

  /** 끄는 동안 포인터를 따라 떠 있는 모양 */
  const renderOverlay = (): ReactNode => {
    if (activeGroup) {
      const group = groupById.get(activeGroup)
      if (!group) return null
      const count = items.groups[activeGroup]?.length ?? 0
      return (
        <ul className="chart-list chart-drag-overlay">
          <li className="chart-group is-overlay">
            <div className="chart-group-head">
              <span className="order-handle chart-group-grip" aria-hidden="true">
                <GripIcon />
              </span>
              <span className="chart-group-name">{group.name}</span>
              <span className="chart-group-count">{`${count}곡`}</span>
            </div>
          </li>
        </ul>
      )
    }
    const chart = activeId ? chartById.get(activeId) : undefined
    if (!chart) return null
    return (
      <ul className="chart-list chart-drag-overlay">
        <li>
          <SidebarCardBody
            chart={chart}
            active={false}
            songIndex={songIndex}
            handle={<OrderHandle tabIndex={-1} />}
          />
        </li>
      </ul>
    )
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <div className="brand-row">
          <img className="brand-icon" src="./app-icon.png" alt="" />
          <div>
            <span className="brand wordmark">DrillMAX</span>
            <p className="brand-sub">for DJMAX RESPECT V</p>
          </div>
          <SidebarFoldButton open onToggle={onFold} />
        </div>
        <div className="sidebar-toggles">
          <ThemeToggle theme={theme} onChange={onThemeChange} />
          <RecordToggle recording={recording} onRecordingChange={onRecordingChange} />
        </div>
      </div>

      {/* 위 줄: 신분증 · 업데이트 · 설정(넓게) / 아래 줄: 차트 추가 · 묶음 추가 (넓게) */}
      <div className="sidebar-icon-grid is-sidebar">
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
          className="sidebar-icon-btn is-wide"
          title="설정 (단축키 · 캡쳐 디스플레이 · GEAR)"
          onClick={onOpenSettings}
        >
          <GearIcon />
          <span>설정</span>
        </button>
        <button
          type="button"
          className="sidebar-icon-btn is-wide is-primary"
          title="차트 추가"
          onClick={onAdd}
        >
          <ScrollAddIcon />
          <span>차트 추가</span>
        </button>
        <button
          type="button"
          className="sidebar-icon-btn is-wide"
          title="빈 묶음을 만듭니다 (미션곡 · 사설 단위인정 등). 차트를 끌어 넣으세요"
          onClick={() => {
            const name = nextGroupName()
            const id = groupActions.add(name)
            setEditing({ id, name })
          }}
        >
          <FolderAddIcon />
          <span>묶음 추가</span>
        </button>
      </div>

      <DndContext {...contextProps}>
        <SortableContext items={items.top} strategy={verticalListSortingStrategy}>
          <ul className={`chart-list${activeId ? ' is-reordering' : ''}`}>
            {charts.length === 0 && groups.length === 0 && (
              <li className="chart-empty">아직 차트가 없습니다</li>
            )}
            {items.top.map((key) => {
              if (!key.startsWith(GROUP_PREFIX)) {
                const chart = chartById.get(key)
                return chart ? renderCard(chart, true) : null
              }
              const group = groupById.get(key.slice(GROUP_PREFIX.length))
              if (!group) return null
              const ids = items.groups[group.id] ?? []
              return (
                <SidebarGroup
                  key={key}
                  group={group}
                  chartIds={ids}
                  editing={editing?.id === group.id}
                  dragDisabled={activeId != null && activeGroup == null}
                  className={[
                    hoverHead === group.id ? 'is-drop-hover' : '',
                    armed === group.id ? 'is-drop-armed' : '',
                    dropGroup === group.id ? 'is-drop-over' : '',
                    group.collapsed && ids.includes(selectedId ?? '') ? 'has-active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  head={renderGroupHead(group)}
                  emptyHint={<li className="chart-empty chart-group-empty">여기로 차트를 끌어다 놓으세요</li>}
                >
                  {ids.map((id) => {
                    const chart = chartById.get(id)
                    return chart ? renderCard(chart, false) : null
                  })}
                </SidebarGroup>
              )
            })}
          </ul>
        </SortableContext>
        <DragOverlay>{renderOverlay()}</DragOverlay>
      </DndContext>
      {dialog}
    </aside>
  )
}
