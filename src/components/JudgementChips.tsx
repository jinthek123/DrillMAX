import { JUDGE_CHIP } from '../lib/judge'
import type { Chart, JudgedMode } from '../types'
import { EMPTY_FLOOR, FloorMark } from './FloorMark'

export function JudgementChip({ kind }: { kind: JudgedMode }) {
  const chip = JUDGE_CHIP[kind]
  return (
    <span className={`judge-chip ${chip.cls}`} title={chip.title}>
      {chip.text}
    </span>
  )
}

/**
 * 층(서열표) 자리. 하판·맥저는 서열표를 따르지 않으므로 층 대신 HJ·MJ 칩을 보인다.
 * `chart`의 판정 모드 또는 `judge`('HD'·'MX') 중 하나로 정한다.
 */
export function FloorOrJudgement({
  chart,
  judge,
  floorName,
}: {
  chart?: Pick<Chart, 'judge'> | null
  judge?: JudgedMode | null
  floorName: string | null | undefined
}) {
  const kind = judge ?? chart?.judge
  return kind ? <JudgementChip kind={kind} /> : <FloorMark floorName={floorName || EMPTY_FLOOR} />
}
