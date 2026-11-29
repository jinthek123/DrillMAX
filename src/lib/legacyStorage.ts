import { apiDataReady } from './apiData'
import { isTauri } from './bridgeUrl'

/** 예전 버전이 브라우저 저장소에 남긴 사본. 지금은 data/api-data 파일을 쓴다. */
const OLD_SONG_CACHE_KEY = 'drillmax-song-catalog-v1'
const OLD_HANG_DB = 'drillmax-hang2bot'
const OLD_HANG_LAST_CHANGE_KEY = 'drillmax-hang2bot-last-change'

/**
 * 앱(Tauri)에서만: 받은 데이터가 api-data에 제대로 있으면 예전 브라우저 사본을 지워 공간을 돌려준다.
 * 파일이 아직 없으면 예전 사본은 남겨 둔다 (행이봇 갱신의 출발점으로 쓸 수 있게).
 */
export async function clearLegacyStorage(): Promise<void> {
  if (!isTauri()) return
  const ready = await apiDataReady().catch(() => null)
  if (!ready) return
  try {
    if (ready.songs) localStorage.removeItem(OLD_SONG_CACHE_KEY)
    if (ready.hang2bot) localStorage.removeItem(OLD_HANG_LAST_CHANGE_KEY)
  } catch {
    /* 저장소를 못 써도 상관없음 */
  }
  if (ready.hang2bot && typeof indexedDB !== 'undefined') {
    try {
      indexedDB.deleteDatabase(OLD_HANG_DB)
    } catch {
      /* 없으면 그만 */
    }
  }
}
