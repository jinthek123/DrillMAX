import { useCallback, useEffect, useRef } from 'react'
import {
  archiveKey,
  fetchAllArchiveBests,
  lookupBest,
  archiveIdKey,
  resolveArchiveBest,
  type ArchiveBestMap,
  type ArchiveMaxComboSet,
} from '../lib/archiveApi'
import type { ButtonMode, Difficulty } from '../types'

/** V-Archive 최고 기록 캐시. 차트에 없는 값만 나중에 채운다. */
export function useArchiveBests({
  setupDone,
  apiToken,
  nickname,
  setArchiveBest,
  applyArchiveBests,
  songIdOf,
}: {
  setupDone: boolean
  apiToken: string
  nickname: string
  setArchiveBest: (chartId: string, score: number) => void
  applyArchiveBests: (bests: Map<string, number>) => void
  /** 제목(동명곡은 `제목 (작곡가)`) → 곡 번호. 알면 V-Archive 기록을 번호로 맞춘다. */
  songIdOf?: (title: string) => number | undefined
}) {
  const archiveBestsRef = useRef<ArchiveBestMap | null>(null)
  /** V-Archive에 MC로 기록된 패턴. archiveBestsRef와 같이 채워진다 (null이면 아직 못 받음). */
  const archiveMaxCombosRef = useRef<ArchiveMaxComboSet | null>(null)
  const songIdOfRef = useRef(songIdOf)
  songIdOfRef.current = songIdOf

  const syncArchiveBests = useCallback(
    async (token: string, name: string) => {
      const { nickname: resolved, bests, maxCombos } = await fetchAllArchiveBests({
        token,
        nickname: name || undefined,
      })
      archiveBestsRef.current = bests
      archiveMaxCombosRef.current = maxCombos
      applyArchiveBests(bests)
      return resolved
    },
    [applyArchiveBests],
  )

  useEffect(() => {
    if (!setupDone || !apiToken) return
    void syncArchiveBests(apiToken, nickname).catch(() => {
      /* 네트워크 실패 시 다음 저장/재시도에서 처리 */
    })
  }, [setupDone, apiToken, nickname, syncArchiveBests])

  const refreshArchiveBest = useCallback(
    (
      chartId: string,
      title: string,
      button: ButtonMode,
      difficulty: Difficulty,
      name?: string | null,
    ) => {
      const songId = songIdOfRef.current?.(title)
      const cached = lookupBest(archiveBestsRef.current, button, difficulty, title, songId)
      if (cached != null) setArchiveBest(chartId, cached)

      return (async () => {
        const best = await resolveArchiveBest(
          title,
          button,
          difficulty,
          name || nickname,
          songId,
        )
        if (best == null) return
        setArchiveBest(chartId, best)
        const map = archiveBestsRef.current ?? new Map()
        map.set(
          typeof songId === 'number'
            ? archiveIdKey(button, difficulty, songId)
            : archiveKey(button, difficulty, title),
          best,
        )
        archiveBestsRef.current = map
      })()
    },
    [setArchiveBest, nickname],
  )

  /** V-Archive 송신에 성공한 기록을 바로 반영한다 (같은 플레이를 다시 달성으로 보지 않게). */
  const rememberArchiveSent = useCallback(
    (
      sent: Array<{
        button: ButtonMode
        difficulty: Difficulty
        name: string
        songId?: number
        score: number
        maxCombo: boolean
      }>,
    ) => {
      const bests = archiveBestsRef.current
      const mcs = archiveMaxCombosRef.current
      if (!bests || !mcs) return
      for (const row of sent) {
        const keys = [archiveKey(row.button, row.difficulty, row.name)]
        if (typeof row.songId === 'number') {
          keys.push(archiveIdKey(row.button, row.difficulty, row.songId))
        }
        for (const key of keys) {
          const prev = bests.get(key)
          if (prev == null || row.score > prev) bests.set(key, row.score)
          if (row.maxCombo) mcs.add(key)
        }
      }
    },
    [],
  )

  return {
    archiveBestsRef,
    archiveMaxCombosRef,
    syncArchiveBests,
    refreshArchiveBest,
    rememberArchiveSent,
  }
}
