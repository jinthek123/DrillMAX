import { useLayoutEffect, useRef } from 'react'

const TITLE_FONT_MIN_PX = 20

/** 곡 제목이 자켓+배지 폭을 넘치면 글자 크기를 줄인다. */
export function useFitSongTitle(label: string) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const nameRef = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const title = titleRef.current
    const name = nameRef.current
    if (!title || !name) return

    const fit = () => {
      name.style.fontSize = ''
      const base = Number.parseFloat(getComputedStyle(title).fontSize)
      if (!Number.isFinite(base)) return
      const jacket = title.querySelector<HTMLElement>('.song-jacket')
      const gap = Number.parseFloat(getComputedStyle(title).columnGap) || 0
      const available =
        title.clientWidth - (jacket?.offsetWidth ?? 0) - (jacket ? gap : 0)
      if (available <= 0 || name.scrollWidth <= available + 1) return
      const size = Math.max(
        TITLE_FONT_MIN_PX,
        Math.floor((base * available) / name.scrollWidth),
      )
      name.style.fontSize = `${size}px`
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(title)
    return () => observer.disconnect()
  }, [label])

  return { titleRef, nameRef }
}
