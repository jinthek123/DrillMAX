import { useEffect, useState } from 'react'
import {
  listCaptureDisplays,
  pauseCaptureShortcut,
  resumeCaptureShortcut,
  type CaptureDisplayInfo,
} from '../lib/applyCaptureShortcut'
import {
  acceleratorFromKeyboardEvent,
  DEFAULT_SHORTCUTS,
  formatShortcutLabel,
  type ShortcutBindings,
} from '../lib/shortcuts'
import { GearSwitch } from './GearSwitch'
import type { GearSide } from '../lib/settings'

interface HotkeyOptionsModalProps {
  open: boolean
  initial: ShortcutBindings
  /** 0 = 자동, 1+ = 디스플레이 번호 */
  initialCaptureDisplay: number
  onClose: () => void
  onSave: (
    shortcuts: ShortcutBindings,
    captureDisplay: number,
  ) => void | Promise<void>
  /** 기어 위치 L / C / R (누르면 바로 저장) */
  gear: GearSide
  onGearChange: (gear: GearSide) => void
}

type BindTarget = keyof ShortcutBindings | null

export function HotkeyOptionsModal({
  open,
  initial,
  initialCaptureDisplay,
  onClose,
  onSave,
  gear,
  onGearChange,
}: HotkeyOptionsModalProps) {
  const [draft, setDraft] = useState<ShortcutBindings>(initial)
  const [captureDisplay, setCaptureDisplay] = useState(initialCaptureDisplay)
  const [displays, setDisplays] = useState<CaptureDisplayInfo[]>([])
  const [listening, setListening] = useState<BindTarget>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  useEffect(() => {
    if (!open) return
    setDraft(initial)
    setCaptureDisplay(initialCaptureDisplay)
    setListening(null)
    setMsg(null)
    setOk(false)
    void listCaptureDisplays()
      .then(setDisplays)
      .catch((e) => {
        console.warn('[drillmax] list displays:', e)
        setDisplays([])
      })
  }, [open, initial, initialCaptureDisplay])

  useEffect(() => {
    if (!open || !listening) return

    void pauseCaptureShortcut().catch((e) => {
      console.warn('[drillmax] pause capture shortcut:', e)
    })

    function onKeyDown(event: KeyboardEvent) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setListening(null)
        return
      }
      const accel = acceleratorFromKeyboardEvent(event)
      if (!accel || !listening) return
      setDraft((prev) => ({ ...prev, [listening]: accel }))
      setListening(null)
      setMsg(null)
      setOk(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      void resumeCaptureShortcut().catch((e) => {
        console.warn('[drillmax] resume capture shortcut:', e)
      })
    }
  }, [open, listening])

  if (!open) return null

  async function handleSave() {
    setBusy(true)
    setMsg(null)
    try {
      await onSave(draft, captureDisplay)
      setOk(true)
      setMsg('저장됨')
    } catch (e) {
      setOk(false)
      setMsg(e instanceof Error ? e.message : '저장 실패')
    } finally {
      setBusy(false)
    }
  }

  function resetDefaults() {
    setDraft({ ...DEFAULT_SHORTCUTS })
    setCaptureDisplay(0)
    setMsg(null)
    setOk(false)
  }

  const displayOptions = Math.max(
    2,
    displays.length,
    captureDisplay > 0 ? captureDisplay : 0,
  )

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!listening) onClose()
      }}
    >
      <div
        className="modal modal-wide"
        role="dialog"
        aria-labelledby="hotkey-options-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="hotkey-options-title">캡쳐 옵션</h2>
        <p className="modal-hint">
          단축키를 누른 뒤 원하는 키를 입력하세요. API 토큰 · account.txt는 왼쪽 위 신분증 아이콘(V-ARCHIVE 연동
          설정)에서 바꿉니다.
        </p>

        <div className="capture-options-list">
          <div className="capture-options-card">
            <div className="capture-options-row">
              <div>
                <div className="hotkey-name">성과 등록</div>
                <div className="hotkey-desc">화면 캡쳐 및 저장</div>
              </div>
              <button
                type="button"
                className={`hotkey-bind${listening === 'capture' ? ' is-listening' : ''}`}
                onClick={() =>
                  setListening((cur) => (cur === 'capture' ? null : 'capture'))
                }
              >
                {listening === 'capture'
                  ? '키를 누르세요…'
                  : formatShortcutLabel(draft.capture)}
              </button>
            </div>
          </div>

          <div className="capture-options-card">
            <div className="capture-options-row">
              <div>
                <div className="hotkey-name">캡쳐 디스플레이</div>
                <div className="hotkey-desc">DXGI로 캡쳐할 모니터</div>
              </div>
              <select
                className="capture-display-select"
                value={captureDisplay}
                disabled={!!listening}
                onChange={(e) => {
                  setCaptureDisplay(Number(e.target.value) || 0)
                  setMsg(null)
                  setOk(false)
                }}
              >
                <option value={0}>자동 (포커스 창 → 주 모니터)</option>
                {Array.from({ length: displayOptions }, (_, i) => i + 1).map(
                  (n) => {
                    const info = displays.find((d) => d.index === n)
                    const detail = info
                      ? `${info.primary ? ' · 주 모니터' : ''}${info.width && info.height ? ` · ${info.width}×${info.height}` : ''}${info.name ? ` · ${info.name}` : ''}`
                      : ''
                    return (
                      <option key={n} value={n}>
                        {n}번{detail}
                      </option>
                    )
                  },
                )}
              </select>
            </div>
          </div>

          <div className="capture-options-card">
            <div className="capture-options-row">
              <div>
                <div className="hotkey-name">GEAR</div>
                <div className="hotkey-desc">게임의 기어 위치 (결과 화면을 읽는 자리)</div>
              </div>
              <GearSwitch gear={gear} onChange={onGearChange} />
            </div>
          </div>
        </div>

        {msg && <p className={`modal-msg${ok ? '' : ' error'}`}>{msg}</p>}

        <div className="modal-actions">
          <button type="button" className="btn-ghost" onClick={resetDefaults}>
            기본값
          </button>
          <button type="button" className="btn-ghost" onClick={onClose}>
            닫기
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !!listening}
            onClick={() => void handleSave()}
          >
            {busy ? '저장 중…' : '저장'}
          </button>
        </div>
      </div>
    </div>
  )
}
