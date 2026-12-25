/**
 * V-ARCHIVE 기록 갱신 이력. V-ARCHIVE는 지금 점수와 마지막 갱신 날짜만 주고 이전 점수는 주지 않는다.
 * 그래서 기록을 받을 때마다 지난번과 비교해, 바뀐 것을 `api-data/archive-history.json`에 쌓아 둔다.
 * 아직 추천에는 쓰지 않는다 (상승 폭을 볼 만큼 모인 뒤 수치를 맞춰 넣는다).
 */
import { exists, readTextFile } from '@tauri-apps/plugin-fs'
import { apiDataPath, writeApiData } from './apiData'
import type { ArchiveDjPowerMap } from './archiveApi'
import type { ButtonMode } from '../types'

const HISTORY_FILE = 'archive-history.json'
/** 이력 상한. 넘치면 오래된 것부터 뺀다 */
const EVENT_LIMIT = 5000

interface HistoryEvent {
  /** `archiveIdKey` (버튼|난이도|#곡번호) */
  key: string
  /** 이전 정확도. 첫 기록이면 null */
  from: number | null
  to: number
  at: string
}

interface HistoryFile {
  version: 1
  /** 계정이 바뀌면 이력을 새로 시작한다 */
  account: string
  /** 비교용: 버튼마다 마지막으로 받은 정확도 */
  scores: Partial<Record<ButtonMode, Record<string, number>>>
  events: HistoryEvent[]
}

async function readHistory(account: string): Promise<HistoryFile> {
  const empty: HistoryFile = { version: 1, account, scores: {}, events: [] }
  const path = await apiDataPath(HISTORY_FILE)
  if (!path || !(await exists(path))) return empty
  const text = await readTextFile(path)
  try {
    const file = JSON.parse(text) as HistoryFile
    return file.account === account && file.scores && Array.isArray(file.events) ? file : empty
  } catch {
    return empty
  }
}

/** 한 버튼의 새 기록을 반영한다. 바뀐 것이 있으면 true. */
export function mergeHistory(
  file: HistoryFile,
  button: ButtonMode,
  records: ArchiveDjPowerMap,
  now = new Date().toISOString(),
): boolean {
  const before = file.scores[button]
  const next: Record<string, number> = {}
  for (const [key, row] of records) if (key.startsWith(`${button}|`)) next[key] = row.score
  // 빈 응답을 기록이 모두 지워진 것으로 보지 않는다 (다음에 전부 첫 기록으로 잘못 쌓인다)
  if (Object.keys(next).length === 0) return false
  let changed = !before || Object.keys(before).length !== Object.keys(next).length
  for (const [key, to] of Object.entries(next)) {
    const from = before?.[key]
    if (from === to) continue
    changed = true
    // 처음 받는 버튼은 비교할 것이 없다. 낮아졌으면(V-ARCHIVE에서 고친 기록) 갱신이 아니다
    if (!before || (from != null && to < from)) continue
    const updatedAt = records.get(key)?.updatedAt
    file.events.push({ key, from: from ?? null, to, at: updatedAt == null ? now : new Date(updatedAt).toISOString() })
  }
  if (changed) {
    file.scores[button] = next
    file.events = file.events.slice(-EVENT_LIMIT)
  }
  return changed
}

let writing: Promise<void> = Promise.resolve()

/** 받은 기록을 이력에 반영한다. 앱이 아니거나 실패하면 조용히 넘어간다 (다음에 받을 때 다시 비교한다). */
export function recordArchiveHistory(account: string, buttons: readonly ButtonMode[], records: ArchiveDjPowerMap) {
  writing = writing
    .then(async () => {
      if (!(await apiDataPath(HISTORY_FILE))) return
      const file = await readHistory(account)
      let changed = false
      for (const button of buttons) changed = mergeHistory(file, button, records) || changed
      if (changed) await writeApiData(HISTORY_FILE, JSON.stringify(file))
    })
    .catch((e) => console.warn('[drillmax] archive history:', e))
}
