import { useMemo, useState } from 'react'
import type { AppData, ButtonMode } from '../types'
import { buildChartOverview, summarizeOverview, type ButtonFilter } from '../lib/overviewStats'
import { chartLevel, displaySongTitle, type SongIndex } from '../lib/songCatalog'
import { ChartBadges } from './ChartBadges'

const BUTTONS: ButtonFilter[] = ['ALL', '4B', '5B', '6B', '8B']
const MAX_RESULTS = 8

interface RecordSummaryProps {
  data: AppData
  songIndex: SongIndex
  onSelect: (chartId: string) => void
}

/**
 * DrillMAX 탭(단일 곡 기록) 위쪽: 버튼별 집계(Charts · Stars · PP · MC · 99.90% · 99.00%)와 곡 검색.
 * 예전 전체 성과 탭에서 옮겨 왔다. 집계는 노말 차트만 센다 (하판 · 맥저는 성과 등록의 HJMJ 성과 보관함).
 */
export function RecordSummary({ data, songIndex, onSelect }: RecordSummaryProps) {
  const [button, setButton] = useState<ButtonFilter>('ALL')
  const [query, setQuery] = useState('')

  const rows = useMemo(() => buildChartOverview(data), [data])
  const inButton = useMemo(
    () => rows.filter((r) => button === 'ALL' || r.chart.button === (button as ButtonMode)),
    [rows, button],
  )
  const summary = useMemo(() => summarizeOverview(inButton.filter((r) => !r.chart.judge)), [inButton])

  const q = query.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!q) return []
    return inButton
      .filter((r) => r.chart.title.toLowerCase().includes(q))
      .sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0))
      .slice(0, MAX_RESULTS)
  }, [inButton, q])

  return (
    <section className="record-summary" aria-label="내 기록 요약">
      <div className="record-summary-bar">
        <div className="overview-filters">
          {BUTTONS.map((b) => (
            <button
              key={b}
              type="button"
              className={`filter-chip${button === b ? ' active' : ''}`}
              data-button={b === 'ALL' ? undefined : b}
              onClick={() => setButton(b)}
            >
              {b === 'ALL' ? '전체' : b}
            </button>
          ))}
        </div>
        <div className="record-search">
          <label className="field">
            <span className="sr-only">곡 검색</span>
            <input
              type="search"
              placeholder="곡 제목으로 찾기"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matches[0]) {
                  onSelect(matches[0].chart.id)
                  setQuery('')
                }
                if (e.key === 'Escape') setQuery('')
              }}
            />
          </label>
          {q ? (
            <div className="record-search-results" role="listbox">
              {matches.length === 0 ? (
                <p className="record-search-empty">맞는 곡이 없습니다.</p>
              ) : (
                matches.map((r) => (
                  <button
                    key={r.chart.id}
                    type="button"
                    role="option"
                    aria-selected={false}
                    className="record-search-item"
                    onClick={() => {
                      onSelect(r.chart.id)
                      setQuery('')
                    }}
                  >
                    <ChartBadges
                      button={r.chart.button}
                      difficulty={r.chart.difficulty}
                      level={chartLevel(songIndex, r.chart)}
                    />
                    <span className="record-search-title" title={r.chart.title}>
                      {displaySongTitle(r.chart, songIndex)}
                    </span>
                    <span className="record-search-count mono">{r.playCount}회</span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
      </div>
      <div className="overview-kpis">
        <div className="overview-kpi" title="기록이 있는 차트 수">
          <span className="score-label">Charts</span>
          <span className="score-value mono">{summary.chartCount}</span>
        </div>
        <div className="overview-kpi accent-star" title="그래프의 별(★) 수: 그때 최고 기록을 갱신한 플레이">
          <span className="score-label">Stars</span>
          <span className="score-value mono">{summary.starCount}</span>
        </div>
        <div className="overview-kpi accent-pp" title="PERFECT PLAY(100%) 플레이 수">
          <span className="score-label">PP</span>
          <span className="score-value mono">{summary.ppCount}</span>
        </div>
        <div className="overview-kpi accent-mc" title="MAX COMBO 플레이 수">
          <span className="score-label">MC</span>
          <span className="score-value mono">{summary.mcCount}</span>
        </div>
        <div className="overview-kpi accent-999" title="정확도 99.90% 이상 플레이 수">
          <span className="score-label">99.90%</span>
          <span className="score-value mono">{summary.acc999Count}</span>
        </div>
        <div className="overview-kpi accent-998" title="정확도 99.00% 이상 플레이 수">
          <span className="score-label">99.00%</span>
          <span className="score-value mono">{summary.acc990Count}</span>
        </div>
      </div>
    </section>
  )
}
