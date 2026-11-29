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

export async function listCaptureDisplays(): Promise<CaptureDisplayInfo[]> {
  if (!isTauri()) return []
  return invoke<CaptureDisplayInfo[]>('list_capture_displays')
}
