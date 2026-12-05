/** Tauri global-shortcut / global-hotkey 형식 (`Ctrl+Shift+KeyF` 등). */
export interface ShortcutBindings {
  /** 화면 캡쳐 및 저장 */
  capture: string
  /** 차트 등록 시작 · 중지. 빈 문자열이면 없음 */
  record: string
}

export const DEFAULT_SHORTCUTS: ShortcutBindings = {
  capture: 'Insert',
  record: '',
}

export function normalizeShortcuts(
  raw: Partial<ShortcutBindings> | undefined,
): ShortcutBindings {
  // 지우기로 비운 성과 등록 단축키('')는 그대로 '없음'. 저장값이 아예 없을 때만 기본 Insert
  const capture = typeof raw?.capture === 'string' ? raw.capture.trim() : DEFAULT_SHORTCUTS.capture
  // 차트 등록 단축키는 기본값이 없음(빈 문자열)이다
  const record = typeof raw?.record === 'string' ? raw.record.trim() : DEFAULT_SHORTCUTS.record
  return { capture, record }
}

/** UI 표시용 (Insert, Ctrl + Shift + F 등). */
export function formatShortcutLabel(accelerator: string): string {
  if (!accelerator.trim()) return '없음'
  return accelerator
    .split('+')
    .map((part) => {
      const p = part.trim()
      const upper = p.toUpperCase()
      if (upper === 'CONTROL' || upper === 'CTRL') return 'Ctrl'
      if (upper === 'SHIFT') return 'Shift'
      if (upper === 'ALT' || upper === 'OPTION') return 'Alt'
      if (upper === 'SUPER' || upper === 'META' || upper === 'CMD' || upper === 'COMMAND')
        return 'Win'
      if (/^KEY[A-Z]$/i.test(p)) return p.slice(3).toUpperCase()
      if (/^DIGIT[0-9]$/i.test(p)) return p.slice(5)
      return p
    })
    .join(' + ')
}

/** keydown 이벤트 → 저장용 accelerator. 수정키만 누르면 null. */
export function acceleratorFromKeyboardEvent(
  event: KeyboardEvent,
): string | null {
  const code = event.code
  if (
    code === 'ControlLeft' ||
    code === 'ControlRight' ||
    code === 'ShiftLeft' ||
    code === 'ShiftRight' ||
    code === 'AltLeft' ||
    code === 'AltRight' ||
    code === 'MetaLeft' ||
    code === 'MetaRight' ||
    code === 'OSLeft' ||
    code === 'OSRight'
  ) {
    return null
  }

  const parts: string[] = []
  if (event.ctrlKey) parts.push('Ctrl')
  if (event.shiftKey) parts.push('Shift')
  if (event.altKey) parts.push('Alt')
  if (event.metaKey) parts.push('Super')
  parts.push(code)
  return parts.join('+')
}
