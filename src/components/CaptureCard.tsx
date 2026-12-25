import type { CaptureCardView } from '../lib/capture'
import { displaySongTitle } from '../lib/songCatalog'
import { ChartBadges } from './ChartBadges'
import { JUDGE_CHIP } from '../lib/judge'
import { FloorOrJudgement } from './JudgementChips'

function CaptureMarks({ card }: { card: CaptureCardView }) {
  return (
    <div className="capture-card-marks">
      {/* Sent는 위, MC/PP는 정확도 숫자와 같은 아래 줄.
          HJ · MJ는 왼쪽 층 자리에만 (두 번 보이지 않게), BEST는 성과 카드가 모두 기록 갱신이라 따로 붙이지 않는다 */}
      {card.sent && (
        <div className="capture-card-marks-top">
          {card.sent && (
            <span className="badge sent" title="V-Archive로 송신함">
              Sent
            </span>
          )}
        </div>
      )}
      <div className="capture-card-marks-row">
        {card.comboKind === 'PerfectPlay' && <span className="badge pp">PP</span>}
        {card.comboKind === 'MaxCombo' && <span className="badge mc">MC</span>}
      </div>
    </div>
  )
}

/** yy/mm/dd hh:mm:ss */
function formatCapturedAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const date = `${pad(d.getFullYear() % 100)}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  return `${date} ${time}`
}

interface CaptureCardProps {
  card: CaptureCardView
  /** 없으면 그래프 등록 버튼을 숨긴다 (미갱신 목록) */
  onAccept?: () => void
  /** 체크 버튼 설명 (기본: 그래프에 등록) */
  acceptLabel?: string
  onReject: () => void
}

export function CaptureCard({
  card,
  onAccept,
  acceptLabel = '그래프에 등록',
  onReject,
}: CaptureCardProps) {
  const sub = [card.composer, card.dlcCode].filter(Boolean).join(' · ')
  const capturedLabel = formatCapturedAt(card.capturedAt)

  return (
    <article
      className={`capture-card${card.isNewBest ? ' is-new-best' : ''}${
        card.comboKind === 'PerfectPlay' ? ' is-pp' : card.comboKind === 'MaxCombo' ? ' is-mc' : ''
      }${card.judge ? ` is-${JUDGE_CHIP[card.judge].cls}` : ''}`}
      aria-label="캡쳐 결과"
    >
      <div className="capture-card-song">
        {card.jacketUrl ? (
          <img
            className="song-jacket"
            src={card.jacketUrl}
            alt=""
            width={56}
            height={56}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="song-jacket capture-card-jacket-empty" aria-hidden />
        )}
        <div className="capture-card-meta">
          <h2 className="capture-card-title">{card.title ? displaySongTitle({ title: card.title }) : '제목 미인식'}</h2>
          {sub ? <p className="capture-card-sub">{sub}</p> : null}
          <div className="capture-card-badges">
            {card.button && card.difficulty ? (
              <ChartBadges
                button={card.button}
                difficulty={card.difficulty}
                level={card.level}
              />
            ) : (
              <span className="capture-card-missing">
                {[
                  card.button ?? '버튼 미인식',
                  card.difficulty ?? '난이도 미인식',
                ].join(' · ')}
              </span>
            )}
            {/* 하판·맥저는 서열표를 따르지 않는다: 층 대신 판정 뱃지 */}
            <FloorOrJudgement judge={card.judge} floorName={card.floorName} />
            {capturedLabel ? (
              <span className="capture-card-time mono" title="캡쳐 시각">
                {capturedLabel}
              </span>
            ) : null}
            {card.renewal ? (
              <span
                className={`badge ${card.renewal.isNew ? 'new' : 'day'}`}
                title={card.renewal.isNew ? '처음 등록한 기록' : 'V-ARCHIVE와 DrillMAX에서 마지막으로 갱신한 날부터'}
              >
                {card.renewal.label}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="capture-card-score" aria-label="인식 성적">
        {/* 이전 기록보다 오른 폭은 ACC. 왼쪽 */}
        <div className="capture-card-acc-line">
          {card.gainLabel ? (
            <span className="capture-card-gain mono" title="이전 기록보다 오른 정확도">
              {card.gainLabel.startsWith('▲') ? (
                <>
                  <span className="capture-card-gain-tri" aria-hidden="true">
                    ▲
                  </span>
                  {card.gainLabel.slice(1)}
                </>
              ) : (
                card.gainLabel
              )}
            </span>
          ) : null}
          <span className="capture-card-acc-label">Acc.</span>
        </div>
        <div className="capture-card-score-row">
          <CaptureMarks card={card} />
          <span className="capture-card-rate">
            <span>{card.accuracyLabel}</span>
          </span>
        </div>
      </div>

      <div className="capture-card-actions">
{onAccept ? (
        <button
          type="button"
          className="capture-card-action is-accept"
          aria-label={acceptLabel}
          title={acceptLabel}
          onClick={onAccept}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M5 12.5 9.5 17 19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        ) : null}
        <button
          type="button"
          className="capture-card-action is-reject"
          aria-label="삭제"
          title="삭제"
          onClick={onReject}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M7 7 17 17M17 7 7 17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </article>
  )
}
