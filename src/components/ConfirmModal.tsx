interface ConfirmModalProps {
  open: boolean
  title: string
  message: string
  okLabel?: string
  cancelLabel?: string
  /** 삭제 등 위험 동작 */
  danger?: boolean
  /** 확인만 (취소 없음) */
  notice?: boolean
  onOk: () => void
  onCancel: () => void
}

/** 네이티브 OS 팝업 대신 쓰는 앱 내부 카드 모달 (시스템 소리 없음). */
export function ConfirmModal({
  open,
  title,
  message,
  okLabel = '확인',
  cancelLabel = '취소',
  danger = false,
  notice = false,
  onOk,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={notice ? onOk : onCancel}
    >
      <div
        className="modal confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-modal-title">{title}</h2>
        <p className="modal-hint confirm-modal-message">{message}</p>
        <div className="modal-actions">
          {!notice && (
            <button type="button" className="btn-ghost" onClick={onCancel}>
              {cancelLabel}
            </button>
          )}
          <button
            type="button"
            className={danger ? 'btn-danger' : 'btn-primary'}
            onClick={onOk}
            autoFocus
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
