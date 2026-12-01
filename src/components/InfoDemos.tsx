/**
 * INFO에 보여 줄 버튼·입력칸 예시. 스크린샷 대신 앱의 진짜 컴포넌트·CSS로 그려서
 * 화면이 바뀌어도 INFO 그림이 어긋나지 않는다. 누를 수 없게(inert) 감싼다.
 */
import type { ReactNode } from 'react'
import { AppTabs, type AppTabId } from './AppTabs'
import { CaptureCard } from './CaptureCard'
import { GearIcon } from './CaptureRegisterPanel'
import { GearSwitch } from './GearSwitch'
import { JudgementChip } from './JudgementChips'
import { jacketSrcForId } from '../lib/jacketSrc'
import type { CaptureCardView } from '../lib/capture'
import { RecordToggle } from './RecordToggle'
import { ThemeToggle } from './ThemeToggle'
import { TrashIcon } from './TrashIcon'
import { RerollIcon } from './recommend/RecommendColumns'

const noop = () => {}

/** 예시 한 칸: 누르거나 탭으로 들어갈 수 없다 */
export function Demo({ children, width }: { children: ReactNode; width?: number }) {
  return (
    <div className="info-demo" inert aria-hidden="true" style={width ? { width } : undefined}>
      {children}
    </div>
  )
}

export function ThemeDemo() {
  return (
    <Demo>
      <ThemeToggle theme="dark" onChange={noop} />
    </Demo>
  )
}

export function AddChartDemo() {
  return (
    <Demo width={230}>
      <button type="button" className="btn-primary sidebar-add">
        + 차트 추가
      </button>
    </Demo>
  )
}

export function SidebarActionsDemo({ only }: { only?: 'api' | 'update' }) {
  return (
    <Demo width={only ? 120 : 230}>
      <div className="sidebar-actions">
        {only !== 'update' && (
          <button type="button" className="btn-ghost sidebar-add">
            API 키 설정
          </button>
        )}
        {only !== 'api' && (
          <button type="button" className="btn-ghost update-check">
            Update 확인
          </button>
        )}
      </div>
    </Demo>
  )
}

export function KpiDemo() {
  const items: [string, string, string][] = [
    ['차트', '11', ''],
    ['플레이', '164', ''],
    ['PP', '0', ' accent-pp'],
    ['MC', '10', ' accent-mc'],
    ['99.9', '0', ' accent-999'],
    ['99.8', '0', ' accent-998'],
  ]
  return (
    <Demo width={820}>
      <section className="overview-kpis">
        {items.map(([label, value, accent]) => (
          <div key={label} className={`overview-kpi${accent}`}>
            <span className="score-label">{label}</span>
            <span className="score-value mono">{value}</span>
          </div>
        ))}
      </section>
    </Demo>
  )
}

export function RecordDemo() {
  return (
    <Demo>
      <RecordToggle recording={false} onRecordingChange={noop} />
    </Demo>
  )
}

export function ButtonFilterDemo() {
  return (
    <Demo>
      <div className="overview-filters">
        {(['ALL', '4B', '5B', '6B', '8B'] as const).map((b) => (
          <button
            key={b}
            type="button"
            className={`filter-chip${b === 'ALL' ? ' active' : ''}`}
            data-button={b === 'ALL' ? undefined : b}
          >
            {b === 'ALL' ? '전체' : b}
          </button>
        ))}
      </div>
    </Demo>
  )
}

export function SearchDemo() {
  return (
    <Demo width={360}>
      <label className="overview-search field">
        <input type="search" placeholder="곡 제목 검색" readOnly />
      </label>
    </Demo>
  )
}

export function SortDemo() {
  return (
    <Demo width={360}>
      <label className="overview-sort field">
        <span>정렬</span>
        <select defaultValue="latest">
          <option value="latest">최근 플레이</option>
        </select>
      </label>
    </Demo>
  )
}

export function ToolbarButtonDemo({ label }: { label: string }) {
  return (
    <Demo>
      <button type="button" className="btn-ghost">
        {label}
      </button>
    </Demo>
  )
}

export function RerollDemo() {
  return (
    <Demo>
      <button type="button" className="reroll-btn">
        <RerollIcon />
      </button>
    </Demo>
  )
}

export function SyncButtonDemo({ label }: { label: string }) {
  return (
    <Demo>
      <button type="button" className="hang-sync-btn">
        {label}
      </button>
    </Demo>
  )
}

/** 성과 등록: 일괄 삭제(휴지통) */
export function TrashDemo() {
  return (
    <Demo>
      <button type="button" className="btn-icon btn-icon-danger">
        <TrashIcon />
      </button>
    </Demo>
  )
}

/** 탭 소개: 실제 탭 줄에서 그 탭만 켜진 모습 */
export function TabDemo({ active }: { active: AppTabId }) {
  return (
    <Demo width={760}>
      <AppTabs active={active} onChange={noop} />
    </Demo>
  )
}

/** 처음 시작: 데이터 받기 버튼 두 개 (받은 뒤 모습) */
export function DataDownloadDemo() {
  return (
    <Demo>
      <div className="setup-download">
        <div className="setup-download-row">
          <button type="button" className="btn-ghost is-done">
            ✓ V-Archive 서열표 데이터 다운로드
          </button>
          <span className="setup-download-note">받았습니다</span>
        </div>
        <div className="setup-download-row">
          <button type="button" className="btn-ghost">
            행이봇 상수 데이터 다운로드
          </button>
        </div>
      </div>
    </Demo>
  )
}

/** 키보드 키 한 개 */
export function KeyDemo({ label }: { label: string }) {
  return (
    <Demo>
      <kbd className="info-key">{label}</kbd>
    </Demo>
  )
}

/** 버튼 하나 (btn-ghost / btn-primary) */
export function ButtonDemo({ label, primary = false }: { label: string; primary?: boolean }) {
  return (
    <Demo>
      <button type="button" className={primary ? 'btn-primary' : 'btn-ghost'}>
        {label}
      </button>
    </Demo>
  )
}

/** 성과 등록: 톱니바퀴(캡쳐 옵션) */
export function GearDemo() {
  return (
    <Demo>
      <button type="button" className="btn-icon">
        <GearIcon />
      </button>
    </Demo>
  )
}

/** 성과 등록: GEAR L · C · R 스위치 */
export function GearSwitchDemo() {
  return (
    <Demo>
      <GearSwitch gear="L" onChange={noop} />
    </Demo>
  )
}

/** HJMJ 성과: HARD JUDGEMENT 체크(켜진 모습) */
export function HardJudgementDemo() {
  return (
    <Demo>
      <label className="right-gear-check hard-judgement-check">
        <input type="checkbox" checked readOnly />
        HARD JUDGEMENT
      </label>
    </Demo>
  )
}

/** HJMJ 성과: HJ · MJ 뱃지 */
export function JudgementChipsDemo() {
  return (
    <Demo>
      <span className="app-tab-judgement">
        <JudgementChip kind="HARD" />
        <JudgementChip kind="MAX" />
      </span>
    </Demo>
  )
}

const SAMPLE_CARD: CaptureCardView = {
  id: 'info-sample',
  title: 'Voyage',
  button: '6B',
  difficulty: 'SC',
  composer: 'SOPHI',
  dlcCode: 'VE2',
  level: 6,
  floorName: '6.3',
  jacketUrl: jacketSrcForId(459),
  accuracyLabel: '99.02%',
  effectiveAccuracy: 99.02,
  comboKind: 'MaxCombo',
  capturedAt: '2026-11-29T19:28:43+09:00',
  isBest: true,
  isNewBest: false,
}

/** 성과 등록: 실제 성과 카드. sent면 V-Archive로 보낸 뒤 모습 */
export function CaptureCardDemo({ sent = false }: { sent?: boolean }) {
  return (
    <Demo width={760}>
      <CaptureCard card={{ ...SAMPLE_CARD, sent }} onAccept={noop} onReject={noop} />
    </Demo>
  )
}

/** 성과 등록: 미갱신 버튼만 */
export function UnimprovedDemo() {
  return (
    <Demo>
      <button type="button" className="btn-ghost capture-unimproved-toggle">
        미갱신 3
      </button>
    </Demo>
  )
}
