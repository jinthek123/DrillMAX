interface RecordToggleProps {
  recording: boolean
  onRecordingChange: (recording: boolean) => void
  /** 글자 없이 동그란 버튼만 (탭 줄, INFO 왼쪽) */
  compact?: boolean
}

/** 차트 등록 시작/중지: 켜 두면 캡쳐한 결과가 미갱신이어도 차트 그래프에 들어간다. */
export function RecordToggle({
  recording,
  onRecordingChange,
  compact = false,
}: RecordToggleProps) {
  const label = recording ? '차트 등록 중지' : '차트 등록 시작'
  return (
    <button
      type="button"
      className={`rec-toggle ${compact ? 'rec-toggle-compact' : 'rec-toggle-labeled'}${recording ? ' on' : ''}`}
      aria-label={label}
      title={label}
      onClick={() => onRecordingChange(!recording)}
    >
      {recording ? (
        <span className="rec-mark" />
      ) : (
        <svg className="rec-play" viewBox="0 0 12 12" aria-hidden="true">
          <path
            d="M3.8 3.5L3.8 8.5Q3.8 10.2 5.23 9.29L8.97 6.91Q10.4 6 8.97 5.09L5.23 2.71Q3.8 1.8 3.8 3.5Z"
            fill="currentColor"
          />
        </svg>
      )}
      {!compact && <span className="rec-label">{label}</span>}
    </button>
  )
}
