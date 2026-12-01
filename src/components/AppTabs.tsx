import { JudgementChip } from './JudgementChips'
import { Hang2botIcon } from './Hang2botLogo'
import { Hang2botName } from './Hang2botName'

export type AppTabId =
  | 'overview'
  | 'chart'
  | 'capture'
  | 'ai'
  | 'info'
  /** HJMJ 성과: 하판 · 맥저 성과 (일반 성과 등록과 따로) */
  | 'judgement'

const TABS: { id: AppTabId; label: string }[] = [
  { id: 'overview', label: '전체 성과' },
  { id: 'chart', label: '단일 곡 기록' },
  { id: 'capture', label: '일반 성과 등록' },
  { id: 'judgement', label: 'HJMJ 성과' },
  { id: 'ai', label: '행이봇 x DrillMAX' },
  { id: 'info', label: 'INFO' },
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
            <>
              <Hang2botIcon />
              <Hang2botName />
              {' x DrillMAX'}
            </>
          ) : tab.id === 'judgement' ? (
            <span className="app-tab-judgement">
              <JudgementChip kind="HARD" />
              <JudgementChip kind="MAX" />
              성과
            </span>
          ) : (
            tab.label
          )}
        </button>
      ))}
    </nav>
  )
}
