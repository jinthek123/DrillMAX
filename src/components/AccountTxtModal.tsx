import { useEffect, useState } from 'react'
import {
  clearWriteAccount,
  loadWriteAccount,
  parseAccountTxt,
  saveWriteAccount,
} from '../lib/archiveUpload'

interface AccountTxtSectionProps {
  disabled?: boolean
  /** 모달이 열릴 때 부모에서 재동기화할 때 */
  refreshKey?: boolean
  onPopupChange?: (open: boolean) => void
  onMessage?: (message: string, ok: boolean) => void
  /** 등록 · 해제될 때 (처음 설정에서 account.txt를 필수로 확인한다) */
  onRegisteredChange?: (registered: boolean) => void
}

/** V-ARCHIVE 연동 설정 안의 account.txt 상태 행 + 등록 팝업 */
export function AccountTxtSection({
  disabled = false,
  refreshKey,
  onPopupChange,
  onMessage,
  onRegisteredChange,
}: AccountTxtSectionProps) {
  const [registered, setRegistered] = useState(() => loadWriteAccount() != null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setRegistered(loadWriteAccount() != null)
    setOpen(false)
    setDraft('')
    setError(null)
  }, [refreshKey])

  function setPopup(next: boolean) {
    setOpen(next)
    onPopupChange?.(next)
    if (!next) {
      setDraft('')
      setError(null)
    }
  }

  function submit() {
    const account = parseAccountTxt(draft)
    if (!account) {
      setError(
        '형식을 읽지 못했습니다. account.txt 내용 전체(userNo token)를 붙여넣으세요.',
      )
      return
    }
    saveWriteAccount(account)
    setRegistered(true)
    onRegisteredChange?.(true)
    onMessage?.('account.txt 등록됨', true)
    setPopup(false)
  }

  function clear() {
    clearWriteAccount()
    setRegistered(false)
    onRegisteredChange?.(false)
    onMessage?.('account.txt 등록이 해제되었습니다.', true)
  }

  return (
    <>
      <div className="capture-options-card">
        <div className="capture-options-row">
          <div className="account-txt-status">
            <div className="hotkey-name">V-ARCHIVE account.txt</div>
            {registered ? (
              <div className="account-txt-meta">
                <span className="account-txt-badge">등록됨</span>
              </div>
            ) : (
              <div className="hotkey-desc">미등록 · 송신용 클라이언트 인증</div>
            )}
          </div>
          <div className="account-txt-actions">
            <button
              type="button"
              className="btn-ghost"
              disabled={disabled}
              onClick={() => setPopup(true)}
            >
              {registered ? '다시 등록' : '등록'}
            </button>
            {registered ? (
              <button
                type="button"
                className="btn-ghost"
                disabled={disabled}
                onClick={clear}
              >
                해제
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {open ? (
        <div
          className="modal-backdrop account-txt-backdrop"
          role="presentation"
          onClick={() => setPopup(false)}
        >
          <div
            className="modal confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-txt-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="account-txt-title">account.txt 등록</h2>
            <p className="modal-hint">
              등록 버튼을 누르면 account.txt 안의 내용을 복사하여 넣으세요.
            </p>
            <label className="field">
              <span>account.txt 내용</span>
              <textarea
                rows={4}
                value={draft}
                spellCheck={false}
                autoComplete="off"
                placeholder="12345 xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                onChange={(e) => {
                  setDraft(e.target.value)
                  setError(null)
                }}
              />
            </label>
            {error ? <p className="modal-msg error">{error}</p> : null}
            <p className="account-txt-privacy">
              ※ 해당 개인정보는 로컬에서 V-Archive 송신용으로만 저장되며,
              개발자를 포함한 다른 사람들이 볼 수 없습니다.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setPopup(false)}
              >
                취소
              </button>
              <button type="button" className="btn-primary" onClick={submit}>
                등록
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
