import { useId, type ReactNode } from 'react'
import type { ThemeMode } from '../lib/settings'

interface ThemeToggleProps {
  theme: ThemeMode
  onChange: (theme: ThemeMode) => void
}

/** 앞머리 아래 얼굴(물결 앞머리선 · 둥근 턱). 머리는 이 자리에서 틈을 두고 잘린다. */
const FACE =
  'M7.2 12.2q1.5-1 2.7.2 1.1-1.3 2.1-.2 1-1.1 2.1.2 1.2-1.2 2.7-.2c.5 2 .4 4.2-.7 5.8-1.1 1.6-2.5 2.3-4.1 2.3s-3-.7-4.1-2.3c-1.1-1.6-1.2-3.8-.7-5.8Z'
const STAR_PIN = 'M17.8 2.9l.95 1.95 2.15.3-1.55 1.5.37 2.13-1.92-1-1.92 1 .37-2.13-1.55-1.5 2.15-.3Z'

/** 얼굴(눈 구멍 포함) + 틈을 두고 얼굴을 감싸는 머리. `hair`는 머리 실루엣들, `cut`은 머리에서 더 비울 자리(별 핀 둘레). */
function Head({ hair, eyes, cut, extra }: { hair: ReactNode; eyes: string; cut?: string; extra?: ReactNode }) {
  // useId 값의 `:` 등은 url(#…) 참조를 깨뜨릴 수 있어 뺀다
  const mask = `head-${useId().replace(/[^\w-]/g, '')}`
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <mask id={mask}>
        <rect width="24" height="24" fill="#fff" />
        <path d={FACE} fill="#000" stroke="#000" strokeWidth="1.7" strokeLinejoin="round" />
        {cut && <path d={cut} fill="#000" stroke="#000" strokeWidth="2.2" strokeLinejoin="round" />}
      </mask>
      <g mask={`url(#${mask})`} fill="currentColor">
        {hair}
      </g>
      <path fill="currentColor" fillRule="evenodd" d={`${FACE} ${eyes}`} />
      {extra}
    </svg>
  )
}

/** 라이트 모드: 로페 픽토그램. 턱까지 오는 단발 + 오른쪽 위 별 머리핀 (로페 그림들의 공통 특징). */
function RopeIcon() {
  return (
    <Head
      cut={STAR_PIN}
      eyes="M9 15.4a1 1.3 0 1 0 2 0a1 1.3 0 1 0-2 0Z M13 15.4a1 1.3 0 1 0 2 0a1 1.3 0 1 0-2 0Z"
      hair={<path d="M3.8 18.8C3.2 11 5.6 4.6 12 4.6s8.8 6.4 8.2 14.2Z" />}
      extra={<path fill="currentColor" d={STAR_PIN} />}
    />
  )
}

/** 다크 모드: 행이 픽토그램. 바보털 + 짧은 머리 + 턱 옆으로 뻗은 양갈래 + 동그란 눈. */
function HangiIcon() {
  return (
    <Head
      eyes="M8.85 15.3a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0Z M12.75 15.3a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0Z"
      hair={
        <>
          <path d="M5 15.8a7.6 7.6 0 1 1 14 0Z" />
          <path d="M5.4 14.6c-2.2.5-3.4 2.9-3 5.6 1.2-1.4 2.6-2.1 4.2-2.2Z" />
          <path d="M18.6 14.6c2.2.5 3.4 2.9 3 5.6-1.2-1.4-2.6-2.1-4.2-2.2Z" />
          <path fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" d="M11.8 5.5C10.7 3 13.1 1.7 14.6 3.1" />
        </>
      }
    />
  )
}

/** 로페(라이트)·행이(다크) 픽토그램 스위치. 지금 모드 쪽 아이콘이 동그라미 안에 들어간다. */
export function ThemeToggle({ theme, onChange }: ThemeToggleProps) {
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="다크 모드"
      className={`theme-toggle${dark ? ' is-dark' : ''}`}
      onClick={() => onChange(dark ? 'light' : 'dark')}
      title={dark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'}
    >
      <span className="theme-toggle-knob" aria-hidden="true" />
      <span className="theme-toggle-icon is-sun">
        <RopeIcon />
      </span>
      <span className="theme-toggle-icon is-moon">
        <HangiIcon />
      </span>
    </button>
  )
}
