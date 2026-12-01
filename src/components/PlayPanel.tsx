import { useState } from 'react'
import type { Chart, Play } from '../types'
import { isPerfectPlay } from '../types'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { useFitSongTitle } from '../hooks/useFitSongTitle'
import { confirmDelete } from '../lib/confirmDelete'
import { jacketSrcForChart } from '../lib/jacketSrc'
import { formatChartLabel, formatDateTime } from '../lib/parseLog'
import { ChartBadges } from './ChartBadges'
import { FloorOrJudgement } from './JudgementChips'
import { ProgressChart } from './ProgressChart'
import { RecordToggle } from './RecordToggle'
import { TrashIcon } from './TrashIcon'
import { WorkspaceToolbar } from './WorkspaceToolbar'

interface PlayPanelProps {
  chart: Chart | null
  plays: Play[]
  highest: number | null
  latestPlay: Play | null
  onAddPlay: (
    accuracy: number,
    playedAt: string,
    maxCombo: boolean,
  ) => void
  onDeletePlay: (id: string) => void
  onOpenImport: () => void
  onExport: () => void
  onImportJson: (file: File) => void
  level?: number
  floorName?: string
  recording: boolean
  onRecordingChange: (recording: boolean) => void
}

function nowLocalInput(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function JsonRestoreButton({ onImportJson }: { onImportJson: (file: File) => void }) {
  return (
    <label className="btn-ghost file-btn">
      복원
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
  latestPlay,
  onAddPlay,
  onDeletePlay,
  onOpenImport,
  onExport,
  onImportJson,
  level,
  floorName,
  recording,
  onRecordingChange,
}: PlayPanelProps) {
  const [accuracy, setAccuracy] = useState('')
  const [playedAt, setPlayedAt] = useState(nowLocalInput)
  const [maxCombo, setMaxCombo] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()
  const { titleRef, nameRef } = useFitSongTitle(chart?.title ?? '')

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
        <div className="empty-hero">
          <div className="empty-hero-top">
            <h1>DrillMAX</h1>
            <RecordToggle
              recording={recording}
              onRecordingChange={onRecordingChange}
            />
          </div>
          <p>
            등록 시작을 켜 두면 게임에서 Insert로 읽은 결과가
            [미갱신] 플레이까지 그래프에 자동으로 기록됩니다.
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
        <header className="main-head play-head">
          <div>
            <div className="main-badges">
              <ChartBadges
                button={chart.button}
                difficulty={chart.difficulty}
                level={level}
              />
              <FloorOrJudgement chart={chart} floorName={floorName} />
            </div>
            <h1 className="song-title" ref={titleRef}>
              {jacket ? <img className="song-jacket" src={jacket} alt="" loading="lazy" decoding="async" /> : null}
              <span ref={nameRef}>{chart.title}</span>
            </h1>
            <div className="scoreboard">
              <div className="score-card record">
                <span className="score-label">HR</span>
                <span className="score-value mono">
                  {highest != null ? `${highest.toFixed(2)}%` : '—'}
                </span>
                {chart.archiveBest != null && (
                  <span className="score-sub">
                    archive {chart.archiveBest.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className="score-card current">
                <span className="score-label">Current</span>
                <span className="score-value mono">
                  {latestPlay != null
                    ? `${latestPlay.accuracy.toFixed(2)}%`
                    : '—'}
                </span>
                {latestPlay?.status && (
                  <span className="score-sub">[{latestPlay.status}]</span>
                )}
              </div>
            </div>
          </div>
          <WorkspaceToolbar
            onOpenImport={onOpenImport}
            onExport={onExport}
            recording={recording}
            onRecordingChange={onRecordingChange}
            extra={<JsonRestoreButton onImportJson={onImportJson} />}
          />
        </header>

        <section className="chart-section" aria-label="Accuracy">
          <div className="chart-legend">
            <span className="legend-score">모든 기록</span>
            <span className="legend-record">HR</span>
          </div>
          <ProgressChart
            plays={plays}
            highest={highest}
            archiveBest={chart.archiveBest}
          />
        </section>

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
              <input
                type="checkbox"
                checked={maxCombo}
                onChange={(e) => setMaxCombo(e.target.checked)}
              />
              Max Combo
            </label>
            <button type="submit" className="btn-primary">
              기록
            </button>
          </form>
        </section>

        <section className="history-section">
          <h2>기록 목록</h2>
          {plays.length === 0 ? (
            <p className="muted">아직 없습니다.</p>
          ) : (
            <ul className="history-list">
              {[...plays].reverse().map((p) => {
                const pp = isPerfectPlay(p.accuracy, p.maxCombo)
                const mc = !pp && !!p.maxCombo
                return (
                  <li key={p.id}>
                    <span className="mono time">{formatDateTime(p.playedAt)}</span>
                    <span
                      className={`mono acc${pp ? ' pp' : mc ? ' mc' : ''}`}
                    >
                      {p.accuracy.toFixed(2)}%
                    </span>
                    {p.source === 'log' && (
                      <span className="badge soft">log</span>
                    )}
                    {p.source === 'live' && (
                      <span className="badge soft">live</span>
                    )}
                    {p.status === '미갱신' && (
                      <span className="badge soft">미갱신</span>
                    )}
                    {highest === p.accuracy && (
                      <span className="badge record">best</span>
                    )}
                    {pp && <span className="badge pp">PP</span>}
                    {mc && <span className="badge mc">MC</span>}
                    <button
                      type="button"
                      className="icon-delete"
                      aria-label="삭제"
                      title="이 기록 삭제"
                      disabled={deletingId != null}
                      onClick={() => {
                        void confirmDeletePlay(p.id)
                      }}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="sr-only">
            {formatChartLabel(chart.button, chart.difficulty, chart.title)}
          </p>
        </section>
      </main>
      {dialog}
    </>
  )
}
