/**
 * INFO에 보여 줄 버튼·입력칸 예시. 스크린샷 대신 앱의 진짜 컴포넌트·CSS로 그려서
 * 화면이 바뀌어도 INFO 그림이 어긋나지 않는다. 누를 수 없게(inert) 감싼다.
 */
import { HjmjArchiveLabel } from './HjmjArchiveLabel'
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
import { IdCardIcon, ScrollAddIcon, UpdateIcon } from './SidebarIcons'
import { ChartBadges } from './ChartBadges'
import { FloorMark } from './FloorMark'
import { DjPromotionCard } from './DjPromotionCard'

const noop = () => {}

/** 예시 한 칸: 누르거나 탭으로 들어갈 수 없다 */
export function Demo({ children, width }: { children: ReactNode; width?: number }) {
  return (
    <div className="info-demo" inert aria-hidden="true" style={width ? { width } : undefined}>
      {children}
    </div>
  )
}

/** 곡 자켓 한 장 (CHANGELOG의 새 곡 소개) */
export function JacketDemo({ titleId }: { titleId: number }) {
  return (
    <Demo>
      <img className="info-jacket" src={jacketSrcForId(titleId)} alt="" />
    </Demo>
  )
}

export function ThemeDemo() {
  return (
    <Demo>
      <ThemeToggle theme="dark" onChange={noop} />
    </Demo>
  )
}

/** 사이드바 아이콘 한 줄 (only면 그 아이콘만) */
export function SidebarIconsDemo({ only }: { only?: 'setup' | 'add' | 'update' }) {
  return (
    <Demo width={only ? 64 : 236}>
      <div className="sidebar-icon-row">
        {(!only || only === 'setup') && (
          <button type="button" className="sidebar-icon-btn">
            <IdCardIcon />
          </button>
        )}
        {(!only || only === 'add') && (
          <button type="button" className="sidebar-icon-btn is-primary">
            <ScrollAddIcon />
          </button>
        )}
        {(!only || only === 'update') && (
          <button type="button" className="sidebar-icon-btn update-check">
            <UpdateIcon />
          </button>
        )}
      </div>
    </Demo>
  )
}

/** 왼쪽 목록 차트 한 칸: 버튼 · 난이도 · 층 뱃지 + 곡 이름 */
export function ChartItemDemo() {
  return (
    <Demo width={236}>
      <div className="chart-item">
        <span className="chart-item-main">
          <span className="chart-item-marks">
            <ChartBadges button="8B" difficulty="SC" level={15} />
            <FloorMark floorName="16.2" />
          </span>
          <span className="chart-item-label">DIE IN</span>
        </span>
      </div>
    </Demo>
  )
}

/** 처음 시작: V-ARCHIVE 연동 설정 (API 토큰 + account.txt) */
export function SetupDemo() {
  return (
    <Demo width={420}>
      <div className="info-setup-demo">
        <strong>V-ARCHIVE 연동 설정</strong>
        <span className="info-setup-link">https://v-archive.net/mypage 에서 확인할 수 있습니다.</span>
        <label className="field">
          <span>Open API 조회 토큰</span>
          <input type="password" value="token-sample" readOnly />
        </label>
        <div className="capture-options-card">
          <div className="capture-options-row">
            <div className="account-txt-status">
              <div className="hotkey-name">V-ARCHIVE account.txt</div>
              <div className="account-txt-meta">
                <span className="account-txt-badge">등록됨</span>
              </div>
            </div>
            <button type="button" className="btn-ghost">
              다시 등록
            </button>
          </div>
        </div>
      </div>
    </Demo>
  )
}

export function KpiDemo() {
  const items: [string, string, string][] = [
    ['Charts', '11', ''],
    ['Stars', '24', ' accent-star'],
    ['PP', '0', ' accent-pp'],
    ['MC', '10', ' accent-mc'],
    ['99.90%', '0', ' accent-999'],
    ['99.00%', '12', ' accent-998'],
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
        <input type="search" placeholder="곡 제목으로 찾기" readOnly />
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
export function ButtonDemo({ label, primary = false }: { label: ReactNode; primary?: boolean }) {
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

/** 성과 등록: 톱니바퀴 안 GEAR L · C · R 스위치 */
export function GearSwitchDemo() {
  return (
    <Demo width={420}>
      <div className="capture-options-card">
        <div className="capture-options-row">
          <div>
            <div className="hotkey-name">GEAR</div>
            <div className="hotkey-desc">게임의 기어 위치 (결과 화면을 읽는 자리)</div>
          </div>
          <GearSwitch gear="L" onChange={noop} />
        </div>
      </div>
    </Demo>
  )
}

/** 성과 등록: 가운데 버튼 줄 */
export function CaptureToolbarDemo() {
  return (
    <Demo>
      <div className="capture-register-buttons">
        <button type="button" className="btn-ghost capture-unimproved-toggle">
          미갱신 3
        </button>
        <button type="button" className="btn-ghost">
          이미지로 저장
        </button>
        <button type="button" className="btn-ghost capture-unimproved-toggle">
          <HjmjArchiveLabel count={2} />
        </button>
        <button type="button" className="btn-primary">
          V-Archive 송신
        </button>
      </div>
    </Demo>
  )
}

/** 데이터 폴더: 뒤로가기 · 폴더 선택 */
export function BackupDemo() {
  return (
    <Demo width={460}>
      <div className="backup-path-row">
        <input className="mono" readOnly value={String.raw`D:\DrillMAX\data`} />
        <button type="button" className="btn-ghost">
          ← 뒤로가기
        </button>
        <button type="button" className="btn-ghost">
          폴더 선택
        </button>
      </div>
    </Demo>
  )
}

/** 성과 등록: DJ CLASS 승급 축하 카드 */
export function PromotionDemo() {
  return (
    <Demo width={560}>
      <DjPromotionCard
        event={{ id: 'info-promo', at: '', items: [{ button: '4B', from: 'SHOWSTOPPER I', to: 'BEAT MAESTRO IV' }] }}
        onClose={noop}
      />
    </Demo>
  )
}

/** 층 뱃지 */
export function FloorDemo() {
  return (
    <Demo>
      <FloorMark floorName="14.3" />
    </Demo>
  )
}

/** HJ · MJ 뱃지 (BEST · MC 뱃지와 같은 모양) */
export function JudgementChipsDemo() {
  return (
    <Demo>
      <span className="info-chip-row">
        <JudgementChip kind="HARD" />
        <JudgementChip kind="MAX" />
        <span className="badge mc">MC</span>
        <span className="badge pp">PP</span>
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
  gainLabel: '▲0.24%',
}

/** 성과 등록: 실제 성과 카드. sent면 V-Archive로 보낸 뒤, judged면 하판 카드 */
export function CaptureCardDemo({ sent = false, judged = false }: { sent?: boolean; judged?: boolean }) {
  const card: CaptureCardView = judged
    ? { ...SAMPLE_CARD, id: 'info-judged', judgement: 'HARD', comboKind: null, accuracyLabel: '98.50%', gainLabel: '▲0.50%' }
    : { ...SAMPLE_CARD, sent }
  return (
    <Demo width={760}>
      <CaptureCard card={card} onAccept={noop} onReject={noop} />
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
