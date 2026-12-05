import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { isTauri } from './bridgeUrl'

/**
 * Tauri 이벤트를 구독하고 해제 함수를 돌려준다. 앱(Tauri)이 아니면 아무것도 하지 않는다.
 * 구독이 끝나기 전에 해제해도 새지 않게, 처리기 오류는 콘솔에만 남긴다.
 */
export function subscribeTauriEvent<T>(event: string, onEvent: (payload: T) => void): () => void {
  if (!isTauri()) return () => {}
  let disposed = false
  let unlisten: UnlistenFn | undefined
  void listen<T>(event, (e) => {
    if (disposed) return
    try {
      onEvent(e.payload)
    } catch (err) {
      console.warn(`[drillmax] ${event} handler:`, err)
    }
  }).then((fn) => {
    if (disposed) fn()
    else unlisten = fn
  })
  return () => {
    disposed = true
    unlisten?.()
  }
}
