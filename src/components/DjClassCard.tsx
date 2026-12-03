import type { DjClassMap } from '../lib/archiveApi'
import { classParts } from '../lib/djClass'

const BUTTONS = ['4B', '5B', '6B', '8B'] as const

/** 버튼별 DJ CLASS 카드 4장 (지금은 성과 탭에 안 그린다. 다시 쓸 때를 위해 남겨 둠) (`4 SS III`). 점수는 DJ POWER 환산점수. */
export function DjClassCard({ djClasses }: { djClasses: DjClassMap }) {
  return (
    <section className="dj-class-card" aria-label="V-ARCHIVE DJ CLASS">
      <span className="dj-class-card-title">DJ CLASS</span>
      <div className="dj-class-grid">
        {BUTTONS.map((button) => {
          const info = djClasses[button]
          const parts = info ? classParts(info.djClass) : null
          return (
            <div key={button} className="dj-class-cell" title={info ? `${button} ${info.djClass}` : `${button} 기록 없음`}>
              <div className="dj-class-cell-head">
                <span className="chart-badge" data-button={button}>
                  {button.replace('B', '')}
                </span>
                {parts ? (
                  <span className="dj-class-chip" data-tone={parts.tone}>
                    {parts.abbr}
                    {parts.step ? <small>{parts.step}</small> : null}
                  </span>
                ) : (
                  <span className="dj-class-chip dj-class-chip-empty">—</span>
                )}
              </div>
              <span className="dj-class-score mono">{info ? info.djPowerConversion.toFixed(2) : '—'}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
