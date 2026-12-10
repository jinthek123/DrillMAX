import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { importJson, loadData, saveData } from '../lib/storage'
import {
  appendPlay,
  isDiscardAccuracy,
  normalizeAppData,
  sanitizeAppData,
} from '../lib/dailyBest'
import { shouldFetchArchiveBest } from '../lib/archiveRefresh'
import { atLocalDateTime, localDateKey } from '../lib/dates'
import {
  compareChartOrder,
  createChart,
  findChart,
  isNearDuplicatePlay,
} from '../lib/chartIdentity'
import { computeHighest } from '../lib/highest'
import { renumberByBlocks, type SidebarLayoutItem } from '../lib/chartGroups'
import { round2 } from '../lib/math'
import {
  addSuppressedKeys,
  fingerprintFromPlay,
  isSuppressed,
  playFingerprint,
} from '../lib/suppressKeys'
import type {
  AppData,
  ButtonMode,
  Chart,
  Difficulty,
  ParsedLogPlay,
  Play,
  JudgedPlay,
} from '../types'
import {
  captureAccuracy,
  captureButtonMode,
  captureHasMaxCombo,
  ensureChart,
  upsertChartPlay,
  type CaptureQueueItem,
  type CaptureResult,
} from '../lib/capture'
import { todayAt } from '../lib/parseLog'
import { attachSongIds } from '../lib/songIdMigration'
import { activeSongIndex, type SongIndex } from '../lib/songCatalog'

function uid(): string {
  return crypto.randomUUID()
}

export function useAppData() {
  const [data, setData] = useState<AppData>(() => loadData())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => {
    saveData(data)
  }, [data])

  useEffect(() => {
    if (selectedId && !data.charts.some((c) => c.id === selectedId)) {
      setSelectedId(data.charts[0]?.id ?? null)
    } else if (!selectedId && data.charts.length > 0) {
      setSelectedId(data.charts[0].id)
    }
  }, [data.charts, selectedId])

  const selectedChart = useMemo(
    () => data.charts.find((c) => c.id === selectedId) ?? null,
    [data.charts, selectedId],
  )

  const selectedPlays = useMemo(() => {
    if (!selectedId) return []
    return data.plays
      .filter((p) => p.chartId === selectedId)
      .slice()
      .sort(
        (a, b) =>
          new Date(a.playedAt).getTime() - new Date(b.playedAt).getTime(),
      )
  }, [data.plays, selectedId])

  const highest = useMemo(
    () => computeHighest(selectedPlays, selectedChart?.archiveBest),
    [selectedPlays, selectedChart],
  )

  const addChart = useCallback(
    (title: string, button: ButtonMode, difficulty: Difficulty) => {
      const trimmed = title.trim()
      if (!trimmed) return null

      const existing = findChart(data.charts, trimmed, button, difficulty)
      if (existing) {
        setSelectedId(existing.id)
        return existing.id
      }

      const chart = createChart(trimmed, button, difficulty, uid())
      setData((prev) => ({ ...prev, charts: [...prev.charts, chart] }))
      setSelectedId(chart.id)
      return chart.id
    },
    [data.charts],
  )

  const deleteChart = useCallback((chartId: string) => {
    setData((prev) => {
      const chart = prev.charts.find((c) => c.id === chartId)
      const keys =
        chart == null
          ? []
          : prev.plays
              .filter((p) => p.chartId === chartId)
              .map((p) => fingerprintFromPlay(p, chart))
      return sanitizeAppData({
        charts: prev.charts.filter((c) => c.id !== chartId),
        plays: prev.plays.filter((p) => p.chartId !== chartId),
        dailyBests: (prev.dailyBests ?? []).filter((d) => d.chartId !== chartId),
        suppressedKeys: addSuppressedKeys(prev.suppressedKeys, keys),
        groups: prev.groups,
      })
    })
  }, [])

  const addPlay = useCallback(
    (
      chartId: string,
      accuracy: number,
      playedAt: string,
      opts?: {
        maxCombo?: boolean
        source?: Play['source']
        status?: Play['status']
      },
    ) => {
      const rounded = round2(accuracy)
      if (rounded <= 0 || rounded > 100) return

      const play: Play = {
        id: uid(),
        chartId,
        accuracy: rounded,
        playedAt,
        maxCombo: rounded >= 100 ? true : opts?.maxCombo,
        source: opts?.source ?? 'manual',
        status: opts?.status,
      }
      setData((prev) => appendPlay(prev, play).data)
    },
    [],
  )

  /**
   * 성과 등록 ✓ — 로컬 그래프에 [성공]으로 넣고 차트 없으면 만든다.
   * 브이아카 archiveBest는 건드리지 않는다 (송신/동기화 전용).
   */
  const acceptCaptureAchievement = useCallback((item: CaptureQueueItem) => {
    const title = item.title?.trim()
    const button = captureButtonMode(item.button)
    const difficulty = item.difficulty
    const accuracy =
      item.achievement != null
        ? Math.round(item.achievement.effectiveRate) / 100
        : captureAccuracy(item.rate)
    if (!title || !button || !difficulty || accuracy == null) return false

    const prev = dataRef.current
    const ensured = ensureChart(prev.charts, title, button, difficulty)
    if (!ensured) return false

    const applied = upsertChartPlay(prev, ensured.charts, ensured.chart.id, {
      accuracy,
      playedAt: item.capturedAt || new Date().toISOString(),
      maxCombo: captureHasMaxCombo(accuracy, item.combo),
      source: 'manual',
      status: '성공',
      promoteMiss: true,
    })
    if (!applied.accepted && applied.data === prev) return false
    dataRef.current = applied.data
    setData(applied.data)
    return applied.accepted
  }, [])

  /**
   * recording 중 OCR 캡쳐 → 로컬 그래프에 [미갱신]으로 기록.
   * (달성분은 캡쳐 성과 ✓ 시 [성공]으로 승격)
   */
  const recordCaptureMiss = useCallback((result: CaptureResult): string | null => {
    const title = result.title?.trim()
    const button = captureButtonMode(result.button)
    const difficulty = result.difficulty
    const accuracy = captureAccuracy(result.rate)
    if (!title || !button || !difficulty || accuracy == null) return null

    const prev = dataRef.current
    const existing = findChart(prev.charts, title, button, difficulty)
    // fuzzy 매칭된 제목만 신규 허용 (OCR 오인식 양산 방지)
    const canCreate =
      existing != null ||
      (result.title_score != null && result.title_score >= 0.78)
    if (!canCreate) return null

    const ensured = ensureChart(prev.charts, title, button, difficulty, true)
    if (!ensured) return null

    const applied = upsertChartPlay(prev, ensured.charts, ensured.chart.id, {
      accuracy,
      playedAt: new Date().toISOString(),
      maxCombo: captureHasMaxCombo(accuracy, result.combo),
      source: 'manual',
      status: '미갱신',
    })
    dataRef.current = applied.data
    setData(applied.data)
    setSelectedId(ensured.chart.id)
    return ensured.chart.id
  }, [])

  const setArchiveBest = useCallback((chartId: string, score: number) => {
    const prev = dataRef.current
    let changed = false
    const charts = prev.charts.map((c) => {
      if (c.id !== chartId) return c
      const nextScore = Math.max(c.archiveBest ?? 0, score)
      if (c.archiveBest === nextScore) return c
      changed = true
      return { ...c, archiveBest: nextScore }
    })
    if (!changed) return
    const next = { ...prev, charts }
    dataRef.current = next
    setData(next)
  }, [])

  /** 여러 차트의 V-Archive 최고 기록을 한 번에 올린다 (차트 id → 점수, 낮아지지는 않는다). */
  const raiseArchiveBests = useCallback((scores: Map<string, number>) => {
    if (scores.size === 0) return
    const prev = dataRef.current
    let changed = false
    const charts = prev.charts.map((c) => {
      const score = scores.get(c.id)
      if (score == null) return c
      const nextScore = Math.max(c.archiveBest ?? 0, score)
      if (c.archiveBest === nextScore) return c
      changed = true
      return { ...c, archiveBest: nextScore }
    })
    if (!changed) return
    const next = { ...prev, charts }
    dataRef.current = next
    setData(next)
  }, [])

  /**
   * V-Archive 최고 기록을 차트에 반영한다.
   * 곡 번호를 알면 번호로 맞추고 V-Archive 값을 그대로 쓴다 (예전에 동명곡 점수가 섞인 값도 바로잡힌다).
   * 번호를 모르면 예전처럼 이름으로 맞추고 높은 쪽을 남긴다.
   */
  const applyArchiveBests = useCallback(
    (bests: Map<string, number>, songIdOf?: (chart: Chart) => number | undefined) => {
      setData((prev) => ({
        ...prev,
        charts: prev.charts.map((c) => {
          // 하판·맥저 차트는 V-Archive(노말 기록)와 무관하다
          if (c.judge) return c
          const songId = songIdOf?.(c) ?? c.titleId
          if (typeof songId === 'number') {
            const score = bests.get(`${c.button}|${c.difficulty}|#${songId}`)
            if (score == null || c.archiveBest === score) return c
            return { ...c, archiveBest: score }
          }
          const score = bests.get(`${c.button}|${c.difficulty}|${c.title}`)
          if (score == null) return c
          return {
            ...c,
            archiveBest: Math.max(c.archiveBest ?? 0, score),
          }
        }),
      }))
    },
    [],
  )

  const deletePlay = useCallback((playId: string) => {
    setData((prev) => {
      const play = prev.plays.find((p) => p.id === playId)
      const chart =
        play != null
          ? prev.charts.find((c) => c.id === play.chartId)
          : undefined
      const keys =
        play && chart ? [fingerprintFromPlay(play, chart)] : []
      const plays = prev.plays.filter((p) => p.id !== playId)
      const dailyBests =
        play == null
          ? prev.dailyBests
          : (prev.dailyBests ?? []).filter(
              (d) =>
                !(
                  d.chartId === play.chartId &&
                  d.date === localDateKey(play.playedAt)
                ),
            )
      return sanitizeAppData({
        ...prev,
        plays,
        dailyBests,
        suppressedKeys: addSuppressedKeys(prev.suppressedKeys, keys),
      })
    })
  }, [])

  const importLogPlays = useCallback(
    (parsed: ParsedLogPlay[], dateBase?: string) => {
      let next = dataRef.current
      let added = 0
      let firstNewChartId: string | null = null
      const needArchive: Array<{
        chartId: string
        button: ParsedLogPlay['button']
        difficulty: ParsedLogPlay['difficulty']
        title: string
      }> = []
      const archiveSeen = new Set<string>()

      for (const item of parsed) {
        if (isDiscardAccuracy(item.accuracy)) continue
        let chart = findChart(
          next.charts,
          item.title,
          item.button,
          item.difficulty,
        )
        if (!chart) {
          chart = createChart(
            item.title,
            item.button,
            item.difficulty,
            uid(),
          )
          next = { ...next, charts: [...next.charts, chart] }
          if (!firstNewChartId) firstNewChartId = chart.id
        }

        const playedAt = dateBase
          ? atLocalDateTime(dateBase, item.time)
          : todayAt(item.time)

        const fp = playFingerprint(
          item.button,
          item.difficulty,
          item.title,
          item.accuracy,
          item.time,
        )
        if (isSuppressed(next.suppressedKeys, fp)) continue

        if (
          isNearDuplicatePlay(
            next.plays,
            chart.id,
            item.accuracy,
            playedAt,
            1000,
          ) >= 0
        ) {
          continue
        }

        const play: Play = {
          id: uid(),
          chartId: chart.id,
          accuracy: item.accuracy,
          playedAt,
          maxCombo: item.maxCombo || item.accuracy >= 100 || undefined,
          source: 'log',
          status: item.status,
        }
        const applied = appendPlay(next, play)
        next = applied.data
        if (applied.accepted) {
          added += 1
          const key = chart.id
          if (
            !archiveSeen.has(key) &&
            shouldFetchArchiveBest(item.status, chart.archiveBest)
          ) {
            archiveSeen.add(key)
            needArchive.push({
              chartId: chart.id,
              button: item.button,
              difficulty: item.difficulty,
              title: item.title,
            })
          }
        }
      }

      dataRef.current = next
      setData(next)

      if (firstNewChartId) setSelectedId(firstNewChartId)
      else if (parsed[0]) {
        const match = findChart(
          next.charts,
          parsed[0].title,
          parsed[0].button,
          parsed[0].difficulty,
        )
        if (match) setSelectedId(match.id)
      }

      return { added, needArchive }
    },
    [],
  )

  /**
   * 사이드바 배치를 통째로 정한다 (끌어서 놓기). 맨 위 덩어리 순서대로 차트 order · 묶음을 다시 매긴다.
   * layout에 없는 차트는 순서를 지키며 맨 아래에 둔다.
   */
  const arrangeCharts = useCallback((layout: SidebarLayoutItem[]) => {
    setData((prev) => {
      const chartOrder = new Map<string, { order: number; groupId: string | null }>()
      const groupOrder = new Map<string, number>()
      let n = 0
      for (const item of layout) {
        if (item.kind === 'chart') {
          chartOrder.set(item.id, { order: n++, groupId: null })
          continue
        }
        groupOrder.set(item.id, n)
        if (item.charts.length === 0) n++
        for (const id of item.charts) chartOrder.set(id, { order: n++, groupId: item.id })
      }
      const charts = [...prev.charts].sort(compareChartOrder).map((chart) => {
        const placed = chartOrder.get(chart.id)
        const next = { ...chart, order: placed ? placed.order : n++ }
        if (!placed) return next
        if (placed.groupId) next.groupId = placed.groupId
        else delete next.groupId
        return next
      })
      const groups = prev.groups?.map((g) => {
        const order = groupOrder.get(g.id)
        return order == null ? g : { ...g, order }
      })
      return { ...prev, charts, groups }
    })
  }, [])

  /** 새 묶음. chartId를 주면 그 차트를 바로 넣는다. 새 묶음 id를 돌려준다. */
  const addGroup = useCallback((name: string, chartId?: string) => {
    const id = uid()
    setData((prev) => {
      const groups = [...(prev.groups ?? []), { id, name }]
      const charts = chartId
        ? prev.charts.map((c) => (c.id === chartId ? { ...c, groupId: id } : c))
        : prev.charts
      return { ...prev, ...renumberByBlocks(charts, groups) }
    })
    return id
  }, [])

  const renameGroup = useCallback((groupId: string, name: string) => {
    setData((prev) => ({
      ...prev,
      groups: (prev.groups ?? []).map((g) => (g.id === groupId ? { ...g, name } : g)),
    }))
  }, [])

  const toggleGroup = useCallback((groupId: string) => {
    setData((prev) => ({
      ...prev,
      groups: (prev.groups ?? []).map((g) =>
        g.id === groupId ? { ...g, collapsed: !g.collapsed } : g,
      ),
    }))
  }, [])

  /** 묶음만 푼다. 안의 차트와 기록은 그대로 묶음 밖에 남는다. */
  const deleteGroup = useCallback((groupId: string) => {
    setData((prev) => {
      const groups = (prev.groups ?? []).filter((g) => g.id !== groupId)
      const charts = prev.charts.map((c) => {
        if (c.groupId !== groupId) return c
        const { groupId: _drop, ...rest } = c
        return rest
      })
      return { ...prev, ...renumberByBlocks(charts, groups) }
    })
  }, [])

  /** 차트를 묶음에 넣거나(그 묶음 맨 아래로) 묶음에서 뺀다(null). */
  const setChartGroup = useCallback((chartId: string, groupId: string | null) => {
    setData((prev) => {
      const chart = prev.charts.find((c) => c.id === chartId)
      if (!chart || (chart.groupId ?? null) === groupId) return prev
      const last = groupId
        ? Math.max(
            -1,
            ...prev.charts.filter((c) => c.groupId === groupId).map((c) => c.order ?? 0),
          )
        : null
      const charts = prev.charts.map((c) => {
        if (c.id !== chartId) return c
        const next = { ...c }
        if (groupId) {
          next.groupId = groupId
          // 그 묶음 맨 아래 바로 뒤 (차트가 없는 묶음이면 순서는 그대로)
          if (last != null && last >= 0) next.order = last + 0.5
        } else {
          delete next.groupId
        }
        return next
      })
      return { ...prev, ...renumberByBlocks(charts, prev.groups) }
    })
  }, [])

  /**
   * 하판 · 맥저 플레이를 그 판정 모드 차트 그래프에 [성공]으로 넣는다 (차트가 없으면 만든다).
   * 노말 차트와 따로라 노말 그래프·V-Archive에는 영향이 없다. 파일에는 judge: HD·MX로 저장된다.
   */
  const addJudgedPlays = useCallback((rows: JudgedPlay[]) => {
    if (rows.length === 0) return
    let next = dataRef.current
    for (const row of rows) {
      const ensured = ensureChart(next.charts, row.title, row.button, row.difficulty, true, row.judge)
      if (!ensured) continue
      next = upsertChartPlay(next, ensured.charts, ensured.chart.id, {
        accuracy: row.accuracy,
        playedAt: row.playedAt || new Date().toISOString(),
        maxCombo: captureHasMaxCombo(row.accuracy, row.maxCombo ? 'MaxCombo' : null),
        source: 'manual',
        status: '성공',
      }).data
    }
    if (next === dataRef.current) return
    dataRef.current = next
    setData(next)
  }, [])

  /** 기록을 songs.json 곡 번호 기준으로 맞춘다 (곡 번호 붙이기 · 같은 곡 차트 합치기). */
  const alignSongIds = useCallback((index: SongIndex) => {
    const prev = dataRef.current
    const next = attachSongIds(prev, index)
    if (next === prev) return
    dataRef.current = next
    setData(next)
  }, [])

  const replaceAll = useCallback((next: AppData) => {
    // 가져온 기록도 바로 곡 번호 기준으로 맞춘다 (곡 목록이 아직 없으면 목록이 올 때 맞춘다)
    const normalized = attachSongIds(normalizeAppData(next), activeSongIndex())
    setData(normalized)
    setSelectedId(normalized.charts[0]?.id ?? null)
  }, [])

  const importFromJsonText = useCallback(
    (raw: string) => {
      replaceAll(importJson(raw))
    },
    [replaceAll],
  )

  return {
    data,
    selectedId,
    setSelectedId,
    selectedChart,
    selectedPlays,
    highest,
    addChart,
    deleteChart,
    arrangeCharts,
    addGroup,
    renameGroup,
    toggleGroup,
    deleteGroup,
    setChartGroup,
    addPlay,
    addJudgedPlays,
    acceptCaptureAchievement,
    recordCaptureMiss,
    deletePlay,
    importLogPlays,
    setArchiveBest,
    raiseArchiveBests,
    applyArchiveBests,
    importFromJsonText,
    replaceAll,
    alignSongIds,
  }
}

