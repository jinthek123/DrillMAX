import { SidebarFoldIcon } from './SidebarIcons'

interface SidebarFoldButtonProps {
  open: boolean
  onToggle: () => void
}

/** 사이드바 접기(사이드바 맨 위) · 펴기(접었을 때 탭 줄 왼쪽) */
export function SidebarFoldButton({ open, onToggle }: SidebarFoldButtonProps) {
  const label = open ? '사이드바 접기' : '사이드바 펴기'
  return (
    <button
      type="button"
      className="sidebar-fold"
      aria-expanded={open}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <SidebarFoldIcon open={open} />
    </button>
  )
}
