import { useEffect, useMemo, useRef, useState } from 'react'
import { difficultyTone } from '../../lib/difficultyTone'
import { jacketSrcForId } from '../../lib/jacketSrc'
import {
  availableDifficulties,
  searchSongs,
  type SongEntry,
  type SongIndex,
} from '../../lib/songCatalog'
import type { ButtonMode, Difficulty } from '../../types'

const BUTTONS: ButtonMode[] = ['4B', '5B', '6B', '8B']
const MAX_RESULTS = 12

/** 검색 결과 한 줄: 곡과, 누르면 그 채보를 가운데로 올리는 난이도 버튼 */
export function SeedSearchRow({
  song,
  button,
  onPick,
}: {
  song: SongEntry
  button: ButtonMode
  onPick: (difficulty: Difficulty) => void
}) {
  const jacket = jacketSrcForId(song.title)
  const difficulties = availableDifficulties(song, button)
  return (
    <li className="seed-search-item">
      {jacket ? (
        <img className="song-jacket" src={jacket} alt="" loading="lazy" decoding="async" />
      ) : null}
      <span className="suggest-copy seed-search-copy">
        <span className="suggest-name">{song.name}</span>
        {song.composer ? <span className="suggest-meta">{song.composer}</span> : null}
      </span>
      <span className="chart-badges">
        {difficulties.length === 0 ? (
          <span className="suggest-meta">{button} 채보 없음</span>
        ) : (
          difficulties.map((difficulty) => {
            const level = song.patterns[button]?.[difficulty]?.level
            const label = `${difficulty}${level ?? ''}`
            return (
              <button
                key={difficulty}
                type="button"
                className="chart-badge seed-search-pick"
                data-tone={difficultyTone(difficulty, level)}
                aria-label={`${song.name} ${button} ${label} 추천 보기`}
                onClick={() => onPick(difficulty)}
              >
                {label}
              </button>
            )
          })
        )}
      </span>
    </li>
  )
}

/**
 * 행이봇 탭 곡 검색. 사이드바에 없는 곡도 서열표(songs.json) 전체에서 찾아 추천 기준 곡으로 고른다.
 */
export function SeedSearch({
  songIndex,
  currentButton,
  onPick,
}: {
  songIndex: SongIndex
  /** 가운데 곡의 버튼. 바뀌면 검색 버튼도 따라간다 */
  currentButton?: ButtonMode
  onPick: (song: SongEntry, button: ButtonMode, difficulty: Difficulty) => void
}) {
  const [button, setButton] = useState<ButtonMode>(currentButton ?? '4B')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (currentButton) setButton(currentButton)
  }, [currentButton])

  const hasQuery = query.trim() !== ''
  const matches = useMemo(() => searchSongs(songIndex, query, MAX_RESULTS), [songIndex, query])

  return (
    <div
      className="seed-search"
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        setQuery('')
        inputRef.current?.focus()
      }}
    >
      <div className="overview-filters" role="group" aria-label="검색할 버튼">
        {BUTTONS.map((b) => (
          <button
            key={b}
            type="button"
            className={`filter-chip${button === b ? ' active' : ''}`}
            data-button={b}
            aria-pressed={button === b}
            onClick={() => setButton(b)}
          >
            {b}
          </button>
        ))}
      </div>
      <div className="record-search">
        <label className="field">
          <span className="sr-only">추천받을 곡 검색</span>
          <input
            ref={inputRef}
            type="search"
            placeholder="추천받을 곡 검색 (등록하지 않은 곡도 가능)"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
            }}
            onKeyDown={(event) => {
              // Enter · ↓: 첫 결과의 난이도 버튼으로 옮겨 간다
              if (event.nativeEvent.isComposing) return
              if (event.key !== 'Enter' && event.key !== 'ArrowDown') return
              const first = listRef.current?.querySelector('button')
              if (!first) return
              event.preventDefault()
              first.focus()
            }}
          />
        </label>
        {open && hasQuery ? (
          // 결과의 빈 곳을 눌러도 목록이 닫히지 않게 포커스를 받는다
          <div className="record-search-results" tabIndex={-1}>
            {matches.length === 0 ? (
              <p className="record-search-empty">맞는 곡이 없습니다.</p>
            ) : (
              <ul className="seed-search-list" ref={listRef}>
                {matches.map((song, i) => (
                  <SeedSearchRow
                    key={song.title ?? `${song.name}-${i}`}
                    song={song}
                    button={button}
                    onPick={(difficulty) => {
                      onPick(song, button, difficulty)
                      setQuery('')
                      setOpen(false)
                    }}
                  />
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
