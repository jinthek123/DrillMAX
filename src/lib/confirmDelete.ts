import type { ConfirmOptions, NoticeOptions } from '../hooks/useConfirmDialog'

const DELETE_CONFIRM: ConfirmOptions = {
  title: '삭제',
  message: '정말 삭제하시겠습니까?',
  okLabel: '삭제',
  danger: true,
}

const DELETE_DONE: NoticeOptions = {
  title: '삭제',
  message: '삭제되었습니다.',
}

/** 휴지통 공통: 확인 → 삭제 → 안내 카드 */
export async function confirmDelete(
  confirm: (opts: ConfirmOptions) => Promise<boolean>,
  notice: (opts: NoticeOptions) => Promise<void>,
  onDelete: () => void,
): Promise<boolean> {
  const ok = await confirm(DELETE_CONFIRM)
  if (!ok) return false
  onDelete()
  await notice(DELETE_DONE)
  return true
}
