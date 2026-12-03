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
