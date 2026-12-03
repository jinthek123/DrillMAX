import type { GearSide } from '../lib/settings'
import { HjmjArchiveLabel } from './HjmjArchiveLabel'
import { useEffect, useMemo, useRef, useState } from 'react'
import { describeDjClassChange, loadDjClasses, type DjClassMap } from '../lib/archiveApi'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import type { JudgedCaptures } from '../hooks/useJudgedCaptures'
import { loadWriteAccount, uploadCaptureQueue } from '../lib/archiveUpload'
import { confirmDelete } from '../lib/confirmDelete'
import {
  captureButtonMode,
  isJudgedCapture,
  deriveCaptureCards,
  deriveJudgedCards,
  deriveUnimprovedCards,
  type CaptureCardView,
  type CaptureQueueItem,
} from '../lib/capture'
import { JUDGE_CHIP } from '../lib/judge'
import type { ShortcutBindings } from '../lib/shortcuts'
import type { SongIndex, SongSyncStatus } from '../lib/songCatalog'
import { SongSyncFooter } from './SongSyncFooter'
import {
  renderAchievementImage,
  saveAchievementImage,
} from '../lib/capture/achievementImage'
import type { Chart, Play } from '../types'
import { CaptureCard } from './CaptureCard'
import { DjPromotionCard } from './DjPromotionCard'
import {
  findDjClassPromotions,
  loadPromotionEvents,
  savePromotionEvents,
  type DjClassPromotionEvent,
} from '../lib/djClass'
import { TrashIcon } from './TrashIcon'
import { HotkeyOptionsModal } from './HotkeyOptionsModal'

function cardLabel(card: CaptureCardView): string {
  const title = card.title ?? '제목 미인식'
  const mode = card.judge ? ` · ${JUDGE_CHIP[card.judge].text}` : ''
  const pattern =
    card.button && card.difficulty
      ? `${card.button} ${card.difficulty}${mode}`
      : null
  return pattern ? `${title} (${pattern})` : title
}

/** 최근 캡쳐가 위로 (노말 · 하판 · 맥저 카드를 한 목록에 섞는다) */
function newestFirst(a: CaptureCardView, b: CaptureCardView) {
  return Date.parse(b.capturedAt) - Date.parse(a.capturedAt)
}

/** 성과(✓ 전) · 미갱신 · HJMJ 성과 보관함(하판 · 맥저 ✓ 후) */
type View = 'cards' | 'unimproved' | 'archive'

interface CaptureRegisterPanelProps {
  shortcuts: ShortcutBindings
  captureDisplay: number
  onSaveCaptureOptions: (
    shortcuts: ShortcutBindings,
    captureDisplay: number,
  ) => void | Promise<void>
  onAccept: (id: string) => void
  onReject: (id: string) => void
  onSent: (ids: string[]) => void
  /** 성과 카드 일괄 삭제 */
  onClearCaptures: () => void
  /** 미갱신 카드 일괄 삭제 */
  onClearUnimproved: () => void
  results: CaptureQueueItem[]
  /** 캡쳐 단축키로 인식했지만 기록 갱신이 아니었던 캡쳐 */
  unimproved: CaptureQueueItem[]
  onRejectUnimproved: (id: string) => void
  /** 미갱신 캡쳐를 그래프에 [미갱신]으로 넣는다. 성공하면 true */
  onAddUnimprovedToGraph: (id: string) => boolean
  /** 하판 · 맥저 성과 · 미갱신 · 보관함 (예전 HJMJ 성과 탭) */
  judged: JudgedCaptures
  songIndex: SongIndex
  /** 최신 서열표 상수 불러오기 (V-Archive songs.json, 1시간에 한 번) */
  onRefreshSongs: () => Promise<SongSyncStatus>
  /** 기어 위치 L / C / R (톱니바퀴 캡쳐 옵션 안) */
  gear: GearSide
  onGearChange: (gear: GearSide) => void
  /** 데이터 폴더 (성과 이미지는 그 옆 `성과` 폴더에 저장) */
  backupDir?: string
  charts: Chart[]
  plays: Play[]
}

export function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.24l2.39-.96c.49.41 1.04.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.25.1.54 0 .68-.24l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  )
}

/** DEV 확인용 (임시): 승급 카드 예시를 한 번만 넣는다. 배포 빌드에서는 아무것도 안 한다. */
const DEV_DEMO_PROMO_KEY = 'drillmax-dev-demo-promo-shown'
function withDevDemoPromotion(events: DjClassPromotionEvent[]): DjClassPromotionEvent[] {
  if (!import.meta.env.DEV) return events
  try {
    if (localStorage.getItem(DEV_DEMO_PROMO_KEY)) return events
    localStorage.setItem(DEV_DEMO_PROMO_KEY, '1')
  } catch {
    return events
  }
  const at = new Date().toISOString()
  const next = [
    { id: `promo-dev-${at}`, at, items: [{ button: '4B' as const, from: 'SHOWSTOPPER I', to: 'BEAT MAESTRO IV' }] },
    ...events,
  ]
  savePromotionEvents(next)
  return next
}

export function CaptureRegisterPanel({
  shortcuts,
  captureDisplay,
  onSaveCaptureOptions,
  onAccept,
  onReject,
  onSent,
  onClearCaptures,
  onClearUnimproved,
  results,
  unimproved,
  onRejectUnimproved,
  onAddUnimprovedToGraph,
  judged,
  songIndex,
  onRefreshSongs,
  gear,
  onGearChange,
  backupDir,
  charts,
  plays,
}: CaptureRegisterPanelProps) {
  const [view, setView] = useState<View>('cards')
  const toggleView = (target: View) => setView((v) => (v === target ? 'cards' : target))
  const [hotkeyOpen, setHotkeyOpen] = useState(false)
  const [sending, setSending] = useState(false)
  /** 버튼별 DJ CLASS (V-ARCHIVE). 화면에는 안 그리고 송신 전후 비교(승급 카드)에 쓴다. 못 받으면 null */
  const [djClasses, setDjClasses] = useState<DjClassMap | null>(null)
  useEffect(() => {
    let cancel = false
    void loadDjClasses()
      .then((map) => {
        if (!cancel) setDjClasses(map)
      })
      .catch(() => {})
    return () => {
      cancel = true
    }
  }, [])
  /** 송신 뒤 DJ CLASS 승급 축하 카드 (닫을 때까지 남는다) */
  const [promotions, setPromotions] = useState<DjClassPromotionEvent[]>(() => withDevDemoPromotion(loadPromotionEvents()))
  const closePromotion = (id: string) => {
    setPromotions((prev) => {
      const next = prev.filter((e) => e.id !== id)
      savePromotionEvents(next)
      return next
    })
  }
  const [sendMsg, setSendMsg] = useState<string | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()

  // 성과: 노말 + 하판 · 맥저 (최근 캡쳐가 위)
  const normalCards = useMemo(
    () =>
      deriveCaptureCards(
        results.filter((item) => !isJudgedCapture(item)),
        songIndex,
        charts,
        plays,
      ),
    [results, songIndex, charts, plays],
  )
  const judgedCards = useMemo(() => deriveJudgedCards(judged.judged, songIndex), [judged.judged, songIndex])
  const cards = useMemo(() => [...normalCards, ...judgedCards].sort(newestFirst), [normalCards, judgedCards])

  // 미갱신 · 보관함 카드는 그 목록을 볼 때만 만든다 (버튼에는 개수만 필요하다)
  const normalUnimproved = useMemo(
    () => unimproved.filter((item) => !isJudgedCapture(item)),
    [unimproved],
  )
  const unimprovedCount = normalUnimproved.length + judged.judgedUnimproved.length
  const unimprovedCards = useMemo(() => {
    if (view !== 'unimproved') return []
    return [
      ...deriveUnimprovedCards(normalUnimproved, songIndex),
      ...deriveUnimprovedCards(judged.judgedUnimproved, songIndex),
    ].sort(newestFirst)
  }, [view, normalUnimproved, judged.judgedUnimproved, songIndex])
  const archiveCards = useMemo(
    () => (view === 'archive' ? deriveJudgedCards(judged.archive, songIndex) : []),
    [view, judged.archive, songIndex],
  )

  // V-Archive 송신: 노말 + 하판 · 맥저(성과 목록 · 보관함). 이미 송신한 카드는 다시 보내지 않는다.
  const pendingCards = normalCards.filter((card) => !card.sent)
  const pendingJudged = judged.judged.filter((item) => !item.archiveSent)
  const pendingArchived = judged.archive.filter((item) => !item.archiveSent)
  const pendingJudgedCount = pendingJudged.length + pendingArchived.length
  const canSend = pendingCards.length + pendingJudgedCount > 0 && !sending
  // 지금 성과 목록의 기록 갱신 수 (BEST 전체, 그중 MC·PP)
  const bestCount = cards.filter((card) => card.isBest).length
  const mcCount = cards.filter((card) => card.isBest && card.comboKind === 'MaxCombo').length
  const ppCount = cards.filter((card) => card.isBest && card.comboKind === 'PerfectPlay').length
  const mainRef = useRef<HTMLElement>(null)
  const [exporting, setExporting] = useState(false)
  // 지금 보이는 목록을 그대로 한 장으로
  const shownCards = view === 'cards' ? cards : view === 'unimproved' ? unimprovedCards : archiveCards
  // 승급 축하 카드도 성과 이미지 맨 위에 함께 (성과 목록일 때만)
  const shownPromotions = view === 'cards' ? promotions : []
  const viewName = view === 'cards' ? '성과' : view === 'unimproved' ? '미갱신' : 'HJMJ 성과 보관함'
  const shownCount =
    view === 'cards' ? cards.length : view === 'unimproved' ? unimprovedCount : judged.archive.length

  async function exportImage() {
    if (exporting || (shownCards.length === 0 && shownPromotions.length === 0) || !mainRef.current) return
    setExporting(true)
    try {
      const now = new Date()
      const blob = await renderAchievementImage(shownCards, mainRef.current, now, shownPromotions)
      const saved = await saveAchievementImage(blob, backupDir, now)
      setSendMsg(`성과 이미지를 저장했습니다: ${saved}`)
    } catch (e) {
      setSendMsg(`성과 이미지를 저장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setExporting(false)
    }
  }

  async function withBusy(card: CaptureCardView, run: () => Promise<void>) {
    if (confirmingId) return
    setConfirmingId(card.id)
    try {
      await run()
    } finally {
      setConfirmingId(null)
    }
  }

  const confirmAccept = (card: CaptureCardView) =>
    withBusy(card, async () => {
      if (card.judge) {
        // 하판 · 맥저: 보관함으로 (차트 등록 시작 중이면 그 판정 모드 그래프에도)
        const ok = await confirm({
          title: 'HJ · MJ 기록 등록',
          message: `"${cardLabel(card)}" 기록을 HJMJ 성과 보관함으로 옮기시겠습니까?
차트 등록 시작 중이면 하판 · 맥저 그래프에도 등록합니다.`,
          okLabel: '등록',
        })
        if (ok) judged.acceptJudged(card.id)
        return
      }
      const queued = results.find((row) => row.id === card.id)
      const ok = await confirm({
        title: '기록 등록',
        message: `"${cardLabel(card)}" 기록을 그래프에 등록하시겠습니까?`,
        okLabel: '등록',
      })
      if (!ok) return
      onAccept(card.id)
      if (queued?.alreadyOnGraph) {
        await notice({
          title: '기록 등록',
          message: '이미 그래프에 등록되어 있는 성과입니다!',
        })
      }
    })

  const confirmReject = (card: CaptureCardView) =>
    withBusy(card, async () => {
      await confirmDelete(confirm, notice, () => {
        if (view === 'archive') judged.rejectArchived(card.id)
        else if (view === 'unimproved') {
          if (card.judge) judged.rejectJudgedUnimproved(card.id)
          else onRejectUnimproved(card.id)
        } else if (card.judge) judged.rejectJudged(card.id)
        else onReject(card.id)
      })
    })

  const confirmAddUnimproved = (card: CaptureCardView) =>
    withBusy(card, async () => {
      const ok = await confirm({
        title: '그래프에 추가',
        message: `"${cardLabel(card)}" 기록을 그래프에 [미갱신]으로 추가하시겠습니까?`,
        okLabel: '추가',
      })
      if (!ok) return
      if (!onAddUnimprovedToGraph(card.id)) {
        await notice({
          title: '그래프에 추가',
          message: '곡·버튼·난이도·정확도를 모두 알아야 그래프에 추가할 수 있습니다.',
        })
      }
    })

  /** 지금 보는 목록(성과 · 미갱신 · 보관함)을 한 번에 지운다. */
  async function confirmClearAll() {
    if (shownCount === 0) return
    const unsent =
      view === 'cards'
        ? pendingCards.length + pendingJudged.length
        : view === 'archive'
          ? pendingArchived.length
          : 0
    const ok = await confirm({
      title: `${viewName} 일괄 삭제`,
      message:
        `${viewName} 카드 ${shownCount}건을 모두 삭제하시겠습니까?` +
        (unsent > 0 ? `\n아직 V-Archive로 송신하지 않은 카드 ${unsent}건도 함께 지워집니다.` : '') +
        (view === 'archive' ? '\n그래프에 등록한 기록은 지워지지 않습니다.' : ''),
      okLabel: '삭제',
    })
    if (!ok) return
    if (view === 'cards') {
      onClearCaptures()
      judged.clearJudged()
    } else if (view === 'unimproved') {
      onClearUnimproved()
      judged.clearJudgedUnimproved()
    } else judged.clearArchive()
    setSendMsg(null)
  }

  async function sendToArchive() {
    if (!canSend) return
    const count = pendingCards.length + pendingJudgedCount
    const ok = await confirm({
      title: 'V-ARCHIVE 송신',
      message:
        `V-ARCHIVE로 갱신한 기록 ${count}건을 송신하시겠습니까?` +
        (pendingJudgedCount > 0
          ? `\n노말 ${pendingCards.length}건 · HJ · MJ ${pendingJudgedCount}건` +
            (pendingArchived.length > 0 ? ` (보관함 ${pendingArchived.length}건 포함)` : '')
          : ''),
      okLabel: '송신',
    })
    if (!ok) return

    const auth = loadWriteAccount()
    if (!auth) {
      await notice({
        title: 'V-ARCHIVE 송신',
        message:
          'account.txt가 등록되어 있지 않습니다.\n왼쪽 위 신분증 아이콘(V-ARCHIVE 연동 설정)에서 account.txt를 등록해 주세요.',
      })
      return
    }

    setSending(true)
    setSendMsg(null)
    try {
      const normalItems = results.filter((r) => pendingCards.some((c) => c.id === r.id))
      const queueItems = [...normalItems, ...pendingJudged, ...pendingArchived]
      // 송신 직전 DJ CLASS: 받아 둔 값 (실패해도 송신은 한다)
      const buttons = [
        ...new Set(normalItems.map((item) => captureButtonMode(item.button)).filter((b) => b != null)),
      ]
      const before = await loadDjClasses(buttons).catch(() => djClasses)
      const detailed = await uploadCaptureQueue(queueItems, songIndex, auth)
      // 송신 직후 DJ CLASS: 바뀐 버튼을 알려 준다
      const after = detailed.ok > 0 ? await loadDjClasses(buttons, { fresh: true }).catch(() => null) : null
      if (after) setDjClasses((prev) => ({ ...(prev ?? {}), ...after }))
      const djLines = describeDjClassChange(before, after, buttons)
      // 승급(예: MIDDLEMAN III → II, SHOWSTOPPER I → BEAT MAESTRO IV)이면 성과 위에 축하 카드
      const promoted = findDjClassPromotions(before, after, buttons)
      if (promoted.length > 0) {
        const at = new Date().toISOString()
        setPromotions((prev) => {
          const next = [{ id: `promo-${at}`, at, items: promoted }, ...prev]
          savePromotionEvents(next)
          return next
        })
      }
      const sentIds = detailed.results
        .map((r, i) => (r.ok ? queueItems[i].id : null))
        .filter((id): id is string => id != null)
      if (sentIds.length > 0) {
        // onSent는 노말 카드만 V-Archive 최고 기록에 반영한다 (하판 · 맥저 점수가 섞이지 않게)
        const normalIds = new Set(normalItems.map((item) => item.id))
        onSent(sentIds.filter((id) => normalIds.has(id)))
        judged.markJudgedSent(sentIds.filter((id) => !normalIds.has(id)))
      }

      const djText = djLines.length > 0 ? `\n${djLines.join('\n')}` : ''
      if (detailed.fail === 0) {
        setSendMsg([`V-ARCHIVE 송신 완료 ${detailed.ok}건`, ...djLines].join(' · '))
        await notice({
          title: 'V-ARCHIVE 송신',
          message: `송신 완료 ${detailed.ok}건${djText}`,
        })
      } else {
        const firstFail = detailed.results.find((r) => !r.ok)
        const msg =
          `송신 ${detailed.ok}건 성공 · ${detailed.fail}건 실패` +
          (firstFail?.message ? `\n${firstFail.title}: ${firstFail.message}` : '') +
          djText
        setSendMsg(msg.replace(/\n/g, ' · '))
        await notice({ title: 'V-ARCHIVE 송신', message: msg })
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : '송신 실패'
      setSendMsg(msg)
      await notice({ title: 'V-ARCHIVE 송신', message: msg })
    } finally {
      setSending(false)
    }
  }

  const emptyText =
    view === 'cards'
      ? '아직 확인할 캡쳐가 없습니다.'
      : view === 'unimproved'
        ? '미갱신 기록이 없습니다.'
        : 'HJMJ 성과 보관함이 비어 있습니다.'

  return (
    <main className="main capture-register-main" ref={mainRef}>
      <header className="main-head capture-register-head">
        <div className="capture-register-head-row capture-head-row">
        <div className="capture-head-title">
          <p className="eyebrow">DrillMAX → V-Archive</p>
          <h1>성과 등록</h1>
        </div>
        <div className="capture-stats" aria-label="기록 갱신 수">
          <div className="overview-kpi accent-best">
            <span className="score-label">BEST</span>
            <span className="score-value mono">{bestCount}</span>
          </div>
          <div className="overview-kpi accent-mc">
            <span className="score-label">MC</span>
            <span className="score-value mono">{mcCount}</span>
          </div>
          <div className="overview-kpi accent-pp">
            <span className="score-label">PP</span>
            <span className="score-value mono">{ppCount}</span>
          </div>
        </div>
        <div className="main-actions capture-register-actions">
          <button
            type="button"
            className="btn-icon"
            aria-label="캡쳐 옵션 (단축키 · 디스플레이 · GEAR)"
            title="캡쳐 옵션 (단축키 · 디스플레이 · GEAR)"
            onClick={() => setHotkeyOpen(true)}
          >
            <GearIcon />
          </button>
          <button
            type="button"
            className="btn-icon btn-icon-danger"
            aria-label={`${viewName} 일괄 삭제`}
            title={`${viewName} 일괄 삭제`}
            disabled={shownCount === 0}
            onClick={() => void confirmClearAll()}
          >
            <TrashIcon />
          </button>
        </div>
        </div>
      </header>
      <div className="capture-register-toolbar">
        <div className="capture-register-buttons">
          <button
            type="button"
            className={`btn-ghost capture-unimproved-toggle${view === 'unimproved' ? ' on' : ''}`}
            aria-pressed={view === 'unimproved'}
            title="캡쳐 단축키로 인식했지만 기록 갱신이 아니었던 곡 (노말 · HJ · MJ)"
            onClick={() => toggleView('unimproved')}
          >
            미갱신 {unimprovedCount}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={exporting || (shownCards.length === 0 && shownPromotions.length === 0)}
            title="지금 보이는 카드(성과 목록이면 승급 카드 포함)를 한 장의 이미지(.png)로 성과 폴더에 저장"
            onClick={() => void exportImage()}
          >
            {exporting ? '저장 중…' : '이미지로 저장'}
          </button>
          <button
            type="button"
            className={`btn-ghost capture-unimproved-toggle${view === 'archive' ? ' on' : ''}`}
            aria-pressed={view === 'archive'}
            title="✓로 등록한 HJ · MJ 성과를 모아 둡니다."
            onClick={() => toggleView('archive')}
          >
            <HjmjArchiveLabel count={judged.archive.length} />
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!canSend}
            title="아직 보내지 않은 노말 · HJ · MJ 성과를 송신합니다 (보관함 포함)"
            onClick={() => {
              void sendToArchive()
            }}
          >
            {sending ? '송신 중…' : 'V-Archive 송신'}
          </button>
        </div>
      </div>
      {sendMsg ? <p className="capture-register-send-msg">{sendMsg}</p> : null}

      {shownCards.length === 0 && shownPromotions.length === 0 ? (
        <div className="capture-register-empty">{emptyText}</div>
      ) : (
        <div className="capture-card-list">
          {/* 승급 축하 카드도 다른 카드처럼 목록(스크롤) 안 맨 위 */}
          {shownPromotions.map((event) => (
            <DjPromotionCard key={event.id} event={event} onClose={() => closePromotion(event.id)} />
          ))}
          {shownCards.map((card) => (
            <CaptureCard
              key={card.id}
              card={card}
              acceptLabel={
                view === 'unimproved'
                  ? '그래프에 추가'
                  : card.judge
                    ? 'HJMJ 성과 보관함으로 (차트 등록 시작 중이면 그래프에도 등록)'
                    : undefined
              }
              onAccept={
                view === 'cards'
                  ? () => void confirmAccept(card)
                  : view === 'unimproved' && !card.judge
                    ? () => void confirmAddUnimproved(card)
                    : undefined
              }
              onReject={() => void confirmReject(card)}
            />
          ))}
        </div>
      )}

      <SongSyncFooter onRefresh={onRefreshSongs} />

      <HotkeyOptionsModal
        open={hotkeyOpen}
        initial={shortcuts}
        initialCaptureDisplay={captureDisplay}
        gear={gear}
        onGearChange={onGearChange}
        onClose={() => setHotkeyOpen(false)}
        onSave={async (nextShortcuts, nextDisplay) => {
          await onSaveCaptureOptions(nextShortcuts, nextDisplay)
          setHotkeyOpen(false)
        }}
      />
      {dialog}
    </main>
  )
}
