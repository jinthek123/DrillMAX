import { useEffect, useState } from 'react'
import { openExternalLink } from '../lib/externalLink'
import {
  readSongSync,
  songSyncWaitMs,
  type SongSyncStatus,
} from '../lib/songCatalog'

const SYNC_NOTE: Record<SongSyncStatus, string> = {
  limited: '1시간에 한 번 불러올 수 있습니다',
  unchanged: '이미 최신 서열표입니다',
  updated: '최신 서열표를 반영했습니다',
  failed: '불러오지 못했습니다. 기존 서열표를 유지합니다',
}

function nextTimeLabel(waitMs: number): string {
  const at = new Date(Date.now() + waitMs)
  const hh = String(at.getHours()).padStart(2, '0')
  const mm = String(at.getMinutes()).padStart(2, '0')
  return `${hh}:${mm} 이후 다시 불러올 수 있습니다`
}

/** 성과 등록 탭 아래: V-Archive 서열표(songs.json) 최신화. 행이봇 상수 불러오기와 같은 모양. */
export function SongSyncFooter({
  onRefresh,
}: {
  onRefresh: () => Promise<SongSyncStatus>
}) {
  const [syncing, setSyncing] = useState(false)
  const [waitMs, setWaitMs] = useState(() => songSyncWaitMs())
  const [syncNote, setSyncNote] = useState(() => {
    const saved = readSongSync()
    return saved && songSyncWaitMs() > 0 ? SYNC_NOTE[saved.status] : ''
  })
  const locked = waitMs > 0

  // 1시간이 지나면 버튼을 다시 연다.
  useEffect(() => {
    if (waitMs <= 0) return
    const timer = window.setTimeout(() => setWaitMs(songSyncWaitMs()), Math.min(waitMs, 60_000))
    return () => window.clearTimeout(timer)
  }, [waitMs])

  async function refresh() {
    if (syncing || locked) return
    setSyncing(true)
    const status = await onRefresh()
    setSyncNote(SYNC_NOTE[status])
    setWaitMs(songSyncWaitMs())
    setSyncing(false)
  }

  return (
    <div className="recommend-footer capture-register-footer">
      <p className="recommend-source">
        ※ 곡 정보·서열표 상수는 "
        <a
          className="archive-inline"
          href="https://v-archive.net/"
          target="_blank"
          rel="noreferrer"
          onClick={openExternalLink}
        >
          V-ARCHIVE
        </a>
        " 기준입니다.
      </p>
      <div className="hang-sync">
        {(syncNote || locked) && (
          <p className="hang-sync-note" aria-live="polite">
            {syncNote}
            {syncNote && locked ? ' · ' : ''}
            {locked ? nextTimeLabel(waitMs) : ''}
          </p>
        )}
        <button
          type="button"
          className="hang-sync-btn"
          disabled={syncing || locked}
          onClick={() => void refresh()}
        >
          {syncing ? '불러오는 중' : '최신 서열표 상수 불러오기'}
        </button>
      </div>
    </div>
  )
}
