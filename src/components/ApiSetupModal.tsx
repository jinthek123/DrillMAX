import { useState } from 'react'
import { validateApiToken } from '../lib/archiveApi'
import { openExternalLink } from '../lib/externalLink'
import type { SongSyncStatus } from '../lib/songCatalog'
import { DataDownloadSection } from './DataDownloadSection'

interface ApiSetupModalProps {
  open: boolean
  initialToken?: string
  initialNickname?: string
  required?: boolean
  onClose?: () => void
  onSave: (apiToken: string, nickname: string) => void | Promise<void>
  /** V-Archive 서열표(songs.json) 받기 → data/api-data/songs.json. force면 1시간 제한 없이 */
  onDownloadSongs: (force?: boolean) => Promise<SongSyncStatus>
}

export function ApiSetupModal({
  open,
  initialToken = '',
  initialNickname = '',
  required = false,
  onClose,
  onSave,
  onDownloadSongs,
}: ApiSetupModalProps) {
  const [token, setToken] = useState(initialToken)
  const [nickname, setNickname] = useState(initialNickname)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  // 처음 설정(required)은 서열표·행이봇 상수를 지금 받아야 넘어갈 수 있다 (상수가 수시로 바뀌므로)
  const [songsDone, setSongsDone] = useState(false)
  const [hangDone, setHangDone] = useState(false)
  const downloadsReady = !required || (songsDone && hangDone)

  if (!open) return null

  async function handleSave() {
    const t = token.trim()
    if (!downloadsReady) {
      setMsg('먼저 서열표와 행이봇 상수 데이터를 받아 주세요.')
      setOk(false)
      return
    }
    if (!t) {
      setMsg('Open API 조회 토큰을 입력하세요.')
      setOk(false)
      return
    }
    setBusy(true)
    setMsg(null)
    const result = await validateApiToken(t)
    if (!result.ok) {
      setBusy(false)
      setOk(false)
      setMsg(result.message ?? '토큰 검증 실패')
      return
    }
    const nick = result.nickname || nickname.trim()
    try {
      await onSave(t, nick)
      setOk(true)
      setMsg(result.message ?? '저장됨')
      setNickname(nick)
    } catch (e) {
      setOk(false)
      setMsg(e instanceof Error ? e.message : '저장 실패')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal modal-wide"
        role="dialog"
        aria-labelledby="api-setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="api-setup-title">V-ARCHIVE API 연동</h2>
        <p className="modal-hint">
          V-ARCHIVE 마이페이지에서 발급한 <strong>Open API 조회 토큰</strong>을
          넣으면 DrillMAX가 V-ARCHIVE에 저장된 최고기록(PB)과 MC 여부를 불러와
          성과 판정과 HR에 씁니다.
        </p>

        <ol className="setup-steps">
          <li>
            <a
              href="https://v-archive.net/"
              target="_blank"
              rel="noreferrer"
              onClick={openExternalLink}
            >
              v-archive.net
            </a>{' '}
            로그인 → 마이페이지
          </li>
          <li>
            <strong>Open API 조회 토큰</strong> 발급 / 복사
          </li>
          <li>아래에 붙여넣고 저장</li>
        </ol>

        <label className="field">
          <span>Open API 조회 토큰</span>
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="마이페이지에서 복사한 토큰"
            value={token}
            onChange={(e) => {
              setToken(e.target.value)
              setMsg(null)
              setOk(false)
            }}
            autoFocus
          />
        </label>

        <label className="field">
          <span>닉네임 (선택 · 토큰으로 자동 확인됨)</span>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="닉네임"
          />
        </label>

        {msg && (
          <p className={`modal-msg${ok ? '' : ' error'}`}>{msg}</p>
        )}

        <DataDownloadSection
          required={required}
          hint={
            required
              ? '상수는 수시로 바뀌므로 처음에는 두 가지를 모두 받아야 넘어갈 수 있습니다.'
              : '받지 않으면 마지막으로 받은 데이터를 씁니다.'
          }
          onDownloadSongs={onDownloadSongs}
          songsDone={songsDone}
          hangDone={hangDone}
          onSongsDone={() => setSongsDone(true)}
          onHangDone={() => setHangDone(true)}
        />

        <div className="modal-actions">
          {!required && onClose && (
            <button type="button" className="btn-ghost" onClick={onClose}>
              닫기
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !token.trim() || !downloadsReady}
            title={downloadsReady ? undefined : '서열표와 행이봇 상수 데이터를 먼저 받아 주세요'}
            onClick={() => void handleSave()}
          >
            {busy ? '확인 중…' : '저장하고 PB 불러오기'}
          </button>
        </div>
      </div>
    </div>
  )
}
