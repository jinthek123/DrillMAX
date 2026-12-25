/**
 * INFO에 보여 줄 버튼·입력칸 예시. 스크린샷 대신 앱의 진짜 컴포넌트·CSS로 그려서
 * 화면이 바뀌어도 INFO 그림이 어긋나지 않는다. 누를 수 없게(inert) 감싼다.
 */
import { HjmjArchiveLabel } from './HjmjArchiveLabel'
import type { ReactNode } from 'react'
import { AppTabs, type AppTabId } from './AppTabs'
import { CaptureCard } from './CaptureCard'
import { GearSwitch } from './GearSwitch'
import { JudgementChip } from './JudgementChips'
import { jacketSrcForId } from '../lib/jacketSrc'
import type { CaptureCardView } from '../lib/capture'
import { RenewalAge } from './RenewalAge'
import { RecordToggle } from './RecordToggle'
import { ThemeToggle } from './ThemeToggle'
import { TrashIcon } from './TrashIcon'
import { RerollIcon } from './recommend/RecommendColumns'
import { RecordNote } from './recommend/RecordNote'
import { TagRadar } from './recommend/TagRadar'
import { TrendNote } from './recommend/TrendNote'
import { SeedSearchRow } from './recommend/SeedSearch'
import { UnregisteredNote } from './recommend/UnregisteredNote'
import { FolderAddIcon, GearIcon, IdCardIcon, PencilIcon, ScrollAddIcon, SidebarFoldIcon, UpdateIcon } from './SidebarIcons'
import { ChartBadges } from './ChartBadges'
import { FloorMark } from './FloorMark'
import { DjPromotionCard } from './DjPromotionCard'
import { PlayHistory } from './PlayHistory'
import { HOTKEY_DESC, HotkeyBind, OptionRow } from './HotkeyOptionsModal'
import type { Play } from '../types'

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
      <ThemeToggle theme="light" onChange={noop} />
      <ThemeToggle theme="dark" onChange={noop} />
    </Demo>
  )
}

/** 새 버전이 있을 때 반짝이는 업데이트 아이콘 */
export function UpdateShineDemo() {
  return (
    <Demo width={64}>
      <div className="sidebar-icon-grid is-single">
        <button type="button" className="sidebar-icon-btn update-check has-update">
          <UpdateIcon />
        </button>
      </div>
    </Demo>
  )
}

/** 사이드바 아이콘 2x2: 신분증 · 업데이트 / 차트 추가 · 톱니바퀴 (only면 그 아이콘만) */
export function SidebarIconsDemo({ only }: { only?: 'setup' | 'add' | 'update' | 'settings' }) {
  const icons = {
    setup: (
      <button type="button" className="sidebar-icon-btn">
        <IdCardIcon />
      </button>
    ),
    update: (
      <button type="button" className="sidebar-icon-btn update-check">
        <UpdateIcon />
      </button>
    ),
    add: (
      <button type="button" className="sidebar-icon-btn is-primary">
        <ScrollAddIcon />
      </button>
    ),
    settings: (
      <button type="button" className="sidebar-icon-btn">
        <GearIcon />
      </button>
    ),
  }
  if (only) {
    return (
      <Demo width={64}>
        <div className="sidebar-icon-grid is-single">{icons[only]}</div>
      </Demo>
    )
  }
  // 사이드바와 같은 배치: 신분증 · 업데이트 · 설정 / 차트 추가 · 묶음 추가
  return (
    <Demo width={260}>
      <div className="sidebar-icon-grid is-sidebar">
        {icons.setup}
        {icons.update}
        <button type="button" className="sidebar-icon-btn is-wide">
          <GearIcon />
          <span>설정</span>
        </button>
        <button type="button" className="sidebar-icon-btn is-wide is-primary">
          <ScrollAddIcon />
          <span>차트 추가</span>
        </button>
        <button type="button" className="sidebar-icon-btn is-wide">
          <FolderAddIcon />
          <span>묶음 추가</span>
        </button>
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

/** 사이드바 차트 묶음: 제목 · 접기 · 차트 수 · 묶음 풀기 + 안의 차트들 */
export function ChartGroupDemo() {
  const card = (title: string, floorName: string, level: number) => (
    <li>
      <div className="chart-item">
        <span className="chart-item-main">
          <span className="chart-item-marks">
            <ChartBadges button="8B" difficulty="SC" level={level} />
            <FloorMark floorName={floorName} />
          </span>
          <span className="chart-item-label">{title}</span>
        </span>
      </div>
    </li>
  )
  return (
    <Demo width={260}>
      <ul className="chart-list" style={{ width: '100%' }}>
        <li className="chart-group">
          <div className="chart-group-head">
            <span className="chart-group-fold">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="chart-group-name">미션곡</span>
            <span className="icon-delete chart-group-edit">
              <PencilIcon />
            </span>
            <span className="icon-delete chart-group-delete">
              <TrashIcon />
            </span>
          </div>
          <ul className="chart-group-list">
            {card('DIE IN', '16.2', 15)}
            {card('Set Me Free', '7.1', 12)}
          </ul>
        </li>
      </ul>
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

const SAMPLE_PLAYS: Play[] = [
  [97.86, '2026-12-01T20:10:00', '성공'],
  [98.12, '2026-12-02T21:02:00', '성공'],
  [99.04, '2026-12-03T22:15:00', '성공'],
  [99.31, '2026-12-04T23:40:00', '성공', true],
].map(([accuracy, at, status, maxCombo], i) => ({
  id: `demo-${i}`,
  chartId: 'demo',
  accuracy: accuracy as number,
  playedAt: new Date(at as string).toISOString(),
  status: status as Play['status'],
  maxCombo: maxCombo === true || undefined,
  source: 'log',
}))

/** DrillMAX 탭: DASHBOARD (정렬 · 요약 · 별) */
export function PlayHistoryDemo() {
  return (
    <Demo width={760}>
      <PlayHistory plays={SAMPLE_PLAYS} highest={99.31} archiveBest={97.5} />
    </Demo>
  )
}

/** 사이드바 톱니바퀴: 설정 창 (단축키 두 개 · 캡쳐 디스플레이 · GEAR) */
export function SettingsDemo() {
  return (
    <Demo width={460}>
      <div className="capture-options-list">
        <OptionRow name="성과 등록" desc={HOTKEY_DESC.capture}>
          <HotkeyBind label="Insert" listening={false} onListen={noop} onClear={noop} />
        </OptionRow>
        <OptionRow name="차트 등록 시작 · 중지" desc={HOTKEY_DESC.record}>
          <HotkeyBind label="Home" listening={false} onListen={noop} onClear={noop} />
        </OptionRow>
        <OptionRow name="캡쳐 디스플레이" desc="DXGI로 캡쳐할 모니터">
          <select className="capture-display-select" value={0} disabled>
            <option value={0}>자동 (포커스 창 → 주 모니터)</option>
          </select>
        </OptionRow>
        <OptionRow name="GEAR" desc="게임의 기어 위치 (결과 화면을 읽는 자리)">
          <GearSwitch gear="L" onChange={noop} />
        </OptionRow>
      </div>
    </Demo>
  )
}

/** 행이봇: 최근 폼을 반영했을 때 추천 목록 위 알림 */
export function FormNoteDemo() {
  return (
    <Demo width={560}>
      <TrendNote form={{ average: 99.2, gap: 0.53, spread: 0.22, count: 5 }} rise={null} shift={1} />
    </Demo>
  )
}

/** 행이봇: 비슷한 층의 최근 갱신을 반영했을 때의 알림과 카드의 내 기록 줄 */
export function RecordTrendDemo() {
  return (
    <Demo width={560}>
      <TrendNote form={null} rise={{ count: 24, before: 95.25, after: 96.4 }} shift={1} />
      <RecordNote record={{ score: 93.37, ageDays: 92, expected: 94.98, shortfall: 0.32 }} />
      <RecordNote record={{ score: null, ageDays: null, expected: 94.98, shortfall: null }} />
      <RecordNote record={{ score: 98.75, ageDays: 20, expected: 96.67, shortfall: -0.6 }} />
    </Demo>
  )
}

/** 행이봇: 등록하지 않은 곡까지 찾는 검색창과 결과 한 줄 */
export function SeedSearchDemo() {
  return (
    <Demo width={560}>
      <div className="seed-search-demo">
        <label className="field">
          <input type="search" value="nightmare" readOnly />
        </label>
        <ul className="seed-search-list">
          <SeedSearchRow
            button="4B"
            song={{
              title: 81,
              name: 'Nightmare',
              composer: 'M2U',
              dlcCode: '',
              patterns: { '4B': { NM: { level: 9 }, HD: { level: 12 }, SC: { level: 15 } } },
            }}
            onPick={noop}
          />
        </ul>
      </div>
    </Demo>
  )
}

/** 행이봇: 등록하지 않은 곡을 골랐을 때 주의 문구 */
export function UnregisteredNoteDemo() {
  return (
    <Demo width={560}>
      <UnregisteredNote />
    </Demo>
  )
}

/** 행이봇: 상수 방사형 그래프 (왼쪽 가운데 곡, 오른쪽 추천곡: 같은 상수는 청록색) */
export function TagRadarDemo() {
  const seed = [
    { name: '폭타', score: 3 },
    { name: '동치', score: 2 },
    { name: '드르륵', score: 2 },
    { name: '트릴', score: 2 },
    { name: '연타', score: 1 },
  ]
  const pick = [
    { name: '폭타', score: 3 },
    { name: '드르륵', score: 2 },
    { name: '트릴', score: 1 },
    { name: '롱잡', score: 1 },
  ]
  return (
    <Demo width={600}>
      <div className="tag-radar-demo">
        <TagRadar button="4B" tags={seed} />
        <TagRadar button="4B" tags={pick} seedTags={seed} compact />
      </div>
    </Demo>
  )
}

/** 행이봇 추천: 칸(층) 계단 · 추천곡 점수 막대 · 폼 · 쉬는곡 한 장 그림 */
export function RecommendAlgorithmDemo() {
  const PICK = '#1d9e75'
  const REST = '#e0625d'
  const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`
  const steps: Array<{ label: string; kind: 'pick' | 'seed' | 'gap' | 'rest' }> = [
    { label: '+3칸', kind: 'pick' },
    { label: '+2칸', kind: 'pick' },
    { label: '+1칸', kind: 'pick' },
    { label: '가운데 곡 (예: 13.2)', kind: 'seed' },
    { label: '−1칸', kind: 'pick' },
    { label: '−2칸', kind: 'pick' },
    { label: '−3칸', kind: 'pick' },
    { label: '−4칸', kind: 'gap' },
    { label: '−5칸 · 쉬는곡 3곡', kind: 'rest' },
    { label: '그 아래 층 · 쉬는곡 2곡', kind: 'rest' },
  ]
  const bars: Array<{ label: string; worth: number; mine?: boolean }> = [
    { label: '상수 3 같이 가짐 (개당)', worth: 2 },
    { label: '같은 패턴 주제', worth: 0.9 },
    { label: 'DJ CLASS 오를 곡', worth: 0.6, mine: true },
    { label: '태그가 비슷함 (최대)', worth: 0.45 },
    { label: '예상보다 낮은 곡 (최대)', worth: 0.6, mine: true },
    { label: '층이 1칸 멀어질 때마다', worth: -1 },
  ]
  const text = { fill: 'var(--ink)', fontSize: 12 } as const
  const muted = { fill: 'var(--muted)', fontSize: 12 } as const
  return (
    <Demo width={680}>
      <svg viewBox="0 0 680 476" width={680} style={{ display: 'block', maxWidth: '100%', height: 'auto' }}>
        {steps.map((step, i) => {
          const y = 40 + i * 38
          const color = step.kind === 'pick' ? PICK : step.kind === 'rest' ? REST : null
          return (
            <g key={step.label}>
              <rect
                x={20}
                y={y}
                width={210}
                height={32}
                rx={6}
                style={{
                  fill: color ? tint(color, 16) : 'var(--panel)',
                  stroke: step.kind === 'seed' ? 'var(--accent)' : color ?? 'var(--border)',
                  strokeWidth: step.kind === 'seed' ? 2 : 1,
                }}
              />
              <text
                x={125}
                y={y + 16}
                textAnchor="middle"
                dominantBaseline="central"
                style={step.kind === 'seed' ? { ...text, fontWeight: 400 } : step.kind === 'gap' ? muted : text}
              >
                {step.label}
              </text>
            </g>
          )
        })}
        <text x={260} y={52} dominantBaseline="central" style={{ ...text, fontSize: 14, fontWeight: 400 }}>
          추천곡 점수 (초록 칸 안의 곡을 줄 세움)
        </text>
        {bars.map((bar, i) => {
          const y = 84 + i * 36
          const w = Math.abs(bar.worth) * 70
          return (
            <g key={bar.label}>
              <text x={260} y={y} dominantBaseline="central" style={text}>
                {bar.label}
                {bar.mine ? ' *' : ''}
              </text>
              <rect x={440} y={y - 8} width={w} height={16} rx={3} style={{ fill: bar.worth < 0 ? 'var(--muted)' : PICK }} />
              <text x={446 + w} y={y} dominantBaseline="central" style={muted}>
                {bar.worth > 0 ? `+${bar.worth}` : `−${Math.abs(bar.worth)}`}
              </text>
            </g>
          )
        })}
        <rect x={260} y={300} width={400} height={56} rx={10} style={{ fill: 'var(--panel)', stroke: 'var(--border)' }} />
        <text x={276} y={319} dominantBaseline="central" style={{ ...text, fontSize: 13, fontWeight: 400 }}>
          최근 폼 (LAST 5 · STD) · 최근 60일 갱신 *
        </text>
        <text x={276} y={340} dominantBaseline="central" style={muted}>
          좋으면 기준을 1칸 위로, 폼이 나쁘면 1칸 아래로
        </text>
        <rect x={260} y={370} width={400} height={64} rx={10} style={{ fill: tint(REST, 12), stroke: REST }} />
        <text x={276} y={390} dominantBaseline="central" style={{ ...text, fontSize: 13, fontWeight: 400 }}>
          쉬는곡
        </text>
        <text x={276} y={412} dominantBaseline="central" style={muted}>
          연타 · 따닥 센 곡은 빼고, 예상만큼 친 편한 곡 → 안 친 곡 순
        </text>
        <text x={20} y={458} dominantBaseline="central" style={muted}>
          막대 길이 = 그 곡을 몇 칸만큼 가깝게 쳐 주는지 · * V-ARCHIVE 연동했을 때만
        </text>
      </svg>
    </Demo>
  )
}

/** 행이봇 추천곡 점수 식 */
export function RecommendScoreDemo() {
  const rows: Array<[string, string, string]> = [
    ['상수 3 공유', '× 2', '두 곡 모두 상수 3인 태그 수'],
    ['같은 패턴 주제', '× 0.9', '드르륵 · 동치 · 폭타 등 (최대 1개)'],
    ['DJ POWER 가산', '× 0.6', '더 얻을 DJ POWER ÷ 후보 중 최대 (0~1)'],
    ['예상보다 낮음', '× 0.4~0.6', '(예상 − 내 정확도) ÷ (100% − 예상) (0~1), 묵을수록 크게'],
    ['방금 갱신', '− 0.5', '3일 안에 갱신한 곡'],
    ['태그 유사도', '× 0.45', '행이봇 상수 코사인 유사도 (0~1)'],
    ['층 거리', '−', '|칸 차이 − 추이 보정(+1 · 0 · −1)|'],
  ]
  return (
    <Demo width={560}>
      <div className="recommend-score-demo">
        <p className="recommend-score-formula">점수 = 아래 가산의 합 − 층 거리 → 높은 순 5곡</p>
        <table>
          <tbody>
            {rows.map(([name, weight, note]) => (
              <tr key={name}>
                <th>{name}</th>
                <td className="is-weight">{weight}</td>
                <td>{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Demo>
  )
}

/** 행이봇: 하판 · 맥저 차트를 골랐을 때 */
export function HjmjUnsupportedDemo() {
  return (
    <Demo width={520}>
      <div className="recommend-unassigned">
        <p>HARD JUDGEMENT, MAX JUDGEMENT는 행이봇 x DrillMAX 기능을 지원하지 않습니다.</p>
      </div>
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

/** 탭 줄의 차트 등록 버튼: 꺼짐 · 등록 중 */
export function RecordCompactDemo() {
  return (
    <Demo>
      <div style={{ display: 'flex', gap: 12 }}>
        <RecordToggle compact recording={false} onRecordingChange={noop} />
        <RecordToggle compact recording onRecordingChange={noop} />
      </div>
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
      <AppTabs active={active} onChange={noop} recording={false} onRecordingChange={noop} />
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

/** 사이드바 톱니바퀴(설정) 안 GEAR L · C · R 스위치 */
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
        <JudgementChip kind="HD" />
        <JudgementChip kind="MX" />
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
  renewal: { label: 'DAY +38', isNew: false },
}

/** 성과 등록: 실제 성과 카드. sent면 V-Archive로 보낸 뒤, judged면 하판 카드 */
export function CaptureCardDemo({ sent = false, judged = false }: { sent?: boolean; judged?: boolean }) {
  const card: CaptureCardView = judged
    ? { ...SAMPLE_CARD, id: 'info-judged', judge: 'HD', comboKind: null, accuracyLabel: '98.50%', gainLabel: '▲0.50%' }
    : { ...SAMPLE_CARD, sent }
  return (
    <Demo width={760}>
      <CaptureCard card={card} onAccept={noop} onReject={noop} />
    </Demo>
  )
}

/** 사이드바 접기 버튼: 펴진 모양 · 접힌 모양 */
export function SidebarFoldDemo() {
  return (
    <Demo>
      <div style={{ display: 'flex', gap: 16, paddingLeft: 8 }}>
        <span className="sidebar-fold"><SidebarFoldIcon open /></span>
        <span className="sidebar-fold"><SidebarFoldIcon open={false} /></span>
      </div>
    </Demo>
  )
}

/** DrillMAX 탭: 마지막 기록일 · 갱신일부터 지난 날 (늘 3일 전 · 12일 전으로 그린다) */
export function RenewalAgeDemo() {
  const daysAgo = (days: number) => {
    const d = new Date()
    d.setDate(d.getDate() - days)
    return d.toISOString()
  }
  return (
    <Demo>
      <div className="main-badges" style={{ margin: 0 }}>
        <ChartBadges button="6B" difficulty="SC" level={6} />
        <RenewalAge playedAt={daysAgo(3)} renewedAt={daysAgo(12)} />
      </div>
    </Demo>
  )
}

/** 성과 카드의 갱신 뱃지: 며칠째 갱신인지 · 첫 기록 */
export function RenewalDemo() {
  const cards: CaptureCardView[] = [
    SAMPLE_CARD,
    { ...SAMPLE_CARD, id: 'info-new', gainLabel: undefined, renewal: { label: 'NEW!', isNew: true } },
  ]
  return (
    <Demo width={760}>
      <div style={{ display: 'grid', gap: 12 }}>
        {cards.map((card) => (
          <CaptureCard key={card.id} card={card} onAccept={noop} onReject={noop} />
        ))}
      </div>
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
