interface RecordToggleProps {
  recording: boolean
  onRecordingChange: (recording: boolean) => void
}

/** 전체 성과 기록 시작/중지. 입구는 여러 개여도 상태는 하나. */
export function RecordToggle({
  recording,
  onRecordingChange,
}: RecordToggleProps) {
  const label = recording ? '등록 중지' : '등록 시작'
  return (
    <button
      type="button"
      className={`rec-toggle rec-toggle-labeled${recording ? ' on' : ''}`}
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
      <span className="rec-label">{label}</span>
    </button>
  )
}
