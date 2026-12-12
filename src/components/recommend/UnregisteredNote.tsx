/** 행이봇: 검색으로 고른, DrillMAX에 등록하지 않은 곡의 추천 위에 띄우는 주의 문구 */
export function UnregisteredNote() {
  return (
    <p className="recommend-form-note recommend-caution" role="note">
      <svg className="recommend-caution-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 1.8 15 14H1L8 1.8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M8 6.2v3.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="8" cy="11.9" r="0.95" fill="currentColor" />
      </svg>
      <span>
        DrillMAX에 등록하지 않은 곡입니다. 행이봇 x DrillMAX는 기록뿐만 아니라 기록 추이도 함께 분석합니다. 더욱
        객관적인 추천을 위해 꾸준한 기록이 필요합니다.
      </span>
    </p>
  )
}
