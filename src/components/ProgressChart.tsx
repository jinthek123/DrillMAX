import { memo, useId, useMemo, useState } from 'react'
import {
  CartesianGrid,
  DefaultZIndexes,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Play } from '../types'
import {
  EMPTY_Y_SCALE,
  buildYScale,
  chartAxisTick,
  chartTooltipStyle,
  formatYTick,
} from '../lib/chartScale'
import {
  buildProgressPoints,
  pointPlayId,
  type ProgressPoint,
} from '../lib/progressChartData'
import { HighestReferenceLine } from './ShortHighestMark'

interface ProgressChartProps {
  plays: Play[]
  highest: number | null
  archiveBest?: number | null
  /** DASHBOARD에서 고른 플레이 id. 그 점을 그라데이션으로 점등한다 */
  focusId?: string | null
}


function dotFill(payload?: ProgressPoint): string {
  if (!payload) return 'var(--score-dot)'
  if (payload.perfectPlay) return 'var(--pp)'
  if (payload.maxCombo) return 'var(--mc)'
  return 'var(--score-dot)'
}

function starPoints(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? outer : inner
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius])
  }
  return pts
}

function roundedPolygon(points: Array<[number, number]>, radius: number) {
  const n = points.length
  const corner = points.map((curr, i) => {
    const prev = points[(i - 1 + n) % n]
    const next = points[(i + 1) % n]
    const v1x = prev[0] - curr[0]
    const v1y = prev[1] - curr[1]
    const v2x = next[0] - curr[0]
    const v2y = next[1] - curr[1]
    const len1 = Math.hypot(v1x, v1y) || 1
    const len2 = Math.hypot(v2x, v2y) || 1
    const r = Math.min(radius, len1 / 2.2, len2 / 2.2)
    return {
      x: curr[0],
      y: curr[1],
      inX: curr[0] + (v1x / len1) * r,
      inY: curr[1] + (v1y / len1) * r,
      outX: curr[0] + (v2x / len2) * r,
      outY: curr[1] + (v2y / len2) * r,
    }
  })
  const f = (value: number) => value.toFixed(2)
  const first = corner[0]
  let d = `M${f(first.outX)} ${f(first.outY)}`
  for (let i = 1; i < n; i++) {
    const c = corner[i]
    d += `L${f(c.inX)} ${f(c.inY)}Q${f(c.x)} ${f(c.y)} ${f(c.outX)} ${f(c.outY)}`
  }
  d += `L${f(first.inX)} ${f(first.inY)}Q${f(first.x)} ${f(first.y)} ${f(first.outX)} ${f(first.outY)}Z`
  return d
}

function ChartDot({
  cx,
  cy,
  payload,
  active = false,
  best = false,
  glowId,
}: {
  cx?: number
  cy?: number
  payload?: ProgressPoint
  active?: boolean
  best?: boolean
  /** 있으면 이 점을 그라데이션 빛으로 점등한다 (gradient id 앞부분) */
  glowId?: string
}) {
  if (cx == null || cy == null || payload?.accuracy == null) return null
  if (glowId) {
    return (
      <g className="chart-focus">
        <circle className="chart-focus-halo" cx={cx} cy={cy} r={22} fill={`url(#${glowId}-halo)`} />
        <circle
          className="chart-focus-ring"
          cx={cx}
          cy={cy}
          r={12}
          fill="none"
          stroke={`url(#${glowId}-ring)`}
          strokeWidth={3}
        />
        <ChartDot cx={cx} cy={cy} payload={payload} best={best} active />
      </g>
    )
  }
  if (best) {
    const outer = active ? 12 : 9.6
    return (
      <path
        d={roundedPolygon(starPoints(cx, cy, outer, outer * 0.42), outer * 0.2)}
        fill="var(--gold)"
        stroke="none"
      />
    )
  }
  const fill = dotFill(payload)
  const r = active ? 7 : 5.5
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      fill={fill}
      stroke="var(--chart-bg)"
      strokeWidth={2}
    />
  )
}

function AxisTick({
  x,
  y,
  point,
}: {
  x: number
  y: number
  point: ProgressPoint
}) {
  return (
    <text
      x={x}
      y={y}
      dy={14}
      textAnchor="middle"
      fill={point.dayBreak ? 'var(--day-ink)' : chartAxisTick.fill}
      fontSize={12}
      fontFamily={chartAxisTick.fontFamily}
      fontWeight={point.dayBreak ? 400 : 300}
    >
      {point.label}
    </text>
  )
}

function ProgressChartInner({
  plays,
  highest,
  archiveBest,
  focusId,
}: ProgressChartProps) {
  const glowId = `focus-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  /** HR 표시 위에 마우스가 있으면 점 정보 창은 숨긴다 (HR 창과 겹치지 않게) */
  const [hrHover, setHrHover] = useState(false)
  const data = useMemo(
    () => buildProgressPoints(plays, archiveBest),
    [plays, archiveBest],
  )

  const scale = useMemo(() => {
    const values = data
      .map((d) => d.accuracy)
      .filter((v): v is number => v != null)
    if (values.length === 0) return EMPTY_Y_SCALE
    return buildYScale(
      Math.min(...values),
      Math.max(...values, highest ?? 0),
    )
  }, [data, highest])

  if (plays.length === 0) {
    return (
      <div className="chart-placeholder">
        <p>기록이 없습니다</p>
        <span>오른쪽에서 플레이를 추가하거나 로그를 붙여넣으세요</span>
      </div>
    )
  }

  return (
    <div className="chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 20, right: 36, left: 12, bottom: 20 }}
        >
          <defs>
            <radialGradient id={`${glowId}-halo`}>
              <stop offset="0%" stopColor="var(--gold)" stopOpacity={0.95} />
              <stop offset="45%" stopColor="var(--pp)" stopOpacity={0.55} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </radialGradient>
            <linearGradient id={`${glowId}-ring`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--gold)" />
              <stop offset="50%" stopColor="var(--pp)" />
              <stop offset="100%" stopColor="var(--accent)" />
            </linearGradient>
          </defs>
          <CartesianGrid
            stroke="var(--grid)"
            strokeDasharray="3 6"
            vertical={false}
          />
          <XAxis
            dataKey="axisKey"
            type="category"
            padding={{ left: 12, right: 12 }}
            interval={0}
            tick={(props) => {
              const x = Number(props.x)
              const y = Number(props.y)
              const idx =
                typeof props.index === 'number' ? props.index : -1
              const point = idx >= 0 ? data[idx] : undefined
              if (
                !Number.isFinite(x) ||
                !Number.isFinite(y) ||
                !point?.showLabel
              ) {
                return <g />
              }
              return <AxisTick x={x} y={y} point={point} />
            }}
            tickLine={false}
            axisLine={{ stroke: 'var(--axis)' }}
          />
          <YAxis
            domain={[scale.yMin, scale.yMax]}
            ticks={scale.ticks}
            tickFormatter={(v: number) => formatYTick(v, scale.fine)}
            tick={{ ...chartAxisTick, fontSize: 13 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--axis)' }}
            width={scale.fine ? 52 : 48}
          />
          <Tooltip
            contentStyle={chartTooltipStyle}
            wrapperStyle={hrHover ? { visibility: 'hidden' } : undefined}
            formatter={(value, _name, item) => {
              const point = item?.payload as ProgressPoint | undefined
              if (point?.accuracy == null) return null
              const tag = point.perfectPlay
                ? ' · PP'
                : point.maxCombo
                  ? ' · MC'
                  : ''
              return [`${Number(value).toFixed(2)}%${tag}`, 'Accuracy']
            }}
            labelFormatter={(_label, payload) => {
              const point = payload?.[0]?.payload as ProgressPoint | undefined
              if (!point?.full) return ''
              return new Date(point.full).toLocaleString('ko-KR')
            }}
          />
          {data.map((d) => (
            <ReferenceLine
              key={`v-${d.axisKey}`}
              x={d.axisKey}
              stroke="color-mix(in srgb, var(--axis) 45%, var(--bg0))"
              strokeDasharray={d.dayBreak ? undefined : '3 6'}
              strokeWidth={d.dayBreak ? 1.5 : 1}
              zIndex={DefaultZIndexes.grid}
            />
          ))}
          <Line
            type="monotone"
            dataKey="accuracy"
            stroke="var(--score-line)"
            strokeWidth={2.25}
            connectNulls
            zIndex={DefaultZIndexes.line}
            dot={(props) => {
              const point = props.payload as ProgressPoint
              return (
                <ChartDot
                  cx={props.cx}
                  cy={props.cy}
                  payload={point}
                  best={point?.hrUpdate === true}
                  glowId={focusId && point && pointPlayId(point) === focusId ? glowId : undefined}
                />
              )
            }}
            activeDot={(props) => {
              const point = props.payload as ProgressPoint
              return (
                <ChartDot
                  cx={props.cx}
                  cy={props.cy}
                  payload={point}
                  best={point?.hrUpdate === true}
                  active
                />
              )
            }}
            isAnimationActive={false}
          />
          {highest != null && (
            <HighestReferenceLine highest={highest} archiveBest={archiveBest} hover={hrHover} onHover={setHrHover} />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export const ProgressChart = memo(ProgressChartInner)
