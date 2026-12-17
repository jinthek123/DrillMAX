import { activeSongIndex, findSongById, findSongExact, upcomingJacketId } from './songCatalog'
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
  if (!name) return undefined
  const found = byName.get(name)
  if (found) return found
  // 신곡: V-ARCHIVE 번호는 생겼지만 자켓 파일은 아직 임시 번호(9001~)로 들어 있다
  const id = /^(\d+)\.webp$/.exec(name)
  const song = id ? findSongById(activeSongIndex(), Number(id[1])) : undefined
  const temp = song ? upcomingJacketId(song.name) : undefined
  return temp != null ? byName.get(`${temp}.webp`) : undefined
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
