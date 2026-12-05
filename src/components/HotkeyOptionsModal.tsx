import { useEffect, useState, type ReactNode } from 'react'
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

const HOTKEY_NAME: Record<keyof ShortcutBindings, string> = {
  capture: '성과 등록',
  record: '차트 등록 시작 · 중지',
}

export const HOTKEY_DESC: Record<keyof ShortcutBindings, string> = {
  capture: '화면 캡쳐 및 저장',
  record: '사이드바의 차트 등록 시작 버튼과 같습니다',
}

/** 설정 창 한 줄: 이름 · 설명 + 오른쪽 조작 */
export function OptionRow({ name, desc, children }: { name: string; desc: string; children: ReactNode }) {
  return (
    <div className="capture-options-card">
      <div className="capture-options-row">
        <div>
          <div className="hotkey-name">{name}</div>
          <div className="hotkey-desc">{desc}</div>
        </div>
        {children}
      </div>
    </div>
  )
}

/** 단축키 칸: 누르면 키를 기다리고, 정해져 있으면 지우기 버튼 */
export function HotkeyBind({
  label,
  listening,
  onListen,
  onClear,
}: {
  label: string
  listening: boolean
  onListen: () => void
  /** 없으면 지우기 버튼을 숨긴다 (단축키가 없을 때) */
  onClear?: () => void
}) {
  return (
    <div className="hotkey-bind-group">
      <button type="button" className={`hotkey-bind${listening ? ' is-listening' : ''}`} onClick={onListen}>
        {listening ? '키를 누르세요…' : label}
      </button>
      {onClear && !listening ? (
        <button type="button" className="btn-ghost hotkey-clear" onClick={onClear}>
          지우기
        </button>
      ) : null}
    </div>
  )
}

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
      // 성과 등록과 차트 등록에 같은 키를 쓰면 하나가 먹히지 않는다
      const other = listening === 'capture' ? draft.record : draft.capture
      if (other && other.toLowerCase() === accel.toLowerCase()) {
        setListening(null)
        setOk(false)
        setMsg('성과 등록과 차트 등록에 같은 키는 쓸 수 없습니다.')
        return
      }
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
  }, [open, listening, draft.capture, draft.record])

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
      // Tauri 명령 오류는 Error가 아니라 문자열로 온다. 이유를 그대로 보여 준다
      setMsg(`저장 실패: ${e instanceof Error ? e.message : String(e)}`)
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
        <h2 id="hotkey-options-title">설정</h2>
        <p className="modal-hint">
          단축키 칸을 누른 뒤 원하는 키를 입력하세요. 단축키는 게임 중(앱이 뒤에 있어도) 동작합니다. API 토큰 ·
          account.txt는 사이드바의 신분증 아이콘(V-ARCHIVE 연동 설정)에서 바꿉니다.
        </p>

        <div className="capture-options-list">
          {(['capture', 'record'] as const).map((field) => (
            <OptionRow key={field} name={HOTKEY_NAME[field]} desc={HOTKEY_DESC[field]}>
              <HotkeyBind
                label={formatShortcutLabel(draft[field])}
                listening={listening === field}
                onListen={() => setListening((cur) => (cur === field ? null : field))}
                onClear={
                  draft[field]
                    ? () => {
                        setDraft((prev) => ({ ...prev, [field]: '' }))
                        setMsg(null)
                        setOk(false)
                      }
                    : undefined
                }
              />
            </OptionRow>
          ))}

          <OptionRow name="캡쳐 디스플레이" desc="DXGI로 캡쳐할 모니터">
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
          </OptionRow>

          <OptionRow name="GEAR" desc="게임의 기어 위치 (결과 화면을 읽는 자리)">
            <GearSwitch gear={gear} onChange={onGearChange} />
          </OptionRow>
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
