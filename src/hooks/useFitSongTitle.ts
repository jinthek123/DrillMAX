import { useLayoutEffect, useRef } from 'react'

const TITLE_FONT_MIN_PX = 20

/** 곡 제목이 자켓+배지 폭을 넘치면 글자 크기를 줄이고, 가장 작게 해도 넘치면 두 줄로 넘긴다. */
export function useFitSongTitle(label: string) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const nameRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const title = titleRef.current
    const name = nameRef.current
    if (!title || !name) return

    const fit = () => {
      name.style.fontSize = ''
      name.style.whiteSpace = ''
      const base = Number.parseFloat(getComputedStyle(title).fontSize)
      if (!Number.isFinite(base)) return
      const jacket = title.querySelector<HTMLElement>('.song-jacket')
      const gap = Number.parseFloat(getComputedStyle(title).columnGap) || 0
      const available =
        title.clientWidth - (jacket?.offsetWidth ?? 0) - (jacket ? gap : 0)
      if (available <= 0 || name.scrollWidth <= available + 1) return
      const fitted = Math.floor((base * available) / name.scrollWidth)
      name.style.fontSize = `${Math.max(TITLE_FONT_MIN_PX, fitted)}px`
      // 가장 작은 글자로도 한 줄에 안 들어가면 (좁은 창 · 아주 긴 제목) 줄을 넘긴다
      if (fitted < TITLE_FONT_MIN_PX) name.style.whiteSpace = 'normal'
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(title)
    return () => observer.disconnect()
  }, [label])

  return { titleRef, nameRef }
}
