import type { Judge, JudgedMode } from '../types'

/**
 * 판정 모드 규격: 'NM' 노말 · 'HD' 하판(HJ) · 'MX' 맥저(MJ). 생략하거나 null이면 'NM'.
 * 난이도 HD · MX와는 무관하다.
 * 예전 버전이 저장한 값(1 · 2, 'HARD' · 'MAX')도 읽는다.
 */
export function readJudge(value: unknown): Judge {
  if (value === 'HD' || value === 'HARD' || value === 1) return 'HD'
  if (value === 'MX' || value === 'MAX' || value === 2) return 'MX'
  return 'NM'
}

/** 하판 · 맥저면 그 값, 노말이면 undefined (노말은 저장하지 않는다) */
export function judgedMode(value: unknown): JudgedMode | undefined {
  const judge = readJudge(value)
  return judge === 'NM' ? undefined : judge
}

/** HJ(하판) · MJ(맥저) 표기. 색 클래스는 게임 화면의 판정 뱃지(빨강 · 보라)를 따른다. */
export const JUDGE_CHIP: Record<JudgedMode, { cls: 'hj' | 'mj'; text: 'HJ' | 'MJ'; title: string }> = {
  HD: { cls: 'hj', text: 'HJ', title: 'HARD JUDGEMENT' },
  MX: { cls: 'mj', text: 'MJ', title: 'MAX JUDGEMENT' },
}
