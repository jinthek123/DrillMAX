import type { ReactNode } from 'react'
import { RecordToggle } from './RecordToggle'

interface WorkspaceToolbarProps {
  onOpenImport: () => void
  onExport: () => void
  recording: boolean
  onRecordingChange: (recording: boolean) => void
  /** 로그 버튼 라벨 (빈 화면 등) */
  importLabel?: string
  /** RecordToggle 앞에 붙는 추가 액션 */
  extra?: ReactNode
  className?: string
}

/** Overview / Play 공통: 로그·데이터폴더·녹화 */
export function WorkspaceToolbar({
  onOpenImport,
  onExport,
  recording,
  onRecordingChange,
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
      <RecordToggle
        recording={recording}
        onRecordingChange={onRecordingChange}
      />
    </div>
  )
}
