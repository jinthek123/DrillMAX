import { Fragment, type ReactNode } from 'react'
import { Hang2botIcon } from './Hang2botLogo'
import { RecordToggle } from './RecordToggle'

export type AppTabId =
  | 'chart'
  | 'capture'
  | 'ai'
  | 'info'
  /** 최근 패치 내역 (CHANGELOG.md) */
  | 'changelog'

const TABS: { id: AppTabId; label: string }[] = [
  { id: 'chart', label: 'DrillMAX' },
  { id: 'capture', label: '성과 등록' },
  { id: 'ai', label: '행이봇 x DrillMAX' },
  { id: 'info', label: 'INFO' },
  { id: 'changelog', label: 'CHANGELOG' },
]

interface AppTabsProps {
  active: AppTabId
  onChange: (id: AppTabId) => void
  /** 탭 앞에 둘 것 (접은 사이드바의 펴기 버튼) */
  lead?: ReactNode
  /** INFO 왼쪽: 사이드바의 차트 등록 버튼과 같은 버튼 (접어도 보이게) */
  recording: boolean
  onRecordingChange: (recording: boolean) => void
}

export function AppTabs({ active, onChange, lead, recording, onRecordingChange }: AppTabsProps) {
  return (
    <nav className="app-tabs" aria-label="주요 탭">
      {lead}
      {TABS.map((tab) => (
        <Fragment key={tab.id}>
          {tab.id === 'info' && (
            <RecordToggle compact recording={recording} onRecordingChange={onRecordingChange} />
          )}
          <button
            type="button"
            className={`app-tab${active === tab.id ? ' active' : ''}`}
            onClick={() => onChange(tab.id)}
          >
            {tab.id === 'ai' ? (
              // 행이봇: 다크 모드는 청록 글자, 라이트 모드에서만 청록 버튼. 뒤 글자와 가운데를 맞춘다
              <span className="app-tab-ai">
                <span className="hang2bot-chip">
                  <Hang2botIcon />
                  행이봇
                </span>
                <span className="app-tab-sub">
                  x <span className="wordmark">DrillMAX</span>
                </span>
              </span>
            ) : tab.id === 'chart' ? (
              <span className="app-tab-brand wordmark">{tab.label}</span>
            ) : (
              tab.label
            )}
          </button>
        </Fragment>
      ))}
    </nav>
  )
}
