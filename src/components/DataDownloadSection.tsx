import { useEffect, useState } from 'react'
import { apiDataDir } from '../lib/apiData'
import { refreshHangCatalogs, type HangSyncStatus } from '../lib/hang2botSync'
import type { SongSyncStatus } from '../lib/songCatalog'

const SONG_NOTE: Record<SongSyncStatus, string> = {
  updated: '받았습니다',
  unchanged: '이미 최신입니다',
  limited: '1시간에 한 번 받을 수 있습니다',
  failed: '받지 못했습니다',
}

const HANG_NOTE: Record<HangSyncStatus, string> = {
  updated: '받았습니다',
  unchanged: '이미 최신입니다',
  partial: '일부만 받았습니다',
  limited: '하루에 한 번 받을 수 있습니다',
  failed: '받지 못했습니다',
}

/** 받기 버튼 하나: 누르면 받고, 결과를 옆에 적는다. 받기에 성공하면 `onDone`. */
function DownloadRow({
  label,
  run,
  done,
  onDone,
}: {
  label: string
  run: () => Promise<{ note: string; ok: boolean }>
  done: boolean
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ note: string; ok: boolean } | null>(null)
  return (
    <div className="setup-download-row">
      <button
        type="button"
        className={`btn-ghost${done ? ' is-done' : ''}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          try {
            const next = await run()
            setResult(next)
            if (next.ok) onDone()
          } catch {
            setResult({ note: '받지 못했습니다', ok: false })
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? '받는 중…' : done ? `✓ ${label}` : label}
      </button>
      {result && (
        <span className={`setup-download-note${result.ok ? '' : ' error'}`}>{result.note}</span>
      )}
    </div>
  )
}

/**
 * 서열표(V-Archive songs.json)·행이봇 상수 받기. 둘 다 `data/api-data`에 저장한다.
 * required: 지금 받아야만 완료로 친다 (시간 제한 없이 받고, 예전에 받은 데이터는 인정하지 않음).
 */
export function DataDownloadSection({
  required,
  hint,
  onDownloadSongs,
  songsDone,
  hangDone,
  onSongsDone,
  onHangDone,
}: {
  required: boolean
  /** 폴더 경로 뒤에 붙는 설명 */
  hint: string
  onDownloadSongs: (force?: boolean) => Promise<SongSyncStatus>
  songsDone: boolean
  hangDone: boolean
  onSongsDone: () => void
  onHangDone: () => void
}) {
  const [dataDir, setDataDir] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void apiDataDir().then((dir) => {
      if (alive) setDataDir(dir)
    })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="setup-download">
      <span className="setup-download-title">데이터 받기</span>
      <p className="modal-hint">
        최신 서열표와 행이봇 상수를 받아{' '}
        <code title={dataDir ?? undefined}>{dataDir ?? 'data/api-data'}</code> 폴더에 저장합니다.{' '}
        {hint}
      </p>
      <DownloadRow
        label="V-Archive 서열표 데이터 다운로드"
        done={songsDone}
        onDone={onSongsDone}
        run={async () => {
          const status = await onDownloadSongs(required)
          // 반드시 받기는 지금 받은 것만 인정 (제한에 걸린 '이전 데이터'는 안 됨)
          const ok = status === 'updated' || status === 'unchanged'
          return {
            note: required && ok ? SONG_NOTE.updated : SONG_NOTE[status],
            ok: required ? ok : status !== 'failed',
          }
        }}
      />
      <DownloadRow
        label="행이봇 상수 데이터 다운로드"
        done={hangDone}
        onDone={onHangDone}
        run={async () => {
          const status = await refreshHangCatalogs({ force: required })
          // 일부만 받은 경우(partial)는 다시 받게 한다
          const ok = status === 'updated' || status === 'unchanged'
          return {
            note: required && ok ? HANG_NOTE.updated : HANG_NOTE[status],
            ok: required ? ok : status !== 'failed',
          }
        }}
      />
    </div>
  )
}
