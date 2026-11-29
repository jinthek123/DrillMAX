import table from './data/patternThemes.json'

/**
 * 패턴 주제 (변속·드르륵·동치·폭타 …).
 * 사용자가 고른 djmax.gg 플레이리스트(패턴 유형별 묶음)에서 뽑았다.
 * 원본·생성 스크립트: DrillMAX-app/scripts/playlists/ (build_playlists.py가 data/patternThemes.json을 만든다).
 */
const THEMES = table as Record<string, Record<string, string[]>>

/** build_playlists.py의 norm과 같다. */
export function normalizeThemeTitle(title: string): string {
  return title
    .normalize('NFKC')
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** 이 패턴이 들어 있는 주제들. 없으면 빈 배열. */
export function patternThemes(button: string, title: string, pattern: string): string[] {
  return THEMES[button]?.[`${normalizeThemeTitle(title)}|${pattern}`] ?? []
}
