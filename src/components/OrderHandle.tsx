import type { ButtonHTMLAttributes, Ref } from 'react'

/** 6점 손잡이 모양 (카드 · 묶음 제목 공용) */
export function GripIcon() {
  return (
    <svg className="order-grip" viewBox="0 0 14 18" aria-hidden>
      {[0, 1, 2].flatMap((row) =>
        [0, 1].map((col) => (
          <circle key={`${row}-${col}`} cx={3 + col * 6} cy={3 + row * 6} r="1.45" fill="currentColor" />
        )),
      )}
    </svg>
  )
}

interface OrderHandleProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 끌기 라이브러리의 activator ref */
  handleRef?: Ref<HTMLButtonElement>
}

/** 카드 왼쪽 끌기 손잡이. 끌기 이벤트(listeners · attributes)는 그대로 넘겨 받는다 */
export function OrderHandle({ handleRef, ...rest }: OrderHandleProps) {
  return (
    <button
      type="button"
      className="order-handle"
      aria-label="순서 변경"
      title="끌어서 순서 변경"
      onClick={(event) => event.preventDefault()}
      {...rest}
      ref={handleRef}
    >
      <GripIcon />
    </button>
  )
}
