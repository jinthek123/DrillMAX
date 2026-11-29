import { useState } from 'react'
import type { SongSyncStatus } from '../lib/songCatalog'
import { DataDownloadSection } from './DataDownloadSection'

/**
 * 처음 설정 뒤 `data/api-data`의 서열표·행이봇 상수 파일이 없거나 깨졌을 때 띄운다.
 * 앱에 든 예전 데이터로 돌아가지 않게, 없는 것을 다시 받아야 닫힌다.
 */
export function DataRequiredModal({
  songsReady,
  hangReady,
  onDownloadSongs,
  onDone,
}: {
  songsReady: boolean
  hangReady: boolean
  onDownloadSongs: (force?: boolean) => Promise<SongSyncStatus>
  onDone: () => void
}) {
  const [songsDone, setSongsDone] = useState(songsReady)
  const [hangDone, setHangDone] = useState(hangReady)
  const ready = songsDone && hangDone

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal modal-wide" role="dialog" aria-labelledby="data-required-title">
        <h2 id="data-required-title">데이터 다시 받기</h2>
        <p className="modal-hint">
          받아 둔 데이터 파일을 찾을 수 없습니다.
          {!songsReady && ' 서열표'}
          {!songsReady && !hangReady && ' ·'}
          {!hangReady && ' 행이봇 상수'}를 다시 받아야 계속할 수 있습니다.
        </p>
        <DataDownloadSection
          required
          hint="상수는 수시로 바뀌므로 지금 받은 최신 데이터를 씁니다."
          onDownloadSongs={onDownloadSongs}
          songsDone={songsDone}
          hangDone={hangDone}
          onSongsDone={() => setSongsDone(true)}
          onHangDone={() => setHangDone(true)}
        />
        <div className="modal-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!ready}
            title={ready ? undefined : '데이터를 먼저 받아 주세요'}
            onClick={onDone}
          >
            계속
          </button>
        </div>
      </div>
    </div>
  )
}
