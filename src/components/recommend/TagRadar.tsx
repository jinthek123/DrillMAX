import type { TagChip } from '../../lib/elixirRecommend'

/** 버튼별 축 순서 (12시부터 시계 방향). 행이봇 사이트의 방사형 그래프와 같다. */
const AXES: Record<string, string[]> = {
  '4B': ['연타', '능지/사이드', '롱잡', '따닥', '동치', '드르륵', '트릴', '폭타'],
  '5B': ['연타', '변속', '롱잡', '따닥', '동치', '드르륵', '레이저 / 가변', '트릴', '폭타'],
  '6B': ['연타', '롱잡', '겹계/데님', '따닥', '동치', '계단', '드르륵', '트릴', '폭타'],
  '8B': ['연타', '변속', '능지', '롱잡', '동치', '트리거 복합', '순간발광', '트릴', '키파트 지력'],
}

/** 행이봇 상수는 1~3. 데이터에 섞인 더 큰 값은 바깥 원까지만 그린다. */
const MAX_SCORE = 3
const WIDTH = 310
const HEIGHT = 190
const RADIUS = 66
/** 추천 카드용: 작게 그려도 글자가 읽히게 원을 줄이고 글자를 키운다 (.tag-radar.is-compact) */
const COMPACT_RADIUS = 52
const DOT_RADIUS = 3
/** 별은 같은 반지름이면 원보다 훨씬 작아 보여, 원보다 조금 더 눈에 띄는 크기로 그린다 */
const STAR_RADIUS = DOT_RADIUS * 2

/** 꼭짓점이 위로 향한 오각별 */
function starPoints(cx: number, cy: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? STAR_RADIUS : STAR_RADIUS * 0.382
    const angle = (i / 10) * Math.PI * 2
    return `${(cx + r * Math.sin(angle)).toFixed(2)},${(cy - r * Math.cos(angle)).toFixed(2)}`
  }).join(' ')
}

/** 한 곡의 행이봇 상수를 방사형 그래프로 그린다. 상수가 없는 축은 0(가운데)이다. */
export function TagRadar({
  button,
  tags,
  seedTags,
  compact = false,
}: {
  button: string
  tags: TagChip[]
  /** 가운데 곡의 상수. 주면 이름과 값이 모두 같은 상수를 행이봇 청록색 별과 숫자로 표시한다 */
  seedTags?: TagChip[]
  /** 추천 카드용 작은 그래프. 숫자만 두고, 그 방향에 마우스를 올리면 이름이 나온다 */
  compact?: boolean
}) {
  const radius = compact ? COMPACT_RADIUS : RADIUS
  const seedScores = new Map(seedTags?.map((tag) => [tag.name, tag.score]))
  const scores = new Map(tags.map((tag) => [tag.name, tag.score]))
  const base = AXES[button] ?? []
  // 사이트 축에 없는 상수(8B 계단 · 데님 등)는 그 곡에 있을 때만 뒤에 축을 더한다
  const names = [...base, ...tags.map((tag) => tag.name).filter((name) => !base.includes(name))]

  const axes = names.map((name, i) => {
    const angle = (i / names.length) * Math.PI * 2
    const sin = Math.sin(angle)
    const cos = Math.cos(angle)
    const at = (r: number) => ({ x: WIDTH / 2 + r * sin, y: HEIGHT / 2 - r * cos })
    // 마우스를 올릴 부채꼴 (이 축의 좌우 절반씩, 숫자 자리까지)
    const half = Math.PI / names.length
    const hitAt = (a: number) =>
      `${(WIDTH / 2 + (radius + 24) * Math.sin(a)).toFixed(1)},${(HEIGHT / 2 - (radius + 24) * Math.cos(a)).toFixed(1)}`
    const score = scores.get(name) ?? 0
    return {
      name,
      score,
      match: score > 0 && seedScores.get(name) === score,
      hit: `${WIDTH / 2},${HEIGHT / 2} ${hitAt(angle - half)} ${hitAt(angle)} ${hitAt(angle + half)}`,
      end: at(radius),
      label: at(radius + 9),
      point: at((Math.min(score, MAX_SCORE) / MAX_SCORE) * radius),
      anchor: Math.abs(sin) < 0.01 ? 'middle' : sin > 0 ? 'start' : 'end',
    } as const
  })

  return (
    <svg
      className={`tag-radar${compact ? ' is-compact' : ''}`}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`행이봇 상수: ${tags
        .map((tag) => `${tag.name} ${tag.score}${seedScores.get(tag.name) === tag.score ? ' (일치)' : ''}`)
        .join(', ')}`}
    >
      {[1, 2, 3].map((score) => (
        <circle
          key={score}
          className="tag-radar-ring"
          cx={WIDTH / 2}
          cy={HEIGHT / 2}
          r={(score / MAX_SCORE) * radius}
        />
      ))}
      {axes.map(({ name, end }) => (
        <line key={name} className="tag-radar-axis" x1={WIDTH / 2} y1={HEIGHT / 2} x2={end.x} y2={end.y} />
      ))}
      <polygon
        className="tag-radar-shape"
        points={axes.map(({ point }) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')}
      />
      {axes.map(({ name, score, match, hit, point, label, anchor }) => (
        <g key={name} className={match ? 'is-match' : undefined}>
          {compact ? <polygon className="tag-radar-hit" points={hit} /> : null}
          {match ? (
            <polygon className="tag-radar-star" points={starPoints(point.x, point.y)} />
          ) : score > 0 ? (
            <circle className="tag-radar-dot" cx={point.x} cy={point.y} r={DOT_RADIUS} />
          ) : null}
          <text
            className={`tag-radar-label${score > 0 ? '' : ' is-zero'}`}
            x={label.x}
            y={label.y}
            textAnchor={anchor}
            dominantBaseline="central"
          >
            <tspan className="tag-radar-name">{name} </tspan>
            {score > 0 || compact ? (
              <tspan className={`tag-radar-score${score > 0 ? '' : ' is-zero'}`}>{score}</tspan>
            ) : null}
          </text>
        </g>
      ))}
    </svg>
  )
}
