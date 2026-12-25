/** 앱에서 쓰는 별은 모두 이 모양이다 (16×16 칸, 가운데 8,8). 색은 글자색(currentColor)을 따른다 */
export function StarPath() {
  return (
    <path
      d="M8 1.2 10.1 5.6 14.9 6.2 11.4 9.5 12.3 14.3 8 12 3.7 14.3 4.6 9.5 1.1 6.2 5.9 5.6Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  )
}

/** 그래프(svg) 안의 별. (x, y)가 가운데, scale 1이면 폭 약 14 */
export function StarMark({ x, y, scale, className }: { x: number; y: number; scale: number; className: string }) {
  return (
    <g className={className} transform={`translate(${x} ${y}) scale(${scale}) translate(-8 -8)`}>
      <StarPath />
    </g>
  )
}

/** 글 · 뱃지 안의 별. 크기는 글자 크기를 따른다 */
export function StarIcon() {
  return (
    <svg className="star-icon" viewBox="0 0 16 16" aria-hidden="true">
      <StarPath />
    </svg>
  )
}
