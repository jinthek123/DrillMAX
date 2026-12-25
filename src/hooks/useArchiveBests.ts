import { useCallback, useEffect, useRef, useState } from 'react'
import {
  archiveKey,
  fetchAllArchiveBests,
  lookupBest,
  archiveIdKey,
  fetchButtonBests,
  resolveArchiveBest,
  type ArchiveBestMap,
  type ArchiveDjPowerMap,
  type ArchiveMaxComboSet,
  type ArchiveUpdatedAtMap,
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
  /** V-Archive 기록 갱신 일시. archiveBestsRef와 같이 채워진다 */
  const archiveUpdatedAtsRef = useRef<ArchiveUpdatedAtMap>(new Map())
  const songIdOfRef = useRef(songIdOf)
  songIdOfRef.current = songIdOf
  /** 패턴별 DJ POWER (행이봇 추천에서 더 올릴 여유를 본다). 바뀌면 새 Map으로 바꿔 화면이 다시 그린다. */
  const [djPowers, setDjPowers] = useState<ArchiveDjPowerMap | null>(null)

  /** 마지막으로 4버튼 전체를 받은 계정 (토큰, 없으면 닉네임). 같은 계정이면 설정이 바뀌어도 다시 받지 않는다. */
  const syncedForRef = useRef<string | null>(null)
  const accountKey = (token: string, name: string) => (token ? `token:${token}` : `nick:${name}`)

  const syncArchiveBests = useCallback(
    async (token: string, name: string) => {
      const { nickname: resolved, bests, maxCombos, djPowers: powers, updatedAts } = await fetchAllArchiveBests({
        token,
        nickname: name || undefined,
      })
      archiveBestsRef.current = bests
      archiveMaxCombosRef.current = maxCombos
      archiveUpdatedAtsRef.current = updatedAts
      syncedForRef.current = accountKey(token, name)
      setDjPowers(powers)
      applyArchiveBests(bests)
      return resolved
    },
    [applyArchiveBests],
  )

  useEffect(() => {
    if (!setupDone || !apiToken) return
    // API 키 저장 때 이미 받았으면 (저장 → 설정 변경으로 다시 불려도) 또 받지 않는다
    if (syncedForRef.current === accountKey(apiToken, nickname)) return
    void syncArchiveBests(apiToken, nickname).catch(() => {
      /* 네트워크 실패 시 다음 저장/재시도에서 처리 */
    })
  }, [setupDone, apiToken, nickname, syncArchiveBests])

  /**
   * 버튼 하나의 V-Archive 기록을 다시 읽어 바꿔 끼운다.
   * Insert 판정 직전에 불러, V-Archive에서 지우거나 바꾼 기록이 바로 반영되게 한다.
   * 같은 버튼을 동시에 여러 번 부르면(버서스 RESULT의 여러 라운드 등) 한 번만 받고 결과를 나눠 쓴다.
   */
  const tokenRef = useRef(apiToken)
  tokenRef.current = apiToken
  const nicknameRef = useRef(nickname)
  nicknameRef.current = nickname
  const inFlightRef = useRef(new Map<ButtonMode, Promise<void>>())
  const refreshButtonBests = useCallback((button: ButtonMode): Promise<void> => {
    const running = inFlightRef.current.get(button)
    if (running) return running
    const job = (async () => {
      const bests = archiveBestsRef.current
      const mcs = archiveMaxCombosRef.current
      if (!bests || !mcs || !tokenRef.current) return
      const fresh = await fetchButtonBests(button, {
        token: tokenRef.current,
        nickname: nicknameRef.current || undefined,
      })
      const prefix = `${button}|`
      for (const key of [...bests.keys()]) if (key.startsWith(prefix)) bests.delete(key)
      for (const key of [...mcs]) if (key.startsWith(prefix)) mcs.delete(key)
      const dates = archiveUpdatedAtsRef.current
      for (const key of [...dates.keys()]) if (key.startsWith(prefix)) dates.delete(key)
      for (const [key, at] of fresh.updatedAts) dates.set(key, at)
      for (const [key, score] of fresh.bests) bests.set(key, score)
      for (const key of fresh.maxCombos) mcs.add(key)
      setDjPowers((prev) => {
        const next: ArchiveDjPowerMap = new Map(
          [...(prev ?? new Map()).entries()].filter(([key]) => !key.startsWith(prefix)),
        )
        for (const [key, power] of fresh.djPowers) next.set(key, power)
        return next
      })
    })().finally(() => inFlightRef.current.delete(button))
    inFlightRef.current.set(button, job)
    return job
  }, [])

  /**
   * 차트 하나의 V-Archive 기록 (로그 가져오기 등). 받아 둔 값을 바로 쓰고,
   * 새로 받을 때는 그 버튼 전체를 한 번만 받는다 (여러 차트가 같은 버튼이면 위 `refreshButtonBests`가 합친다).
   * 4버튼 기록을 아직 못 받았으면(토큰 없음 등) 예전처럼 그 차트만 조회한다.
   */
  const refreshArchiveBest = useCallback(
    (
      chartId: string,
      title: string,
      button: ButtonMode,
      difficulty: Difficulty,
      name?: string | null,
    ) => {
      const songId = songIdOfRef.current?.(title)
      const lookup = () => lookupBest(archiveBestsRef.current, button, difficulty, title, songId)
      const cached = lookup()
      if (cached != null) setArchiveBest(chartId, cached)

      return (async () => {
        if (archiveBestsRef.current && tokenRef.current) {
          await refreshButtonBests(button)
          const best = lookup()
          if (best != null) setArchiveBest(chartId, best)
          return
        }
        const best = await resolveArchiveBest(title, button, difficulty, name || nickname, songId)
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
    [setArchiveBest, nickname, refreshButtonBests],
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
          const renewed = prev == null || row.score > prev || (row.maxCombo && !mcs.has(key))
          if (prev == null || row.score > prev) bests.set(key, row.score)
          if (row.maxCombo) mcs.add(key)
          if (renewed) archiveUpdatedAtsRef.current.set(key, new Date().toISOString())
        }
      }
    },
    [],
  )

  return {
    archiveBestsRef,
    archiveMaxCombosRef,
    archiveUpdatedAtsRef,
    djPowers,
    syncArchiveBests,
    refreshArchiveBest,
    rememberArchiveSent,
    refreshButtonBests,
  }
}
