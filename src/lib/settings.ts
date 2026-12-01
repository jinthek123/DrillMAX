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
  /**
   * 기어 위치 (L / C / R, 성과 등록 카드의 스위치). 누를 때마다 L → C → R → L.
   * R: Free Match 2인 결과는 ROI7(오른쪽), 1인·3인 이상은 Type5를 먼저 본다.
   * L·C: 2인 결과는 ROI6 왼쪽, Type4 → Type5.
   * 라운드 결과(ROUND N 패널): L → ROI8-L, C → ROI8-C(패널 왼쪽), R → ROI8-R.
   */
  gear: GearSide
  /**
   * HARD JUDGEMENT: 하드 판정으로 플레이하면 true (성과 등록 카드의 체크박스).
   * 판정 모드(NORMAL / HARD / MAX JUDGEMENT)이며 난이도 HD와는 무관하다.
   * 규칙: ROI1~ROI7(type1~type7)로 읽은 기록은 이 값이 켜져 있어도 일반 플레이(NORMAL)로 친다.
   * 버서스 결과(ROI9)는 판정 뱃지가 없어 이 값으로 정한다: 꺼짐 → 1·2라운드 NORMAL · 마지막 HARD,
   * 켜짐 → 1·2라운드 HARD · 마지막 MAX.
   */
  hardJudgement: boolean
}

export type GearSide = 'L' | 'C' | 'R'

export const GEAR_SIDES: readonly GearSide[] = ['L', 'C', 'R']

function normalizeGear(value: unknown, legacyRight: unknown): GearSide {
  if (value === 'L' || value === 'C' || value === 'R') return value
  // 예전 RIGHT-GEAR 체크박스 값
  return legacyRight === true ? 'R' : 'L'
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
  gear: 'L',
  hardJudgement: false,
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
    const parsed = JSON.parse(raw) as Partial<AppSettings> & { rightGear?: unknown }
    const theme = parsed.theme === 'light' ? 'light' : 'dark'
    return {
      apiToken: typeof parsed.apiToken === 'string' ? parsed.apiToken : '',
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
      setupDone: Boolean(parsed.setupDone && parsed.apiToken),
      theme,
      backupDir: typeof parsed.backupDir === 'string' ? parsed.backupDir : '',
      shortcuts: normalizeShortcuts(parsed.shortcuts),
      captureDisplay: normalizeCaptureDisplay(parsed.captureDisplay),
      gear: normalizeGear(parsed.gear, parsed.rightGear),
      hardJudgement: parsed.hardJudgement === true,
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
