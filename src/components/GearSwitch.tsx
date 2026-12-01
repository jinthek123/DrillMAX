import { GEAR_SIDES, type GearSide } from '../lib/settings'

const GEAR_NAME: Record<GearSide, string> = { L: 'LEFT', C: 'CENTER', R: 'RIGHT' }

interface GearSwitchProps {
  gear: GearSide
  onChange: (gear: GearSide) => void
}

/** 기어 위치 스위치: 해·달 스위치처럼 손잡이가 L → C → R → L 로 옮겨 간다 */
export function GearSwitch({ gear, onChange }: GearSwitchProps) {
  const index = GEAR_SIDES.indexOf(gear)
  const next = GEAR_SIDES[(index + 1) % GEAR_SIDES.length]
  return (
    <button
      type="button"
      className="gear-switch"
      data-gear={gear}
      onClick={() => onChange(next)}
      aria-label={`기어 위치 ${GEAR_NAME[gear]} (누르면 ${GEAR_NAME[next]})`}
      title={`기어 위치: ${GEAR_NAME[gear]}. 누를 때마다 L → C → R 로 바뀝니다.`}
    >
      <span className="gear-switch-label">GEAR</span>
      <span className="gear-switch-track">
        <span className="gear-switch-knob" aria-hidden="true" />
        {GEAR_SIDES.map((side) => (
          <span
            key={side}
            className={`gear-switch-letter${side === gear ? ' is-on' : ''}`}
            aria-hidden="true"
          >
            {side}
          </span>
        ))}
      </span>
    </button>
  )
}
