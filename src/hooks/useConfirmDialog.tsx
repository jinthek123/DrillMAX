import { useCallback, useState, type ReactNode } from 'react'
import { ConfirmModal } from '../components/ConfirmModal'

export interface ConfirmOptions {
  title: string
  message: string
  okLabel?: string
  cancelLabel?: string
  danger?: boolean
}

export interface NoticeOptions {
  title?: string
  message: string
  okLabel?: string
}

type Pending =
  | (ConfirmOptions & { kind: 'confirm'; resolve: (ok: boolean) => void })
  | (NoticeOptions & { kind: 'notice'; resolve: () => void })

/** 카드형 확인/알림. 네이티브 ask/alert 대체용. */
export function useConfirmDialog(): {
  confirm: (opts: ConfirmOptions) => Promise<boolean>
  notice: (opts: NoticeOptions) => Promise<void>
  dialog: ReactNode
} {
  const [pending, setPending] = useState<Pending | null>(null)

  const confirm = useCallback((opts: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setPending({ ...opts, kind: 'confirm', resolve })
    })
  }, [])

  const notice = useCallback((opts: NoticeOptions) => {
    return new Promise<void>((resolve) => {
      setPending({
        title: opts.title ?? '알림',
        message: opts.message,
        okLabel: opts.okLabel,
        kind: 'notice',
        resolve,
      })
    })
  }, [])

  const close = useCallback(() => setPending(null), [])

  const dialog =
    pending == null ? null : (
      <ConfirmModal
        open
        title={pending.title ?? '알림'}
        message={pending.message}
        okLabel={pending.okLabel}
        cancelLabel={pending.kind === 'confirm' ? pending.cancelLabel : undefined}
        danger={pending.kind === 'confirm' ? pending.danger : false}
        notice={pending.kind === 'notice'}
        onOk={() => {
          if (pending.kind === 'confirm') pending.resolve(true)
          else pending.resolve()
          close()
        }}
        onCancel={() => {
          if (pending.kind === 'confirm') pending.resolve(false)
          else pending.resolve()
          close()
        }}
      />
    )

  return { confirm, notice, dialog }
}
