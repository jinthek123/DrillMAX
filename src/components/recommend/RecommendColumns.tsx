import type { RecommendPick, TagChip } from '../../lib/elixirRecommend'
import { jacketSrc } from '../../lib/jacketSrc'
import { displaySongTitle } from '../../lib/songCatalog'
import { ChartBadges } from '../ChartBadges'
import { FloorMark } from '../FloorMark'
import { Hang2botIcon } from '../Hang2botLogo'
import { RecordNote } from './RecordNote'
import { TagRadar } from './TagRadar'

export function SongTitle({
  title,
  titleJacket,
  as,
}: {
  title: string
  titleJacket?: string
  as: 'h1' | 'strong'
}) {
  const src = jacketSrc(titleJacket)
  const Tag = as
  return (
    <Tag className="song-title">
      {src ? <img className="song-jacket" src={src} alt="" loading="lazy" decoding="async" /> : null}
      <span>{displaySongTitle({ title })}</span>
    </Tag>
  )
}

export function RerollIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M13.2 8.2a5.2 5.2 0 1 1-1.5-3.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M11.4 1.8v3.3H8.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SectionHead({
  title,
  canReroll,
  onReroll,
}: {
  title: string
  canReroll: boolean
  onReroll: () => void
}) {
  return (
    <div className="recommend-section-head">
      <h2>
        <Hang2botIcon />
        {title}
      </h2>
      <button
        type="button"
        className="reroll-btn"
        aria-label={`${title} 다시 뽑기`}
        title="다시 뽑기"
        onClick={onReroll}
        disabled={!canReroll}
      >
        <RerollIcon />
      </button>
    </div>
  )
}

function RecommendColumn({
  title,
  button,
  picks,
  seedTags,
}: {
  title: string
  button: string
  picks: RecommendPick[]
  seedTags: TagChip[]
}) {
  return (
    <section className="recommend-section" aria-label={`행이봇 ${title}`}>
      <ol className="recommend-list">
        {picks.map((pick, index) => (
          <li key={`${pick.title}-${pick.pattern}`} className="recommend-card">
            <div className="recommend-card-head">
              <span className="recommend-rank">{index + 1}</span>
              <div>
                <SongTitle as="strong" title={pick.title} titleJacket={pick.titleJacket} />
                <p className="main-meta recommend-mode-line">
                  <ChartBadges
                    button={button}
                    difficulty={pick.pattern}
                    level={pick.level}
                  />
                  <FloorMark floorName={pick.floorName} delta={pick.floorDelta} />
                </p>
                {pick.record ? <RecordNote record={pick.record} /> : null}
              </div>
            </div>
            {pick.tags.length > 0 ? (
              <TagRadar button={button} tags={pick.tags} seedTags={seedTags} compact />
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function RecommendColumns({
  button,
  seedTags,
  picks,
  rests,
  onRerollPicks,
  onRerollRests,
}: {
  button: string
  /** 가운데 곡의 상수 (같은 상수를 청록색으로 표시) */
  seedTags: TagChip[]
  picks: RecommendPick[]
  rests: RecommendPick[]
  onRerollPicks: () => void
  onRerollRests: () => void
}) {
  return (
    <div className="recommend-board">
      <div className="recommend-heads">
        <SectionHead
          title="상수 기반 추천곡"
          canReroll={picks.length > 0}
          onReroll={onRerollPicks}
        />
        <SectionHead
          title="상수 기반 쉬는곡"
          canReroll={rests.length > 0}
          onReroll={onRerollRests}
        />
      </div>
      <div className="recommend-columns">
        <RecommendColumn
          title="상수 기반 추천곡"
          button={button}
          picks={picks}
          seedTags={seedTags}
        />
        <RecommendColumn
          title="상수 기반 쉬는곡"
          button={button}
          picks={rests}
          seedTags={seedTags}
        />
      </div>
    </div>
  )
}

export function SeedFaceMeta({
  button,
  pattern,
  level,
  floorName,
}: {
  button: string
  pattern: string
  level?: number
  floorName: string
}) {
  return (
    <p className="main-meta recommend-mode-line">
      <ChartBadges button={button} difficulty={pattern} level={level} />
      {floorName ? <FloorMark floorName={floorName} /> : null}
    </p>
  )
}