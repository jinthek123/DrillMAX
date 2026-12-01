import { useCallback, useEffect, useRef, useState } from 'react'
import type { Chart, JudgedPlay, Play } from '../types'
import {
  CAPTURE_QUEUE_LIMIT,
  loadJudgedArchive,
  loadJudgedCaptures,
  loadJudgedUnimproved,
  saveJudgedArchive,
  saveJudgedCaptures,
  saveJudgedUnimproved,
  toCaptureQueueItem,
  type CaptureQueueItem,
  type CaptureResult,
} from '../lib/capture'
import {
  evaluateJudgedAchievement,
  judgedPlayFromCapture,
  judgedRecordsFromData,
  takeLegacyJudgedRecords,
} from '../lib/capture/judgedCaptures'

interface UseJudgedCapturesOptions {
  /** 차트·플레이 (하판·맥저 차트만 본다) */
  charts: Chart[]
  plays: Play[]
  /** ✓ 등록: 그 판정 모드 차트 그래프에 넣는다 (drillMax.json에는 judgement 1·2) */
  addJudgedPlays: (plays: JudgedPlay[]) => void
  /** 등록 시작 중일 때만 ✓가 그래프에 넣는다 (아니면 보관함으로만 옮긴다) */
  recording: boolean
}

/**
 * 하드 판정(HJ) · 맥스 판정(MJ) 성과 탭: 성과 · 미갱신 목록.
 * ✓는 카드를 보관함으로 옮기고, 등록 시작 중이면 판정 모드 차트(하판·맥저, 노말과 따로) 그래프에도 넣는다.
 * 성과 판단은 그 차트 최고 기록 + 아직 등록 안 한 성과 카드 + 보관함 카드와 비교한다.
 */
export function useJudgedCaptures({ charts, plays, addJudgedPlays, recording }: UseJudgedCapturesOptions) {
  // 예전 버전은 ✓한 카드를 성과 목록에 남겼다 → 보관함으로 옮긴다
  const [initial] = useState(() => {
    const all = loadJudgedCaptures()
    return {
      judged: all.filter((item) => !item.alreadyOnGraph),
      archive: [...all.filter((item) => item.alreadyOnGraph), ...loadJudgedArchive()],
    }
  })
  const [judged, setJudged] = useState<CaptureQueueItem[]>(initial.judged)
  /** 보관함: ✓로 등록한 성과 카드 (V-Archive가 판정 모드를 받을 때까지 임시 보관) */
  const [archive, setArchive] = useState<CaptureQueueItem[]>(initial.archive)
  const [judgedUnimproved, setJudgedUnimproved] = useState<CaptureQueueItem[]>(() =>
    loadJudgedUnimproved(),
  )
  const addPlaysRef = useRef(addJudgedPlays)
  addPlaysRef.current = addJudgedPlays
  const judgedRef = useRef(judged)
  judgedRef.current = judged
  const archiveRef = useRef(archive)
  archiveRef.current = archive
  const recordingRef = useRef(recording)
  recordingRef.current = recording
  // 등록 기록은 HJ·MJ 캡쳐가 들어올 때만 차트에서 모은다 (노말 플레이가 바뀔 때마다 다시 세지 않게)
  const dataRef = useRef({ charts, plays })
  dataRef.current = { charts, plays }

  useEffect(() => saveJudgedCaptures(judged), [judged])
  useEffect(() => saveJudgedUnimproved(judgedUnimproved), [judgedUnimproved])
  useEffect(() => saveJudgedArchive(archive), [archive])
  // 예전 버전이 localStorage에 둔 판정 기록을 drillMax.json 플레이로 한 번 옮긴다.
  useEffect(() => {
    const legacy = takeLegacyJudgedRecords()
    if (legacy.length > 0) addPlaysRef.current(legacy)
  }, [])

  /** Insert로 들어온 HJ·MJ 캡쳐: 등록 기록 + 아직 등록 안 한 성과 카드보다 나으면 성과, 아니면 미갱신. */
  const addJudgedCapture = useCallback((result: CaptureResult) => {
    const base = toCaptureQueueItem(result)
    const achievement = evaluateJudgedAchievement(
      base,
      judgedRecordsFromData(dataRef.current.charts, dataRef.current.plays),
      // 보관함 카드도 기준이다 (등록 시작이 아닐 때 ✓한 기록은 그래프에 없다)
      [...judgedRef.current, ...archiveRef.current],
    )
    if (achievement) {
      // 인식한 정확도는 그대로 둔다 (등록 때 실제 플레이로 저장). 카드 표시는 achievement.effectiveRate.
      const item: CaptureQueueItem = { ...base, achievement }
      setJudged((prev) => [item, ...prev].slice(0, CAPTURE_QUEUE_LIMIT))
    } else {
      setJudgedUnimproved((prev) => [base, ...prev].slice(0, CAPTURE_QUEUE_LIMIT))
    }
  }, [])

  /** 성과 카드를 판정 모드 차트 그래프에 등록하고, 카드는 보관함으로 옮긴다. */
  const acceptJudged = useCallback((id: string) => {
    const item = judgedRef.current.find((row) => row.id === id)
    if (!item || item.alreadyOnGraph) return
    const play = judgedPlayFromCapture(item)
    if (!play) return
    // 그래프에는 등록 시작 중일 때만 넣는다
    const toGraph = recordingRef.current
    if (toGraph) addPlaysRef.current([play])
    setJudged((prev) => prev.filter((row) => row.id !== id))
    setArchive((prev) => [{ ...item, alreadyOnGraph: toGraph }, ...prev])
  }, [])

  const rejectJudged = useCallback((id: string) => {
    setJudged((prev) => prev.filter((row) => row.id !== id))
  }, [])
  const rejectJudgedUnimproved = useCallback((id: string) => {
    setJudgedUnimproved((prev) => prev.filter((row) => row.id !== id))
  }, [])
  const rejectArchived = useCallback((id: string) => {
    setArchive((prev) => prev.filter((row) => row.id !== id))
  }, [])
  const clearJudged = useCallback(() => setJudged([]), [])
  const clearArchive = useCallback(() => setArchive([]), [])
  const clearJudgedUnimproved = useCallback(() => setJudgedUnimproved([]), [])

  return {
    judged,
    judgedUnimproved,
    archive,
    addJudgedCapture,
    acceptJudged,
    rejectJudged,
    rejectJudgedUnimproved,
    clearJudged,
    clearJudgedUnimproved,
    rejectArchived,
    clearArchive,
  }
}

/** HJMJ 성과 탭에 넘기는 목록과 동작 */
export type JudgedCaptures = ReturnType<typeof useJudgedCaptures>
