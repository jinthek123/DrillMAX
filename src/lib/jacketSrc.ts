import { activeSongIndex, findSongExact } from './songCatalog'
import type { ButtonMode, Difficulty } from '../types'

const byName = new Map<string, string>()
{
  const jacketUrls = import.meta.glob('../../app-data/jackets/*.webp', {
    query: '?url',
    import: 'default',
    eager: true,
  }) as Record<string, string>
  for (const [file, url] of Object.entries(jacketUrls)) {
    const name = file.split(/[/\\]/).pop()
    if (name) byName.set(name, url)
  }
}

export function jacketSrc(titleJacket?: string): string | undefined {
  if (!titleJacket) return undefined
  const name = titleJacket.split(/[/\\]/).pop()
  return name ? byName.get(name) : undefined
}

export function jacketSrcForId(titleId?: number): string | undefined {
  if (typeof titleId !== 'number' || !Number.isFinite(titleId)) return undefined
  return jacketSrc(`jackets/${titleId}.webp`)
}

/** 차트용 자켓 경로. titleId → 곡 목록(songs.json)에서 제목으로 찾은 곡 번호 순. */
export function jacketPathForChart(chart: {
  title: string
  button: ButtonMode
  difficulty: Difficulty
  titleId?: number
}): string | undefined {
  if (typeof chart.titleId === 'number' && Number.isFinite(chart.titleId)) {
    return `jackets/${chart.titleId}.webp`
  }
  const songId = findSongExact(activeSongIndex(), chart.title)?.title
  return typeof songId === 'number' ? `jackets/${songId}.webp` : undefined
}

export function jacketSrcForChart(chart: {
  title: string
  button: ButtonMode
  difficulty: Difficulty
  titleId?: number
}): string | undefined {
  return jacketSrc(jacketPathForChart(chart))
}
