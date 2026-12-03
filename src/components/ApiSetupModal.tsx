import { useEffect, useState } from 'react'
import { validateApiToken } from '../lib/archiveApi'
import { loadWriteAccount } from '../lib/archiveUpload'
import { AccountTxtSection } from './AccountTxtModal'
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
  // account.txt(송신용)도 API 토큰처럼 꼭 있어야 넘어간다
  const [accountReady, setAccountReady] = useState(() => loadWriteAccount() != null)
  useEffect(() => {
    if (open) setAccountReady(loadWriteAccount() != null)
  }, [open])
  const [accountPopup, setAccountPopup] = useState(false)

  if (!open) return null
  const closable = !required && accountReady && !!initialToken

  async function handleSave() {
    const t = token.trim()
    if (!downloadsReady) {
      setMsg('먼저 서열표와 행이봇 상수 데이터를 받아 주세요.')
      setOk(false)
      return
    }
    if (!accountReady) {
      setMsg('account.txt를 등록해 주세요. V-ARCHIVE 송신에 필요합니다.')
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
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => {
        if (closable && !accountPopup) onClose?.()
      }}
    >
      <div
        className="modal modal-wide"
        role="dialog"
        aria-labelledby="api-setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="api-setup-title">V-ARCHIVE 연동 설정</h2>
        <p className="modal-hint">
          DrillMAX는 <strong>Open API 조회 토큰</strong>으로 V-ARCHIVE의 최고기록(PB) · MC 여부를 불러와 성과 판정과 HR에 쓰고,{' '}
          <strong>account.txt</strong>로 갱신한 기록을 V-ARCHIVE에 송신합니다. 두 가지 모두 등록해야 시작할 수 있습니다.
        </p>
        <p className="modal-hint setup-mypage">
          <a
            href="https://v-archive.net/mypage"
            target="_blank"
            rel="noreferrer"
            onClick={openExternalLink}
          >
            https://v-archive.net/mypage
          </a>{' '}
          에서 확인할 수 있습니다.
        </p>

        <ol className="setup-steps">
          <li>
            <a
              href="https://v-archive.net/mypage"
              target="_blank"
              rel="noreferrer"
              onClick={openExternalLink}
            >
              v-archive.net/mypage
            </a>{' '}
            로그인 → 마이페이지
          </li>
          <li>
            <strong>Open API 조회 토큰</strong> 발급 / 복사 → 아래 칸에 붙여넣기
          </li>
          <li>
            <strong>account.txt</strong> 내용 복사 → 아래 account.txt 등록
          </li>
          <li>저장</li>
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

        <AccountTxtSection
          refreshKey={open}
          onPopupChange={setAccountPopup}
          onRegisteredChange={(registered) => {
            setAccountReady(registered)
            setMsg(null)
          }}
          onMessage={(message, success) => {
            setMsg(message)
            setOk(success)
          }}
        />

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
          {closable && onClose && (
            <button type="button" className="btn-ghost" onClick={onClose}>
              닫기
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={busy || !token.trim() || !downloadsReady || !accountReady}
            title={
              !downloadsReady
                ? '서열표와 행이봇 상수 데이터를 먼저 받아 주세요'
                : !accountReady
                  ? 'account.txt를 먼저 등록해 주세요'
                  : undefined
            }
            onClick={() => void handleSave()}
          >
            {busy ? '확인 중…' : '저장하고 PB 불러오기'}
          </button>
        </div>
      </div>
    </div>
  )
}
