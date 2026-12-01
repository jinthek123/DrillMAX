/**
 * 판정 모드 표기. 캡쳐·카드는 'HARD' | 'MAX', 차트·drillMax.json은 1 | 2 (0 또는 없음 = 노말).
 * 하드 판정 = 하판(HJ), 맥스 판정 = 맥저(MJ). 난이도 HD와는 무관하다.
 */
export type JudgedLabel = 'HARD' | 'MAX'

/** 1 → 'HARD', 2 → 'MAX', 그 외(노말) → null */
export function judgementLabel(code: number | null | undefined): JudgedLabel | null {
  return code === 1 ? 'HARD' : code === 2 ? 'MAX' : null
}

/** 'HARD' → 1, 'MAX' → 2, 그 외(노말) → null */
export function judgementCode(label: string | null | undefined): 1 | 2 | null {
  return label === 'HARD' ? 1 : label === 'MAX' ? 2 : null
}

/** HJ(하드 판정) · MJ(맥스 판정) 표기. 색 클래스는 게임 화면의 판정 뱃지(빨강 · 보라)를 따른다. */
export const JUDGE_CHIP: Record<JudgedLabel, { cls: 'hj' | 'mj'; text: 'HJ' | 'MJ'; title: string }> = {
  HARD: { cls: 'hj', text: 'HJ', title: 'HARD JUDGEMENT' },
  MAX: { cls: 'mj', text: 'MJ', title: 'MAX JUDGEMENT' },
}
