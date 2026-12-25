import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Chart, Play } from '../types'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { useFitSongTitle } from '../hooks/useFitSongTitle'
import { confirmDelete } from '../lib/confirmDelete'
import { jacketSrcForChart } from '../lib/jacketSrc'
import { formatChartLabel } from '../lib/parseLog'
import { displaySongTitle } from '../lib/songCatalog'
import { ChartBadges } from './ChartBadges'
import { FloorOrJudgement } from './JudgementChips'
import { ProgressChart } from './ProgressChart'
import { RenewalAge } from './RenewalAge'
import { PlayHistory } from './PlayHistory'
import { WorkspaceToolbar } from './WorkspaceToolbar'

interface PlayPanelProps {
  /** 위쪽 집계 · 곡 검색 (예전 전체 성과 탭에서 옮겨 옴) */
  summary?: ReactNode
  chart: Chart | null
  plays: Play[]
  highest: number | null
  /** 마지막 기록일 · 갱신일 (ISO). 모르면 null */
  dates: { playedAt: string | null; renewedAt: string | null } | null
  onAddPlay: (accuracy: number, playedAt: string, maxCombo: boolean) => void
  onDeletePlay: (id: string) => void
  onOpenImport: () => void
  onExport: () => void
  onImportJson: (file: File) => void
  level?: number
  floorName?: string
}

function nowLocalInput(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function JsonRestoreButton({ onImportJson }: { onImportJson: (file: File) => void }) {
  return (
    <label className="btn-ghost file-btn">
      기록 가져오기
      <input
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) onImportJson(file)
          e.target.value = ''
        }}
      />
    </label>
  )
}

export function PlayPanel({
  chart,
  plays,
  highest,
  dates,
  onAddPlay,
  onDeletePlay,
  onOpenImport,
  onExport,
  onImportJson,
  level,
  floorName,
  summary,
}: PlayPanelProps) {
  const [accuracy, setAccuracy] = useState('')
  const [playedAt, setPlayedAt] = useState(nowLocalInput)
  const [maxCombo, setMaxCombo] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  /** DASHBOARD에서 고른 플레이: 그래프의 그 점을 점등한다 */
  const [focusId, setFocusId] = useState<string | null>(null)
  const chartRef = useRef<HTMLElement>(null)
  // 다른 차트로 바꾸면 점등을 끈다
  useEffect(() => setFocusId(null), [chart?.id])
  function focusPlay(id: string) {
    setFocusId(id)
    chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const { confirm, notice, dialog } = useConfirmDialog()
  const { titleRef, nameRef } = useFitSongTitle(chart ? displaySongTitle(chart) : '')

  async function confirmDeletePlay(playId: string) {
    if (deletingId) return
    setDeletingId(playId)
    try {
      await confirmDelete(confirm, notice, () => onDeletePlay(playId))
    } finally {
      setDeletingId(null)
    }
  }

  if (!chart) {
    return (
      <main className="main empty-main">
        {summary}
        <div className="empty-hero">
          <div className="empty-hero-top">
            <h1 className="wordmark">DrillMAX</h1>
          </div>
          <p>
            차트 등록 시작을 켜 두면 게임에서 캡쳐 단축키(기본 Insert)로 읽은 결과가 [미갱신] 플레이까지 그래프에
            자동으로 기록됩니다.
          </p>
          <div className="empty-actions">
            <button type="button" className="btn-primary" onClick={onOpenImport}>
              로그 붙여넣기
            </button>
            <button type="button" className="btn-ghost" onClick={onExport}>
              데이터 폴더
            </button>
          </div>
        </div>
      </main>
    )
  }

  const jacket = jacketSrcForChart(chart)

  return (
    <>
      <main className="main">
        {summary}
        {/* 곡 제목과 그래프를 한 카드에 */}
        <div className="play-card">
          <header className="main-head play-head">
            <div>
              <div className="main-badges">
                <ChartBadges button={chart.button} difficulty={chart.difficulty} level={level} />
                <FloorOrJudgement chart={chart} floorName={floorName} />
                {dates && <RenewalAge {...dates} />}
              </div>
              <h1 className="song-title" ref={titleRef}>
                {jacket ? <img className="song-jacket" src={jacket} alt="" loading="lazy" decoding="async" /> : null}
                <span ref={nameRef}>{displaySongTitle(chart)}</span>
              </h1>
            </div>
            <WorkspaceToolbar
              onOpenImport={onOpenImport}
              onExport={onExport}
              extra={<JsonRestoreButton onImportJson={onImportJson} />}
            />
          </header>

          <section className="chart-section" aria-label="Accuracy" ref={chartRef}>
            <div className="chart-legend">
              <span className="legend-score">모든 기록</span>
              <span className="legend-record">HR</span>
            </div>
            <ProgressChart plays={plays} highest={highest} archiveBest={chart.archiveBest} focusId={focusId} />
          </section>
        </div>

        <section className="entry-section">
          <h2>플레이 추가</h2>
          <form
            className="entry-form"
            onSubmit={(e) => {
              e.preventDefault()
              const n = Number.parseFloat(accuracy)
              if (Number.isNaN(n)) return
              const iso = new Date(playedAt).toISOString()
              onAddPlay(n, iso, maxCombo)
              setAccuracy('')
              setMaxCombo(false)
              setPlayedAt(nowLocalInput())
            }}
          >
            <label className="field">
              <span>정확도 %</span>
              <input
                className="mono"
                inputMode="decimal"
                placeholder="99.92"
                value={accuracy}
                onChange={(e) => setAccuracy(e.target.value)}
                required
                step="0.01"
                min="0"
                max="100"
              />
            </label>
            <label className="field">
              <span>시각</span>
              <input
                className="mono"
                type="datetime-local"
                step="1"
                value={playedAt}
                onChange={(e) => setPlayedAt(e.target.value)}
                required
              />
            </label>
            <label className="check-field">
              <input type="checkbox" checked={maxCombo} onChange={(e) => setMaxCombo(e.target.checked)} />
              Max Combo
            </label>
            <button type="submit" className="btn-primary">
              기록
            </button>
          </form>
        </section>

        <PlayHistory
          plays={plays}
          highest={highest}
          archiveBest={chart.archiveBest}
          deletingId={deletingId}
          onDelete={(id) => void confirmDeletePlay(id)}
          focusId={focusId}
          onFocus={focusPlay}
        />
        <p className="sr-only">{formatChartLabel(chart.button, chart.difficulty, chart.title)}</p>
      </main>
      {dialog}
    </>
  )
}
