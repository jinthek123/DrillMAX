import { ReferenceLine } from 'recharts'

interface MarkProps {
  x1?: number
  y1?: number
  x2?: number
  y2?: number
  stroke?: string
  strokeWidth?: number | string
}

/** 좌측 짧은 선 + HR (선 위에 두어 그래프에 안 가림). 마우스를 올리면 최고 기록을 띄운다. */
function ShortHighestMark({
  x1,
  x2,
  y1,
  stroke = 'var(--record)',
  strokeWidth = 2,
  highest,
  archiveBest,
  hover,
  onHover,
}: MarkProps & HighestProps) {
  if (
    x1 == null ||
    x2 == null ||
    y1 == null ||
    !Number.isFinite(x1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y1)
  ) {
    return <g />
  }

  const left = Math.min(x1, x2)
  const xEnd = left + 28
  // 점수 선과 겹치지 않게 문구는 선 위(상단이면 아래)
  const labelY = y1 >= 16 ? y1 - 10 : y1 + 12
  const top = Math.min(y1, labelY) - 10

  return (
    <g className="highest-mark">
      <line
        x1={left}
        y1={y1}
        x2={xEnd}
        y2={y1}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        pointerEvents="none"
      />
      <text
        x={xEnd + 5}
        y={labelY}
        fill={stroke}
        fontSize={11}
        fontFamily="var(--font)"
        fontWeight={700}
        dominantBaseline="middle"
        pointerEvents="none"
      >
        HR
      </text>
      {/* 선 · HR 글자를 덮는 투명한 칸 */}
      <rect
        className="highest-mark-hit"
        x={left - 4}
        y={top}
        width={xEnd - left + 28}
        height={Math.max(y1, labelY) + 8 - top}
        fill="transparent"
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
      />
      {hover && (
        <foreignObject x={xEnd + 28} y={top - 4} width={220} height={60} pointerEvents="none">
          <div className="highest-mark-tip">
            <b className="mono">HR {highest.toFixed(2)}%</b>
            {archiveBest != null && <span className="mono">V-ARCHIVE {archiveBest.toFixed(2)}%</span>}
          </div>
        </foreignObject>
      )}
    </g>
  )
}

interface HighestProps {
  highest: number
  archiveBest?: number | null
  /** 마우스가 HR 표시 위에 있는지 (그래프가 들고 있다: 점 정보 창을 숨기려고) */
  hover: boolean
  onHover: (hover: boolean) => void
}

/** 짧은 HR 기준선 (단일 곡 / 전체 성과 공통) */
export function HighestReferenceLine({ highest, archiveBest, hover, onHover }: HighestProps) {
  return (
    <ReferenceLine
      y={highest}
      stroke="var(--record)"
      strokeWidth={2}
      ifOverflow="extendDomain"
      shape={(props: MarkProps) => (
        <ShortHighestMark {...props} highest={highest} archiveBest={archiveBest} hover={hover} onHover={onHover} />
      )}
    />
  )
}
