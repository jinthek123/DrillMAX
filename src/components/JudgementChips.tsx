import { JUDGE_CHIP, judgementLabel, type JudgedLabel } from '../lib/judgement'
import type { Chart } from '../types'
import { EMPTY_FLOOR, FloorMark } from './FloorMark'

export function JudgementChip({ kind }: { kind: JudgedLabel }) {
  const chip = JUDGE_CHIP[kind]
  return (
    <span className={`judge-chip ${chip.cls}`} title={chip.title}>
      {chip.text}
    </span>
  )
}

/**
 * 층(서열표) 자리. 하판·맥저는 서열표를 따르지 않으므로 층 대신 HJ·MJ 칩을 보인다.
 * `chart`(판정 모드 1·2) 또는 `judgement`('HARD'·'MAX') 중 하나로 정한다.
 */
export function FloorOrJudgement({
  chart,
  judgement,
  floorName,
}: {
  chart?: Pick<Chart, 'judgement'> | null
  judgement?: JudgedLabel | null
  floorName: string | null | undefined
}) {
  const kind = judgement ?? judgementLabel(chart?.judgement)
  return kind ? <JudgementChip kind={kind} /> : <FloorMark floorName={floorName || EMPTY_FLOOR} />
}
