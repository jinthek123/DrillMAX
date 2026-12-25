/** 사이드바 아이콘 버튼 그림 (24×24, currentColor) */

/** 신분증: V-ARCHIVE 연동 설정 (API 토큰 · account.txt) */
export function IdCardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="8.3" cy="10.6" r="2.1" fill="currentColor" />
      <path d="M4.9 16.1c.5-1.8 1.8-2.7 3.4-2.7s2.9.9 3.4 2.7" fill="currentColor" />
      <path d="M13.6 10h5M13.6 13h3.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/** 양피지(두루마리) + 오른쪽 위 +: 차트 추가 */
export function ScrollAddIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      {/* 두루마리 몸통 */}
      <path
        d="M6 6.5h9.5v11.2a2.3 2.3 0 0 1-2.3 2.3H5.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* 위 · 아래 말린 끝 */}
      <path
        d="M6 6.5a1.9 1.9 0 0 0-3.8 0v.6H6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M5.8 20a2.2 2.2 0 0 1 0-4.4h7.4v2.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* 글줄 */}
      <path d="M8.6 10h4.2M8.6 12.8h4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      {/* 오른쪽 위 + */}
      <circle cx="18.6" cy="5.4" r="4" fill="currentColor" />
      <path d="M18.6 3.4v4M16.6 5.4h4" stroke="var(--icon-plus-ink, #1a0b2e)" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

/** 원형 화살표 + 아래 화살표: 업데이트 확인 */
export function UpdateIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M20 12a8 8 0 1 1-2.34-5.66"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M20 4.5v4h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 8.2v6.6M9.2 12.2 12 15l2.8-2.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** 톱니바퀴: 설정 (단축키 · 캡쳐 디스플레이 · GEAR) */
export function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.22-1.14.53-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.43.34.68.24l2.39-.96c.49.41 1.04.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.59-.22 1.14-.53 1.63-.94l2.39.96c.25.1.54 0 .68-.24l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  )
}

/** 폴더 + : 빈 묶음 추가 */
export function FolderAddIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        d="M3 7a2.2 2.2 0 0 1 2.2-2.2h3.9l2 2.1h7.7A2.2 2.2 0 0 1 21 9.1v8.7a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path d="M12 10.6v6M9 13.6h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

/** 창 왼쪽 칸: 사이드바 접기 · 펴기 (펴져 있으면 왼쪽 칸이 옅게 찬다) */
export function SidebarFoldIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      {open && <path d="M5.5 5H9.5V19H5.5A2 2 0 0 1 3.5 17V7A2 2 0 0 1 5.5 5Z" fill="currentColor" opacity="0.3" />}
      <rect x="3.5" y="5" width="17" height="14" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path d="M9.5 5v14" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  )
}

/** 연필: 묶음 이름 바꾸기 */
export function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M15.9 3.6a2 2 0 0 1 2.8 0l1.7 1.7a2 2 0 0 1 0 2.8L9.2 19.3 4 20l.7-5.2Zm-9.3 12.1-.3 2 2-.3 9-9-1.7-1.7Z"
      />
    </svg>
  )
}

/** 폴더: 차트 묶음에 넣기 · 빼기 */
export function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2.2h7A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z"
      />
    </svg>
  )
}
