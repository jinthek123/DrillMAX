import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildSongIndex,
  loadBundledSongs,
  loadSavedSongs,
  refreshSongCatalog,
  rewriteSlimSongCache,
  setActiveSongIndex,
  type SongEntry,
  type SongIndex,
  type SongSyncStatus,
} from '../lib/songCatalog'

const EMPTY_INDEX: SongIndex = { byName: new Map(), byId: new Map(), entries: [] }

export function useSongCatalog() {
  const [songs, setSongs] = useState<SongEntry[]>([])
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    () => (songs.length > 0 ? 'ready' : 'idle'),
  )
  const index = useMemo(() => {
    const next = songs.length > 0 ? buildSongIndex(songs) : EMPTY_INDEX
    setActiveSongIndex(next)
    return next
  }, [songs])

  useEffect(() => {
    let cancelled = false
    rewriteSlimSongCache()

    // 곡 목록은 자동으로 다시 받지 않는다: '최신 서열표 상수 불러오기'로 받은 목록(data/api-data/songs.json),
    // 없으면 앱에 든 songs.json.
    async function load() {
      setStatus('loading')
      const saved = await loadSavedSongs()
      if (cancelled) return
      if (saved) {
        setSongs(saved)
        setStatus('ready')
        return
      }
      try {
        const bundled = await loadBundledSongs()
        if (cancelled) return
        setSongs(bundled)
        setStatus('ready')
      } catch {
        if (!cancelled) setStatus('error')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const songsRef = useRef(songs)
  songsRef.current = songs
  /** 최신 서열표 상수 불러오기 (1시간에 한 번). */
  const refresh = useCallback(async (force = false): Promise<SongSyncStatus> => {
    const result = await refreshSongCatalog(songsRef.current, { force })
    if (result.songs) {
      setSongs(result.songs)
      setStatus('ready')
    }
    return result.status
  }, [])

  return { songs, index, status, refresh }
}
