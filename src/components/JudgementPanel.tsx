import { useMemo, useRef, useState } from 'react'
import type { JudgedCaptures } from '../hooks/useJudgedCaptures'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { confirmDelete } from '../lib/confirmDelete'
import { deriveJudgedCards, deriveUnimprovedCards, type CaptureCardView } from '../lib/capture'
import { renderAchievementImage, saveAchievementImage } from '../lib/capture/achievementImage'
import type { GearSide } from '../lib/settings'
import type { SongIndex } from '../lib/songCatalog'
import { CaptureCard } from './CaptureCard'
import { GearSwitch } from './GearSwitch'
import { JUDGE_CHIP } from '../lib/judgement'
import { JudgementChip } from './JudgementChips'
import { TrashIcon } from './TrashIcon'

function cardLabel(card: CaptureCardView): string {
  const title = card.title ?? '제목 미인식'
  const mode = card.judgement ? JUDGE_CHIP[card.judgement].text : ''
  return card.button && card.difficulty ? `${title} (${card.button} ${card.difficulty} · ${mode})` : title
}

/** 성과(✓ 전) · 미갱신 · 보관함(✓ 후) */
type View = 'judged' | 'unimproved' | 'archive'

interface JudgementPanelProps {
  /** useJudgedCaptures: 성과 · 미갱신 · 보관함 목록과 그 동작 */
  captures: JudgedCaptures
  songIndex: SongIndex
  gear: GearSide
  onGearChange: (gear: GearSide) => void
  /** HARD JUDGEMENT(하판) 설정. 이 탭에만 있다 (버서스 결과 ROI9 판정을 정한다) */
  hardJudgement: boolean
  onHardJudgementChange: (hardJudgement: boolean) => void
  backupDir?: string
}

/**
 * 하드 판정(HJ) · 맥스 판정(MJ) 성과. V-Archive는 판정 모드를 손으로만 넣으므로
 * 노말 그래프·V-Archive 송신과 따로, 판정 모드별 차트로 관리한다 (일반 성과 등록과 같은 모양).
 */
export function JudgementPanel({
  captures,
  songIndex,
  gear,
  onGearChange,
  hardJudgement,
  onHardJudgementChange,
  backupDir,
}: JudgementPanelProps) {
  const [view, setView] = useState<View>('judged')
  const [message, setMessage] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const { confirm, notice, dialog } = useConfirmDialog()

  const cards = useMemo(() => deriveJudgedCards(captures.judged, songIndex), [captures.judged, songIndex])
  // 미갱신 · 보관함 카드는 그 목록을 볼 때만 만든다 (버튼에는 개수만 필요하다)
  const otherCards = useMemo(() => {
    if (view === 'unimproved') return deriveUnimprovedCards(captures.judgedUnimproved, songIndex)
    if (view === 'archive') return deriveJudgedCards(captures.archive, songIndex)
    return []
  }, [view, captures.judgedUnimproved, captures.archive, songIndex])
  const shownCards = view === 'judged' ? cards : otherCards

  const VIEWS: Record<View, { name: string; empty: string; reject: (id: string) => void; clear: () => void }> = {
    judged: {
      name: '성과',
      empty: '아직 HJ · MJ 성과가 없습니다.',
      reject: captures.rejectJudged,
      clear: captures.clearJudged,
    },
    unimproved: {
      name: '미갱신',
      empty: '미갱신 기록이 없습니다.',
      reject: captures.rejectJudgedUnimproved,
      clear: captures.clearJudgedUnimproved,
    },
    archive: {
      name: '보관함',
      empty: '보관함이 비어 있습니다.',
      reject: captures.rejectArchived,
      clear: captures.clearArchive,
    },
  }
  const current = VIEWS[view]
  const toggleView = (target: View) => setView((v) => (v === target ? 'judged' : target))

  async function exportImage() {
    if (exporting || shownCards.length === 0 || !mainRef.current) return
    setExporting(true)
    try {
      const now = new Date()
      const blob = await renderAchievementImage(shownCards, mainRef.current, now)
      const saved = await saveAchievementImage(blob, backupDir, now)
      setMessage(`성과 이미지를 저장했습니다: ${saved}`)
    } catch (e) {
      setMessage(`성과 이미지를 저장하지 못했습니다: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setExporting(false)
    }
  }

  async function withBusy(card: CaptureCardView, run: () => Promise<void>) {
    if (busyId) return
    setBusyId(card.id)
    try {
      await run()
    } finally {
      setBusyId(null)
    }
  }

  const confirmAccept = (card: CaptureCardView) =>
    withBusy(card, async () => {
      const ok = await confirm({
        title: 'HJ · MJ 기록 등록',
        message: `"${cardLabel(card)}" 기록을 보관함으로 옮기시겠습니까?
등록 시작 중이면 하판 · 맥저 그래프에도 등록합니다.`,
        okLabel: '등록',
      })
      if (ok) captures.acceptJudged(card.id)
    })

  const confirmReject = (card: CaptureCardView) =>
    withBusy(card, async () => {
      await confirmDelete(confirm, notice, () => current.reject(card.id))
    })

  async function confirmClearAll() {
    const count = shownCards.length
    if (count === 0) return
    const ok = await confirm({
      title: `${current.name} 일괄 삭제`,
      message:
        `${current.name} 카드 ${count}건을 모두 삭제하시겠습니까?` +
        (view === 'judged' ? '\n아직 그래프에 등록하지 않은 카드입니다.' : '') +
        (view === 'archive' ? '\n그래프에 등록한 기록은 지워지지 않습니다.' : ''),
      okLabel: '삭제',
    })
    if (!ok) return
    current.clear()
    setMessage(null)
  }

  return (
    <main className="main capture-register-main judgement-panel" ref={mainRef}>
      <header className="main-head">
        <div>
          <p className="eyebrow">DrillMAX → HARD · MAX JUDGEMENT</p>
          <h1 className="judgement-title">
            <JudgementChip kind="HARD" />
            <JudgementChip kind="MAX" />
            성과
          </h1>
        </div>
        <div className="capture-options">
          <GearSwitch gear={gear} onChange={onGearChange} />
          <label className="right-gear-check hard-judgement-check" title="하드 판정으로 플레이하면 체크하세요.">
            <input
              type="checkbox"
              checked={hardJudgement}
              onChange={(e) => onHardJudgementChange(e.target.checked)}
            />
            HARD JUDGEMENT
          </label>
        </div>
        <div className="capture-stats" aria-label="기록 갱신 수">
          <div className="overview-kpi accent-best">
            <span className="score-label">BEST</span>
            <span className="score-value mono">{cards.length}</span>
          </div>
          <div className="overview-kpi accent-mc">
            <span className="score-label">MC</span>
            <span className="score-value mono">{cards.filter((c) => c.comboKind === 'MaxCombo').length}</span>
          </div>
          <div className="overview-kpi accent-pp">
            <span className="score-label">PP</span>
            <span className="score-value mono">{cards.filter((c) => c.comboKind === 'PerfectPlay').length}</span>
          </div>
        </div>
        <div className="main-actions capture-register-actions">
          <button
            type="button"
            className="btn-icon btn-icon-danger"
            aria-label={`${current.name} 일괄 삭제`}
            title={`${current.name} 일괄 삭제`}
            disabled={shownCards.length === 0}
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
            className={`btn-ghost capture-unimproved-toggle${view === 'unimproved' ? ' on' : ''}`}
            aria-pressed={view === 'unimproved'}
            title="HJ · MJ로 인식했지만 기록 갱신이 아니었던 곡"
            onClick={() => toggleView('unimproved')}
          >
            미갱신 {captures.judgedUnimproved.length}
          </button>
          <button
            type="button"
            className={`btn-ghost capture-unimproved-toggle${view === 'archive' ? ' on' : ''}`}
            aria-pressed={view === 'archive'}
            title="✓로 등록한 HJ · MJ 성과. V-Archive에 판정 모드 등록이 생길 때까지 여기 모아 둡니다."
            onClick={() => toggleView('archive')}
          >
            보관함 {captures.archive.length}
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
        </div>
      </div>
      {message ? <p className="capture-register-send-msg">{message}</p> : null}
      <p className="judgement-lead">
        V-Archive는 하드 · 맥스 판정을 직접 입력해야 해서, 판정 모드별 내 기록과 비교해 따로 관리합니다. ✓를 누르면
        카드가 보관함으로 옮겨지고, 등록 시작 중이면 하판 · 맥저 차트 그래프(전체 성과 · 단일 곡 기록)에도 들어갑니다.
      </p>

      {shownCards.length === 0 ? (
        <div className="capture-register-empty">{current.empty}</div>
      ) : (
        <div className="capture-card-list">
          {shownCards.map((card) => (
            <CaptureCard
              key={card.id}
              card={card}
              acceptLabel="보관함으로 (등록 시작 중이면 그래프에도 등록)"
              // ✓는 아직 등록하지 않은 성과 목록에만 있다
              onAccept={view === 'judged' ? () => void confirmAccept(card) : undefined}
              onReject={() => void confirmReject(card)}
            />
          ))}
        </div>
      )}
      {dialog}
    </main>
  )
}
