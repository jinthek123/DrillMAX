import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppTabId } from '../components/AppTabs'
import {
  CAPTURE_QUEUE_LIMIT,
  isJudgedCapture,
  loadCaptureQueue,
  loadUnimprovedCaptures,
  refreshCaptureQueueAchievements,
  routeCaptureResult,
  saveCaptureQueue,
  saveUnimprovedCaptures,
  subscribeCaptureNotice,
  subscribeCaptureResult,
  toCaptureQueueItem,
  type CaptureQueueItem,
  type CaptureResult,
} from '../lib/capture'
import type { ArchiveStandingLookup } from '../lib/capture/captureRouting'

/** 판정 전에 V-Archive 기록을 다시 읽을 때 최대로 기다리는 시간 */
const BEFORE_JUDGE_TIMEOUT_MS = 3000
import type { AppData } from '../types'

interface UseCaptureQueueOptions {
  data: AppData
  recording: boolean
  recordCaptureMiss: (result: CaptureResult) => string | null
  acceptCaptureAchievement: (item: CaptureQueueItem) => unknown
  onNotice: (message: string) => void
  setActiveTab: (tab: AppTabId) => void
  /** V-Archive 기준 달성 판정에 쓰는 현재 기록 (못 받았으면 null → 로컬 기준) */
  archiveStanding: ArchiveStandingLookup
  /** 판정 직전에 할 일 (그 버튼의 V-Archive 기록 다시 읽기). 실패하거나 늦으면 그냥 판정한다. */
  beforeJudge?: (result: CaptureResult) => Promise<void>
  /** 하드 · 맥스 판정 캡쳐는 노말 그래프·V-Archive 대신 여기로 ([HJ][MJ] 성과 탭) */
  onJudgedCapture: (result: CaptureResult) => void
}

export function useCaptureQueue({
  data,
  recording,
  recordCaptureMiss,
  acceptCaptureAchievement,
  onNotice,
  setActiveTab,
  archiveStanding,
  beforeJudge,
  onJudgedCapture,
}: UseCaptureQueueOptions) {
  const [captureQueue, setCaptureQueue] = useState<CaptureQueueItem[]>(() =>
    loadCaptureQueue(),
  )
  // Insert로 인식했지만 기록 갱신이 아니었던 캡쳐 (성과 등록 탭의 [미갱신]에서 본다)
  const [unimproved, setUnimproved] = useState<CaptureQueueItem[]>(() =>
    loadUnimprovedCaptures(),
  )
  const dataRef = useRef(data)
  dataRef.current = data
  const recordingRef = useRef(recording)
  recordingRef.current = recording
  const recordMissRef = useRef(recordCaptureMiss)
  recordMissRef.current = recordCaptureMiss
  const noticeRef = useRef(onNotice)
  noticeRef.current = onNotice
  const setTabRef = useRef(setActiveTab)
  setTabRef.current = setActiveTab
  const standingRef = useRef(archiveStanding)
  standingRef.current = archiveStanding
  const beforeJudgeRef = useRef(beforeJudge)
  beforeJudgeRef.current = beforeJudge
  const judgedRef = useRef(onJudgedCapture)
  judgedRef.current = onJudgedCapture

  useEffect(() => {
    return subscribeCaptureResult((result) => {
      void judgeAfterRefresh(result)
    })

    async function judgeAfterRefresh(result: CaptureResult) {
      // 하드 · 맥스 판정은 노말 기록과 비교하거나 섞지 않게 따로 모은다.
      if (isJudgedCapture(result)) {
        judgedRef.current(result)
        setTabRef.current('capture')
        return
      }
      // V-Archive에서 지우거나 바꾼 기록이 있을 수 있으니 그 버튼 기록을 먼저 다시 읽는다 (최대 3초)
      const before = beforeJudgeRef.current
      if (before) {
        await Promise.race([
          before(result).catch(() => {}),
          new Promise<void>((resolve) => setTimeout(resolve, BEFORE_JUDGE_TIMEOUT_MS)),
        ])
      }
      const { charts, plays } = dataRef.current
      const recordingNow = recordingRef.current
      const graphChartId = recordingNow
        ? recordMissRef.current(result)
        : null
      // recording이 아니면 그래프에 쓰지 않는다 (route가 판정)
      const action = routeCaptureResult(
        result,
        charts,
        plays,
        recordingNow,
        // 미달성이면 위에서 이미 그래프 시도. 달성이면 recording일 때만 시도했어야 함.
        // recordCaptureMiss는 recording 중에만 호출.
        graphChartId,
        (r) => standingRef.current(r),
      )

      // routeCaptureResult는 graph 여부를 graphChartId로만 본다.
      // 달성+recording인데 recordMiss가 실패한 경우 alreadyOnGraph=false.
      // 단, 달성+recording에서 그래프 기록이 아직 안 됐으면 여기서 한 번 더 쓴다.
      if (action.type === 'discard') {
        // 기록 갱신이 아니고 그래프에도 안 들어갔음 → 미갱신 목록에 남긴다
        setUnimproved((prev) =>
          [toCaptureQueueItem(result), ...prev].slice(0, CAPTURE_QUEUE_LIMIT),
        )
        return
      }

      if (action.type === 'graph') {
        // 등록 중이라 이미 그래프에 [미갱신]으로 들어갔다 (미갱신 목록에는 넣지 않음: 중복 추가 방지)
        if (action.tab) setTabRef.current(action.tab)
        return
      }

      if (action.type === 'queue' || action.type === 'graph+queue') {
        // 달성+recording인데 위에서 recordMiss를 이미 호출함 (recordingNow true).
        // route의 alreadyOnGraph는 graphChartId 기준.
        setCaptureQueue((prev) =>
          [action.item, ...prev].slice(0, CAPTURE_QUEUE_LIMIT),
        )
        setTabRef.current(action.tab)
      }
    }
  }, [])

  useEffect(() => {
    return subscribeCaptureNotice((message) => {
      noticeRef.current(message)
    })
  }, [])

  useEffect(() => {
    setCaptureQueue((prev) =>
      refreshCaptureQueueAchievements(prev, data.charts, data.plays),
    )
  }, [data.charts, data.plays])

  useEffect(() => {
    saveCaptureQueue(captureQueue)
  }, [captureQueue])

  useEffect(() => {
    saveUnimprovedCaptures(unimproved)
  }, [unimproved])


  const unimprovedRef = useRef(unimproved)
  unimprovedRef.current = unimproved

  const rejectUnimproved = useCallback((id: string) => {
    setUnimproved((prev) => prev.filter((item) => item.id !== id))
  }, [])

  /** 미갱신 캡쳐를 그래프에 [미갱신] 플레이로 넣는다. 넣었으면 목록에서 뺀다. */
  const addUnimprovedToGraph = useCallback((id: string): boolean => {
    const item = unimprovedRef.current.find((row) => row.id === id)
    if (!item) return false
    const chartId = recordMissRef.current(item)
    if (!chartId) return false
    setUnimproved((prev) => prev.filter((row) => row.id !== id))
    return true
  }, [])

  const rejectCapture = useCallback((id: string) => {
    setCaptureQueue((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const acceptCapture = useCallback(
    (id: string) => {
      setCaptureQueue((prev) => {
        const item = prev.find((row) => row.id === id)
        if (!item) return prev
        acceptCaptureAchievement(item)
        // 그래프 등록 후에도 V-Archive 송신용으로 카드는 남긴다.
        return prev.map((row) =>
          row.id === id ? { ...row, alreadyOnGraph: true } : row,
        )
      })
    },
    [acceptCaptureAchievement],
  )

  /** V-Archive 송신 성공: 카드는 남기고(성과 이미지용) 송신됨으로 표시한다. */
  const markSentCaptures = useCallback((ids: string[]) => {
    if (ids.length === 0) return
    const sent = new Set(ids)
    setCaptureQueue((prev) =>
      prev.map((item) => (sent.has(item.id) ? { ...item, archiveSent: true } : item)),
    )
  }, [])

  /**
   * 예전 카드에 이전 기록(×100, 첫 기록이면 null)과 그 갱신 일시를 채운다. `updates`: 카드 id → 이전 기록.
   * 이미 있는 값은 건드리지 않는다.
   */
  const fillPrevious = useCallback((updates: Map<string, { rate: number | null; at: string | null }>) => {
    if (updates.size === 0) return
    setCaptureQueue((prev) =>
      prev.map((item) => {
        const found = updates.get(item.id)
        if (!item.achievement || !found) return item
        const { previousRate = found.rate, previousAt = found.at } = item.achievement
        return { ...item, achievement: { ...item.achievement, previousRate, previousAt } }
      }),
    )
  }, [])

  /** 성과 카드 일괄 삭제 */
  const clearCaptures = useCallback(() => setCaptureQueue([]), [])
  /** 미갱신 카드 일괄 삭제 */
  const clearUnimproved = useCallback(() => setUnimproved([]), [])

  return {
    captureQueue,
    unimproved,
    rejectUnimproved,
    addUnimprovedToGraph,
    rejectCapture,
    acceptCapture,
    markSentCaptures,
    fillPrevious,
    clearCaptures,
    clearUnimproved,
  }
}
