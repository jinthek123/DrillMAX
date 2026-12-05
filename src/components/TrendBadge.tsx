/** 상승 ↗ (빨강) · 하락 ↘ (파랑) 뱃지. DASHBOARD FORM과 행이봇 최근 폼 알림이 같이 쓴다. */
export function TrendBadge({ dir }: { dir: 'up' | 'down' }) {
  return <span className={`badge trend ${dir}`}>{dir === 'up' ? '↗' : '↘'}</span>
}
