import { Hang2botIcon } from './Hang2botLogo'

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
}

export function AppTabs({ active, onChange }: AppTabsProps) {
  return (
    <nav className="app-tabs" aria-label="주요 탭">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          type="button"
          className={`app-tab${tab.id === 'info' ? ' app-tab-end' : ''}${
            active === tab.id ? ' active' : ''
          }`}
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
      ))}
    </nav>
  )
}
