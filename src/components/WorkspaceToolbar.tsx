import type { ReactNode } from 'react'

interface WorkspaceToolbarProps {
  onOpenImport: () => void
  onExport: () => void
  /** 로그 버튼 라벨 (빈 화면 등) */
  importLabel?: string
  /** 데이터 폴더 뒤에 붙는 추가 액션 */
  extra?: ReactNode
  className?: string
}

/** Overview / Play 공통: 로그·데이터폴더 (등록 시작은 사이드바 해 · 달 옆) */
export function WorkspaceToolbar({
  onOpenImport,
  onExport,
  importLabel = '로그 가져오기',
  extra,
  className = 'main-actions',
}: WorkspaceToolbarProps) {
  return (
    <div className={className}>
      <button type="button" className="btn-ghost" onClick={onOpenImport}>
        {importLabel}
      </button>
      <button type="button" className="btn-ghost" onClick={onExport}>
        데이터 폴더
      </button>
      {extra}
    </div>
  )
}
