import { normalizeShortcuts, type ShortcutBindings } from './shortcuts'

export type ThemeMode = 'light' | 'dark'

export interface AppSettings {
  apiToken: string
  nickname: string
  setupDone: boolean
  theme: ThemeMode
  /** 백업 JSON을 저장할 폴더 (Tauri) */
  backupDir: string
  shortcuts: ShortcutBindings
  /**
   * DXGI 캡쳐 디스플레이.
   * 0 = 자동(포커스 창 → 주 모니터), 1+ = 디스플레이 번호
   */
  captureDisplay: number
}

const KEY = 'drillmax-settings-v1'

const EMPTY: AppSettings = {
  apiToken: '',
  nickname: '',
  setupDone: false,
  theme: 'dark',
  backupDir: '',
  shortcuts: normalizeShortcuts(undefined),
  captureDisplay: 0,
}

function normalizeCaptureDisplay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0
  const n = Math.floor(value)
  return n < 0 ? 0 : n
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return { ...EMPTY }
    const parsed = JSON.parse(raw) as Partial<AppSettings>
    const theme = parsed.theme === 'light' ? 'light' : 'dark'
    return {
      apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : '',
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
      setupDone: Boolean(parsed.setupDone && parsed.apiToken),
      theme,
      backupDir: typeof parsed.backupDir === 'string' ? parsed.backupDir : '',
      shortcuts: normalizeShortcuts(parsed.shortcuts),
      captureDisplay: normalizeCaptureDisplay(parsed.captureDisplay),
    }
  } catch {
    return { ...EMPTY }
  }
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings))
}

export function applyTheme(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme)
}
