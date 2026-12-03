import { classTone, type DjClassPromotionEvent } from '../lib/djClass'

/** 성과 탭 맨 위: V-ARCHIVE 송신 뒤 DJ CLASS가 올랐을 때의 축하 카드 */
export function DjPromotionCard({
  event,
  onClose,
}: {
  event: DjClassPromotionEvent
  onClose: () => void
}) {
  return (
    <section className="dj-promo-card" aria-label="DJ CLASS 승급">
      <div className="dj-promo-body">
        <p className="dj-promo-title">DJ CLASS UPDATE !</p>
        {event.items.map((item) => (
          <p key={item.button} className="dj-promo-line">
            <span className="chart-badge" data-button={item.button}>
              {item.button}
            </span>
            <span className="dj-promo-from">{item.from}</span>
            <span className="dj-promo-arrow" aria-hidden="true">
              →
            </span>
            <span className="dj-class-chip dj-promo-to" data-tone={classTone(item.to)}>
              {item.to}
            </span>
          </p>
        ))}
      </div>
      <button type="button" className="btn-icon dj-promo-close" aria-label="닫기" title="닫기" onClick={onClose}>
        ✕
      </button>
    </section>
  )
}
