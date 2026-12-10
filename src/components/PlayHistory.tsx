import { useMemo, useState } from 'react'
import { isPerfectPlay, type Play } from '../types'
import { round2 } from '../lib/math'
import { starPlayIds } from '../lib/progressChartData'
import { formatGap, recentForm } from '../lib/recentForm'
import { TrashIcon } from './TrashIcon'
import { TrendBadge } from './TrendBadge'

/** 정렬: 같은 차트 안에서는 V-ARCHIVE rating이 정확도와 같은 순서라 rating 순 = 정확도 순 */
type PlayHistorySort = 'recent' | 'oldest' | 'high' | 'low'

const SORTS: PlayHistorySort[] = ['recent', 'oldest', 'high', 'low']

/** 칸 이름을 누르면 바꾸는 정렬: 이미 그 칸 정렬이면 방향만 뒤집는다 */
const COLUMN_SORTS = {
  rating: { first: 'high', second: 'low' },
  time: { first: 'recent', second: 'oldest' },
} as const satisfies Record<string, { first: PlayHistorySort; second: PlayHistorySort }>
type SortColumn = keyof typeof COLUMN_SORTS

const SORT_KEY = 'drillmax-play-history-sort-v1'

function loadSort(): PlayHistorySort {
  try {
    const saved = localStorage.getItem(SORT_KEY)
    if (SORTS.includes(saved as PlayHistorySort)) return saved as PlayHistorySort
  } catch {
    /* 저장소를 못 써도 기본 정렬 */
  }
  return 'recent'
}

function saveSort(sort: PlayHistorySort) {
  try {
    localStorage.setItem(SORT_KEY, sort)
  } catch {
    /* 다음 실행에 기본 정렬로 돌아갈 뿐 */
  }
}

/** 연속으로 오르거나 내리면 화살표를 보이는 횟수 */
const TREND_MIN = 3

/**
 * 플레이마다 흐름: 바로 앞 플레이보다 오른(내린) 것이 3번 이상 이어진 플레이면 'up'('down').
 * 같은 점수가 나오면 거기서 끊긴다. 키는 플레이 id.
 */
function playTrends(plays: Array<Pick<Play, 'id' | 'accuracy'>>): Map<string, 'up' | 'down'> {
  const out = new Map<string, 'up' | 'down'>()
  let up = 0
  let down = 0
  for (let i = 1; i < plays.length; i++) {
    const diff = plays[i].accuracy - plays[i - 1].accuracy
    up = diff > 0 ? up + 1 : 0
    down = diff < 0 ? down + 1 : 0
    if (up >= TREND_MIN) out.set(plays[i].id, 'up')
    else if (down >= TREND_MIN) out.set(plays[i].id, 'down')
  }
  return out
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** HR 차 색: HR과 같으면 금색 HR, 0.15 이하 빨강(가까움), 1.00 이상 파랑(멀다) */
function diffTone(diff: number | null): string {
  if (diff == null) return ''
  if (diff === 0) return ' is-hr'
  const gap = Math.abs(diff)
  return gap >= 1 ? ' is-far' : gap <= 0.15 ? ' is-near' : ''
}

/** 시간순 플레이 → DASHBOARD (예전 기록 목록). 정렬 · 요약 · 그래프 별(★) · HR과의 차이 · 정확도 막대. */
export function PlayHistory({
  plays,
  highest,
  archiveBest,
  deletingId,
  onDelete,
  focusId,
  onFocus,
}: {
  /** 시간순 (오래된 것부터) */
  plays: Play[]
  highest: number | null
  archiveBest?: number | null
  deletingId?: string | null
  onDelete?: (id: string) => void
  /** 지금 그래프에서 점등한 플레이 */
  focusId?: string | null
  /** 카드를 누르면: 그 플레이를 그래프에서 점등 */
  onFocus?: (id: string) => void
}) {
  const [sort, setSort] = useState<PlayHistorySort>(loadSort)
  const sortBy = (column: SortColumn) => {
    const { first, second } = COLUMN_SORTS[column]
    const next = sort === first ? second : first
    setSort(next)
    saveSort(next)
  }
  /** 칸 이름 정렬 버튼: 지금 정렬 중인 칸은 방향 화살표(↓·↑), 아닌 칸은 ↕ */
  const sortHeader = (column: SortColumn, label: string) => {
    const { first, second } = COLUMN_SORTS[column]
    const active = sort === first || sort === second
    const desc = sort === first
    return (
      <button
        type="button"
        className={`play-history-sort${active ? ' is-active' : ''}`}
        aria-sort={active ? (desc ? 'descending' : 'ascending') : undefined}
        title={
          column === 'rating'
            ? 'Rating 순으로 정렬 (다시 누르면 반대로). 같은 차트에서는 rating이 정확도와 같은 순서입니다'
            : '시간 순으로 정렬 (다시 누르면 반대로)'
        }
        onClick={() => sortBy(column)}
      >
        {label}
        <span className="play-history-sort-arrow" aria-hidden="true">
          {active ? (desc ? '↓' : '↑') : '↕'}
        </span>
      </button>
    )
  }

  // 그래프 별(★)과 같은 기준: 그 플레이가 당시 최고 기록을 갱신했는지
  const stars = useMemo(() => starPlayIds(plays, archiveBest), [plays, archiveBest])

  const trends = useMemo(() => playTrends(plays), [plays])
  const form = useMemo(() => recentForm(plays), [plays])

  const rows = useMemo(() => {
    const list = plays.map((play, order) => ({ play, order }))
    switch (sort) {
      case 'recent':
        return list.reverse()
      case 'oldest':
        return list
      case 'high':
        return list.sort((a, b) => b.play.accuracy - a.play.accuracy || b.order - a.order)
      case 'low':
        return list.sort((a, b) => a.play.accuracy - b.play.accuracy || b.order - a.order)
    }
  }, [plays, sort])

  const stats = useMemo(() => {
    if (plays.length === 0) return null
    const accs = plays.map((p) => p.accuracy)
    const min = Math.min(...accs)
    const max = Math.max(...accs)
    return {
      average: accs.reduce((a, b) => a + b, 0) / accs.length,
      best: max,
      // 막대: 가장 낮은 기록 = 0, HR = 100 (HR을 모르면 가장 높은 기록)
      floor: min,
      top: Math.max(highest ?? max, max),
    }
  }, [plays, highest])

  return (
    <section className="history-section play-history">
      <div className="play-history-head">
        <h2>DASHBOARD</h2>
      </div>

      {stats ? (
        <div className="play-history-stats">
          <span title="플레이 수">
            COUNT <b className="mono">{plays.length}</b>
          </span>
          <span title="평균 정확도">
            AVG. <b className="mono">{stats.average.toFixed(2)}%</b>
          </span>
          <span title="최고 기록 (V-ARCHIVE 기록 포함)">
            HR <b className="mono">{(highest ?? stats.best).toFixed(2)}%</b>
          </span>
          <span title="최고 기록을 갱신한 플레이 수 (그래프 별)">
            Stars <b className="mono play-history-star">★ {stars.size}</b>
          </span>
          {form ? (
            <>
              <span
                title={
                  form.gap == null
                    ? `최근 ${form.count}판 평균 (그 이전 판이 3판보다 적어 비교하지 않습니다)`
                    : `최근 ${form.count}판 평균과 그 이전 판 평균의 차`
                }
              >
                LAST {form.count} <b className="mono">{form.average.toFixed(2)}%</b>
                {form.gap != null ? (
                  <b className={`mono play-history-gap${form.gap >= 0.005 ? ' is-up' : form.gap <= -0.005 ? ' is-down' : ''}`}>
                    {formatGap(form.gap)}
                  </b>
                ) : null}
              </span>
              <span title={`최근 ${form.count}판 점수의 흔들림 (표본 표준편차). 작을수록 안정적입니다`}>
                STD <b className="mono">±{form.spread.toFixed(2)}</b>
              </span>
            </>
          ) : null}
        </div>
      ) : null}

      {rows.length === 0 || !stats ? (
        <p className="muted">아직 없습니다.</p>
      ) : (
        <ol className="play-history-list">
          {/* 칸 이름 (카드와 같은 칸 배치). Rating · 시간은 누르면 정렬 */}
          <li className="play-history-row play-history-index">
            <span className="play-history-rank">#</span>
            {sortHeader('rating', 'Rating')}
            {sortHeader('time', '시간')}
            <span title="HR과의 차이">HR 차</span>
            <span title="그때 최고 기록을 갱신한 플레이 (그래프 별)">★</span>
            <span>PP · MC</span>
            <span title="최근 흐름: 3번 이상 연속 상승 ↗ · 하락 ↘">FORM</span>
          </li>
          {rows.map(({ play: p }, index) => {
            const pp = isPerfectPlay(p.accuracy, p.maxCombo)
            const mc = !pp && !!p.maxCombo
            const star = stars.has(p.id)
            const diff = highest != null ? round2(p.accuracy - highest) : null
            const trend = trends.get(p.id)
            const span = stats.top - stats.floor
            const fill = span > 0 ? Math.max(0, Math.min(100, ((p.accuracy - stats.floor) / span) * 100)) : 100
            const d = new Date(p.playedAt)
            const tone = pp ? ' pp' : mc ? ' mc' : ''
            return (
              <li
                key={p.id}
                className={`play-history-row${diff === 0 ? ' is-hr' : ''}${onFocus ? ' is-clickable' : ''}`}
                tabIndex={onFocus ? 0 : undefined}
                aria-current={focusId === p.id || undefined}
                title={onFocus ? '그래프에서 이 기록 보기' : undefined}
                onClick={onFocus ? () => onFocus(p.id) : undefined}
                onKeyDown={
                  onFocus
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onFocus(p.id)
                        }
                      }
                    : undefined
                }
              >
                {/* 순서: index · rating(정확도) · 시간 · HR과의 차 · ★ · PP/MC · 상승/하락 */}
                <span className="play-history-rank mono">{index + 1}</span>
                <div className="play-history-score">
                  <span className={`play-history-acc mono${tone}`}>{p.accuracy.toFixed(2)}%</span>
                  <span className="play-history-bar" aria-hidden="true">
                    <span className={`play-history-fill${tone}`} style={{ width: `${fill}%` }} />
                  </span>
                </div>
                <span className="play-history-when mono">
                  {/* 좁은 칸에서는 연도 · 초를 숨긴다 (CSS) */}
                  <span>
                    <span className="ph-year">{d.getFullYear()}.</span>
                    {`${pad(d.getMonth() + 1)}.${pad(d.getDate())}`}
                  </span>
                  <span className="play-history-time">
                    {`${pad(d.getHours())}:${pad(d.getMinutes())}`}
                    <span className="ph-sec">:{pad(d.getSeconds())}</span>
                  </span>
                </span>
                <span className={`play-history-diff mono${diffTone(diff)}`} title="HR과의 차이">
                  {diff == null ? '' : diff === 0 ? 'HR' : Math.abs(diff).toFixed(2)}
                </span>
                <span className="play-history-mark" title={star ? '이 플레이로 최고 기록 갱신 (그래프 별)' : undefined}>
                  {star ? <span className="badge star">★</span> : null}
                </span>
                <span className="play-history-tags">
                  {pp && <span className="badge pp">PP</span>}
                  {mc && <span className="badge mc">MC</span>}
                </span>
                <span
                  className="play-history-trend"
                  title={trend ? (trend === 'up' ? '3번 이상 연속 상승' : '3번 이상 연속 하락') : undefined}
                >
                  {trend ? <TrendBadge dir={trend} /> : null}
                </span>
                {onDelete ? (
                  <button
                    type="button"
                    className="icon-delete"
                    aria-label="삭제"
                    title="이 기록 삭제"
                    disabled={deletingId != null}
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(p.id)
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <TrashIcon />
                  </button>
                ) : null}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
