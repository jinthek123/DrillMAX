import { useEffect, useRef, useState } from 'react'
import type { ElixirRecommendation, TagChip } from '../../lib/elixirRecommend'
import { jacketPathForChart } from '../../lib/jacketSrc'
import type { Chart } from '../../types'
import { Hang2botIcon } from '../Hang2botLogo'
import { SeedFaceMeta, SongTitle } from './RecommendColumns'
import { TagRadar } from './TagRadar'

const SWIPE_THRESHOLD = 48

type Place = 'far-left' | 'left' | 'center' | 'right' | 'far-right'

function placeOf(delta: number): Place | null {
  if (delta === 0) return 'center'
  if (delta === -1) return 'left'
  if (delta === 1) return 'right'
  if (delta === -2) return 'far-left'
  if (delta === 2) return 'far-right'
  return null
}

function circularDelta(itemIndex: number, index: number, length: number) {
  let delta = itemIndex - index
  if (delta > length / 2) delta -= length
  if (delta < -length / 2) delta += length
  return delta
}

function jacketFor(chart: Chart): string | undefined {
  return jacketPathForChart(chart)
}

function SeedCard({
  chart,
  place,
  jump,
  tags,
  floorName,
  level,
  titleJacket,
  onChoose,
}: {
  chart: Chart
  place: Place
  /** 한 번에 두 칸 이상 옮겨진 카드(끝↔처음): 가로질러 미끄러지지 않고 제자리에서 나타난다 */
  jump: boolean
  tags: TagChip[]
  floorName: string
  level?: number
  titleJacket?: string
  onChoose?: () => void
}) {
  const body = (
    <>
      <div className="seed-face-copy">
        {place === 'center' && (
          <p className="eyebrow">
            <Hang2botIcon />x <span className="wordmark">DrillMAX</span>
          </p>
        )}
        <SongTitle as="h1" title={chart.title} titleJacket={titleJacket} />
        {place === 'center' && (
          <SeedFaceMeta
            button={chart.button}
            pattern={chart.difficulty}
            level={level}
            floorName={floorName}
          />
        )}
      </div>
      {place === 'center' && tags.length > 0 && <TagRadar button={chart.button} tags={tags} />}
    </>
  )
  return (
    <div className={`seed-orbit${jump ? ' is-jump' : ''}`} data-place={place}>
      {place === 'center' ? (
        <article className="seed-face">{body}</article>
      ) : (
        <button type="button" className="seed-face" onClick={onChoose}>
          {body}
        </button>
      )}
    </div>
  )
}

export function SeedCarousel({
  charts,
  index,
  recommendation,
  onSelect,
}: {
  charts: Chart[]
  index: number
  recommendation: ElixirRecommendation | null
  onSelect: (id: string) => void
}) {
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dragOrigin = useRef<number | null>(null)
  const suppressClick = useRef(false)
  const chart = charts[index]
  // 카드별 직전 위치. 두 칸 이상 바뀐 카드를 찾는 데 쓴다.
  const lastDelta = useRef(new Map<string, number>())
  const deltas = charts.map((_, itemIndex) => circularDelta(itemIndex, index, charts.length))
  useEffect(() => {
    const next = new Map<string, number>()
    charts.forEach((item, i) => next.set(item.id, deltas[i]))
    lastDelta.current = next
  })

  function go(nextIndex: number) {
    if (charts.length < 2) return
    const wrapped = ((nextIndex % charts.length) + charts.length) % charts.length
    const next = charts[wrapped]
    if (!next || next.id === chart?.id) return
    onSelect(next.id)
  }

  return (
    <div className="seed-carousel">
      <button
        type="button"
        className="seed-nav"
        aria-label="이전 곡"
        disabled={charts.length < 2}
        onClick={() => go(index - 1)}
      >
        ‹‹
      </button>
      <div
        className={`seed-stage${dragging ? ' is-dragging' : ''}`}
        style={{ ['--drag' as string]: `${dragX}px` }}
        tabIndex={charts.length > 1 ? 0 : -1}
        aria-label="곡 넘기기 (← → 키)"
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault()
            go(index - 1)
          } else if (event.key === 'ArrowRight') {
            event.preventDefault()
            go(index + 1)
          }
        }}
        onPointerDown={(event) => {
          dragOrigin.current = event.clientX
          setDragging(true)
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          if (dragOrigin.current == null) return
          setDragX(event.clientX - dragOrigin.current)
        }}
        onPointerUp={(event) => {
          if (dragOrigin.current == null) return
          const delta = event.clientX - dragOrigin.current
          dragOrigin.current = null
          suppressClick.current = Math.abs(delta) > 6
          setDragging(false)
          setDragX(0)
          if (delta <= -SWIPE_THRESHOLD) go(index + 1)
          else if (delta >= SWIPE_THRESHOLD) go(index - 1)
        }}
        onPointerCancel={() => {
          dragOrigin.current = null
          setDragging(false)
          setDragX(0)
        }}
      >
        {charts.map((item, itemIndex) => {
          const delta = deltas[itemIndex]
          const place = placeOf(delta)
          if (!place) return null
          const before = lastDelta.current.get(item.id)
          const jump = before != null && Math.abs(before - delta) > 1
          const active = place === 'center' ? recommendation : null
          return (
            <SeedCard
              key={item.id}
              chart={item}
              place={place}
              jump={jump}
              tags={active?.tags ?? []}
              floorName={active?.floorName ?? ''}
              level={active?.level}
              titleJacket={active?.titleJacket ?? jacketFor(item)}
              onChoose={
                place === 'left' || place === 'right'
                  ? () => {
                      if (suppressClick.current) return
                      onSelect(item.id)
                    }
                  : undefined
              }
            />
          )
        })}
      </div>
      <button
        type="button"
        className="seed-nav"
        aria-label="다음 곡"
        disabled={charts.length < 2}
        onClick={() => go(index + 1)}
      >
        ››
      </button>
    </div>
  )
}
