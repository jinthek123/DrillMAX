import { GearSwitch } from './GearSwitch'
import type { GearSide } from '../lib/settings'
import { useMemo, useRef, useState } from 'react'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { loadWriteAccount, uploadCaptureQueue } from '../lib/archiveUpload'
import { confirmDelete } from '../lib/confirmDelete'
import {
  isJudgedCapture,
  deriveCaptureCards,
  deriveUnimprovedCards,
  type CaptureCardView,
  type CaptureQueueItem,
} from '../lib/capture'
import type { ShortcutBindings } from '../lib/shortcuts'
import type { SongIndex, SongSyncStatus } from '../lib/songCatalog'
import { SongSyncFooter } from './SongSyncFooter'
import {
  renderAchievementImage,
  saveAchievementImage,
} from '../lib/capture/achievementImage'
import type { Chart, Play } from '../types'
import { CaptureCard } from './CaptureCard'
import { TrashIcon } from './TrashIcon'
import { HotkeyOptionsModal } from './HotkeyOptionsModal'

function cardLabel(card: CaptureCardView): string {
  const title = card.title ?? '제목 미인식'
  const pattern =
    card.button && card.difficulty
      ? `${card.button} ${card.difficulty}`
      : null
  return pattern ? `${title} (${pattern})` : title
}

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
  /** Insert로 인식했지만 기록 갱신이 아니었던 캡쳐 */
  unimproved: CaptureQueueItem[]
  onRejectUnimproved: (id: string) => void
  /** 미갱신 캡쳐를 그래프에 [미갱신]으로 넣는다. 성공하면 true */
  onAddUnimprovedToGraph: (id: string) => boolean
  songIndex: SongIndex
  /** 최신 서열표 상수 불러오기 (V-Archive songs.json, 1시간에 한 번) */
  onRefreshSongs: () => Promise<SongSyncStatus>
  /** 기어 위치 L / C / R */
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
  songIndex,
  onRefreshSongs,
  gear,
  onGearChange,
  backupDir,
  charts,
  plays,
}: CaptureRegisterPanelProps) {
  const [showUnimproved, setShowUnimproved] = useState(false)
  const [hotkeyOpen, setHotkeyOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendMsg, setSendMsg] = useState<string | null>(null)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const { confirm, notice, dialog } = useConfirmDialog()
  const cards = useMemo(
    () =>
      deriveCaptureCards(
        results.filter((item) => !isJudgedCapture(item)),
        songIndex,
        charts,
        plays,
      ),
    [results, songIndex, charts, plays],
  )
  const unimprovedCards = useMemo(
    () =>
      deriveUnimprovedCards(
        unimproved.filter((item) => !isJudgedCapture(item)),
        songIndex,
      ),
    [unimproved, songIndex],
  )
  // 이미 송신한 카드는 남겨 두되(성과 이미지용) 다시 보내지 않는다
  const pendingCards = cards.filter((card) => !card.sent)
  const canSend = pendingCards.length > 0 && !sending
  // 지금 성과 목록의 기록 갱신 수 (BEST 전체, 그중 MC·PP)
  const bestCount = cards.filter((card) => card.isBest).length
  const mcCount = cards.filter((card) => card.isBest && card.comboKind === 'MaxCombo').length
  const ppCount = cards.filter((card) => card.isBest && card.comboKind === 'PerfectPlay').length
  const mainRef = useRef<HTMLElement>(null)
  const [exporting, setExporting] = useState(false)
  // 지금 보이는 목록(성과 또는 미갱신)을 그대로 한 장으로
  const shownCards = showUnimproved ? unimprovedCards : cards

  async function exportImage() {
    if (exporting || shownCards.length === 0 || !mainRef.current) return
    setExporting(true)
    try {
      const now = new Date()
      const blob = await renderAchievementImage(shownCards, mainRef.current, now)
      const saved = await saveAchievementImage(blob, backupDir, now)
      setSendMsg(`성과 이미지를 저장했습니다: ${saved}`)
    } catch (e) {
      setSendMsg(`성과 이미지를 저장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setExporting(false)
    }
  }

  async function confirmAccept(card: CaptureCardView) {
    if (confirmingId) return
    setConfirmingId(card.id)
    try {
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
    } finally {
      setConfirmingId(null)
    }
  }

  async function confirmReject(card: CaptureCardView) {
    if (confirmingId) return
    setConfirmingId(card.id)
    try {
      await confirmDelete(confirm, notice, () => onReject(card.id))
    } finally {
      setConfirmingId(null)
    }
  }

  async function confirmAddUnimproved(card: CaptureCardView) {
    if (confirmingId) return
    setConfirmingId(card.id)
    try {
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
    } finally {
      setConfirmingId(null)
    }
  }

  async function confirmRejectUnimproved(card: CaptureCardView) {
    if (confirmingId) return
    setConfirmingId(card.id)
    try {
      await confirmDelete(confirm, notice, () => onRejectUnimproved(card.id))
    } finally {
      setConfirmingId(null)
    }
  }

  /** 지금 보는 목록(성과 또는 미갱신)을 한 번에 지운다. */
  async function confirmClearAll() {
    const unimprovedView = showUnimproved
    const count = unimprovedView ? unimprovedCards.length : cards.length
    if (count === 0) return
    const unsent = unimprovedView ? 0 : pendingCards.length
    const ok = await confirm({
      title: unimprovedView ? '미갱신 일괄 삭제' : '성과 일괄 삭제',
      message:
        `${unimprovedView ? '미갱신' : '성과'} 카드 ${count}건을 모두 삭제하시겠습니까?` +
        (unsent > 0 ? `\n아직 V-Archive로 송신하지 않은 카드 ${unsent}건도 함께 지워집니다.` : ''),
      okLabel: '삭제',
    })
    if (!ok) return
    if (unimprovedView) onClearUnimproved()
    else onClearCaptures()
    setSendMsg(null)
  }

  async function sendToArchive() {
    if (!canSend) return
    const count = pendingCards.length
    const ok = await confirm({
      title: 'V-ARCHIVE 송신',
      message: `V-ARCHIVE로 갱신한 기록 ${count}건을 송신하시겠습니까?`,
      okLabel: '송신',
    })
    if (!ok) return

    const auth = loadWriteAccount()
    if (!auth) {
      await notice({
        title: 'V-ARCHIVE 송신',
        message:
          'account.txt가 등록되어 있지 않습니다.\n오른쪽 위 톱니바퀴(캡쳐 옵션)에서 account.txt를 등록해 주세요.',
      })
      return
    }

    setSending(true)
    setSendMsg(null)
    try {
      const queueItems = results.filter((r) => pendingCards.some((c) => c.id === r.id))
      const detailed = await uploadCaptureQueue(queueItems, songIndex, auth)
      const sentIds = detailed.results
        .map((r, i) => (r.ok ? queueItems[i].id : null))
        .filter((id): id is string => id != null)
      if (sentIds.length > 0) onSent(sentIds)

      if (detailed.fail === 0) {
        setSendMsg(`V-ARCHIVE 송신 완료 ${detailed.ok}건`)
        await notice({
          title: 'V-ARCHIVE 송신',
          message: `송신 완료 ${detailed.ok}건`,
        })
      } else {
        const firstFail = detailed.results.find((r) => !r.ok)
        const msg =
          `송신 ${detailed.ok}건 성공 · ${detailed.fail}건 실패` +
          (firstFail?.message ? `\n${firstFail.title}: ${firstFail.message}` : '')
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

  return (
    <main className="main capture-register-main" ref={mainRef}>
      <header className="main-head">
        <div>
          <p className="eyebrow">DrillMAX → V-Archive</p>
          <h1>성과 등록</h1>
        </div>
        <div className="capture-options">
          <GearSwitch gear={gear} onChange={onGearChange} />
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
            aria-label="캡쳐 옵션"
            title="캡쳐 옵션"
            onClick={() => setHotkeyOpen(true)}
          >
            <GearIcon />
          </button>
          <button
            type="button"
            className="btn-icon btn-icon-danger"
            aria-label={showUnimproved ? '미갱신 일괄 삭제' : '성과 일괄 삭제'}
            title={showUnimproved ? '미갱신 일괄 삭제' : '성과 일괄 삭제'}
            disabled={(showUnimproved ? unimprovedCards.length : cards.length) === 0}
            onClick={() => void confirmClearAll()}
          >
            <TrashIcon />
          </button>
        </div>
      </header>
      <div className="capture-register-toolbar">
        <div className="capture-register-buttons">
          <button
            type="button"
            className={`btn-ghost capture-unimproved-toggle${showUnimproved ? ' on' : ''}`}
            aria-pressed={showUnimproved}
            title="Insert로 인식했지만 기록 갱신이 아니었던 곡"
            onClick={() => setShowUnimproved((v) => !v)}
          >
            미갱신 {unimprovedCards.length}
          </button>
          <button
            type="button"
            className="btn-ghost"
            disabled={exporting || shownCards.length === 0}
            title="지금 보이는 성과 카드를 한 장의 이미지(.png)로 성과 폴더에 저장"
            onClick={() => void exportImage()}
          >
            {exporting ? '저장 중…' : '이미지로 저장'}
          </button>
          <button
          type="button"
          className="btn-primary"
          disabled={!canSend}
          onClick={() => {
            void sendToArchive()
          }}
        >
          {sending ? '송신 중…' : 'V-Archive 송신'}
          </button>
        </div>
      </div>
      {sendMsg ? <p className="capture-register-send-msg">{sendMsg}</p> : null}

      {showUnimproved ? (
        unimprovedCards.length === 0 ? (
          <div className="capture-register-empty">미갱신 기록이 없습니다.</div>
        ) : (
          <div className="capture-card-list">
            {unimprovedCards.map((card) => (
              <CaptureCard
                key={card.id}
                card={card}
                acceptLabel="그래프에 추가"
                onAccept={() => {
                  void confirmAddUnimproved(card)
                }}
                onReject={() => {
                  void confirmRejectUnimproved(card)
                }}
              />
            ))}
          </div>
        )
      ) : cards.length === 0 ? (
        <div className="capture-register-empty">아직 확인할 캡쳐가 없습니다.</div>
      ) : (
        <div className="capture-card-list">
          {cards.map((card) => (
            <CaptureCard
              key={card.id}
              card={card}
              onAccept={() => {
                void confirmAccept(card)
              }}
              onReject={() => {
                void confirmReject(card)
              }}
            />
          ))}
        </div>
      )}

      <SongSyncFooter onRefresh={onRefreshSongs} />

      <HotkeyOptionsModal
        open={hotkeyOpen}
        initial={shortcuts}
        initialCaptureDisplay={captureDisplay}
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
