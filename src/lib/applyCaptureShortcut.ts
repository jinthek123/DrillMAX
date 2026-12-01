import type { GearSide } from './settings'
import { invoke } from '@tauri-apps/api/core'
import { isTauri } from './bridgeUrl'

export interface CaptureDisplayInfo {
  index: number
  name: string
  primary: boolean
  width: number
  height: number
}

/** 저장된 캡쳐 단축키를 네이티브 글로벌 단축키에 반영한다. */
export async function applyCaptureShortcut(accelerator: string): Promise<void> {
  if (!isTauri()) return
  await invoke('set_capture_shortcut', { accelerator })
}

/** 키 할당 중 캡쳐 단축키를 잠시 끈다. */
export async function pauseCaptureShortcut(): Promise<void> {
  if (!isTauri()) return
  await invoke('pause_capture_shortcut')
}

/** pause로 끈 캡쳐 단축키를 다시 켠다. */
export async function resumeCaptureShortcut(): Promise<void> {
  if (!isTauri()) return
  await invoke('resume_capture_shortcut')
}

/** DXGI 캡쳐 대상 디스플레이. 0 = 자동, 1+ = 디스플레이 번호 */
export async function applyCaptureDisplay(display: number): Promise<void> {
  if (!isTauri()) return
  await invoke('set_capture_display', { display: Math.max(0, Math.floor(display)) })
}

/**
 * 기어 위치 L / C / R. R: 2인 결과 ROI7, 1인·3인 이상은 Type5 우선.
 * 라운드 결과(ROUND N 패널)는 L → ROI8-L, C → ROI8-C, R → ROI8-R.
 */
export async function applyGear(gear: GearSide): Promise<void> {
  if (!isTauri()) return
  await invoke('set_gear', { gear })
}

/**
 * HARD JUDGEMENT(하판). 판정 뱃지가 없는 버서스 결과(ROI9)의 판정을 정한다.
 * ROI1~7은 켜져 있어도 일반 플레이다.
 */
export async function applyHardJudgement(on: boolean): Promise<void> {
  if (!isTauri()) return
  await invoke('set_hard_judgement', { on })
}

export async function listCaptureDisplays(): Promise<CaptureDisplayInfo[]> {
  if (!isTauri()) return []
  return invoke<CaptureDisplayInfo[]>('list_capture_displays')
}
