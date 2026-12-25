import type { ButtonMode } from '../types'
import type { DjClassMap } from './archiveApi'

/** V-ARCHIVE DJ CLASS 이름 → 약어 · 색 단계 (높은 등급부터). */
export const DJ_CLASSES: Array<{ name: string; abbr: string; tone: string }> = [
  { name: 'THE LORD OF DJMAX', abbr: 'L.O.D.', tone: 'lod' },
  { name: 'BEAT MAESTRO', abbr: 'BM', tone: 'bm' },
  { name: 'SHOWSTOPPER', abbr: 'SS', tone: 'ss' },
  { name: 'HEADLINER', abbr: 'HL', tone: 'hl' },
  { name: 'TREND SETTER', abbr: 'TS', tone: 'ts' },
  { name: 'PROFESSIONAL', abbr: 'PF', tone: 'pf' },
  { name: 'HIGH CLASS', abbr: 'HC', tone: 'hc' },
  { name: 'PRO DJ', abbr: 'PDJ', tone: 'pdj' },
  { name: 'MIDDLEMAN', abbr: 'MM', tone: 'mm' },
  { name: 'STREET DJ', abbr: 'SDJ', tone: 'sdj' },
  { name: 'ROOKIE', abbr: 'RK', tone: 'rk' },
  { name: 'AMATEUR', abbr: 'AMT', tone: 'amt' },
  { name: 'TRAINEE', abbr: 'TRN', tone: 'trn' },
  { name: 'BEGINNER', abbr: 'BGN', tone: 'bgn' },
]

const STEPS = ['I', 'II', 'III', 'IV', 'V']

/** 등급 색 (styles/capture.css `.dj-class-chip[data-tone]`와 같다). 이미지로 저장할 때 쓴다. L.O.D.는 두 색 그라데이션. */
export const DJ_CLASS_TONE_COLORS: Record<string, string | [string, string]> = {
  lod: ['#f3b4f0', '#a8e6fb'],
  bm: '#ff6f86',
  ss: '#ff8a72',
  hl: '#ff9a5c',
  ts: '#ffac52',
  pf: '#ffcf57',
  hc: '#ffff66',
  pdj: '#c8e84b',
  mm: '#9be28a',
  sdj: '#95ebcb',
  rk: '#6fe2d6',
  amt: '#8ecbd9',
  trn: '#a9cff0',
  bgn: '#c0c0c0',
}

/**
 * DJ CLASS별 요구 DJ POWER (djPowerConversion). 등급 안은 IV → III → II → I 순으로 오른다.
 * THE LORD OF DJMAX(9980) · BEGINNER(0)는 숫자가 없다.
 */
const REQUIRED_POWER: Record<string, number | [number, number, number, number]> = {
  'THE LORD OF DJMAX': 9980,
  'BEAT MAESTRO': [9900, 9930, 9950, 9970],
  SHOWSTOPPER: [9700, 9750, 9800, 9850],
  HEADLINER: [9400, 9500, 9600, 9650],
  'TREND SETTER': [9000, 9100, 9200, 9300],
  PROFESSIONAL: [8600, 8700, 8800, 8900],
  'HIGH CLASS': [7800, 8000, 8200, 8400],
  'PRO DJ': [7000, 7200, 7400, 7600],
  MIDDLEMAN: [6200, 6400, 6600, 6800],
  'STREET DJ': [5200, 5500, 5800, 6000],
  ROOKIE: [4000, 4300, 4600, 4900],
  AMATEUR: [2400, 2800, 3200, 3600],
  TRAINEE: [500, 1000, 1500, 2000],
  BEGINNER: 0,
}

/** 요구 DJ POWER 표에서 그 점수의 DJ CLASS (`9771.65` → `SHOWSTOPPER III`) */
export function classFromConversion(conversion: number): string {
  for (const { name } of DJ_CLASSES) {
    const need = REQUIRED_POWER[name]
    if (typeof need === 'number') {
      if (conversion >= need) return name
      continue
    }
    // I(가장 높음)부터 본다
    for (let i = 3; i >= 0; i--) {
      if (conversion >= need[i]) return `${name} ${STEPS[3 - i]}`
    }
  }
  return 'BEGINNER'
}

/** 최상위 등급은 숫자가 없고 표기가 다를 수 있다 (V-ARCHIVE 문서에 목록이 없음) */
const NAME_ALIASES: Record<string, string> = {
  'LORD OF DJMAX': 'THE LORD OF DJMAX',
  'L.O.D.': 'THE LORD OF DJMAX',
  'L.O.D': 'THE LORD OF DJMAX',
  LOD: 'THE LORD OF DJMAX',
  TRENDSETTER: 'TREND SETTER',
  'PRO-DJ': 'PRO DJ',
  'STREET-DJ': 'STREET DJ',
}

/**
 * `SHOWSTOPPER III` → { name: 'SHOWSTOPPER', step: 'III' }.
 * THE LORD OF DJMAX · BEGINNER처럼 숫자가 없는 등급은 step ''. 아라비아 숫자(`MIDDLEMAN 2`)도 로마 숫자로 바꾼다.
 */
function splitClass(djClass: string): { name: string; step: string } {
  const upper = djClass.trim().toUpperCase().replace(/\s+/g, ' ')
  const match = /^(.*?)(?:\s+(I{1,3}|IV|V|[1-5]))?$/.exec(upper)
  const rawName = match?.[1] ?? upper
  const rawStep = match?.[2] ?? ''
  const step = /^[1-5]$/.test(rawStep) ? STEPS[Number(rawStep) - 1] : rawStep
  return { name: NAME_ALIASES[rawName] ?? rawName, step }
}

/** `SHOWSTOPPER III` → { abbr: 'SS', step: 'III', tone: 'ss' }. 모르는 이름은 그대로. */
export function classParts(djClass: string): { abbr: string; step: string; tone: string } {
  const { name, step } = splitClass(djClass)
  const known = DJ_CLASSES.find((c) => c.name === name)
  return known ? { abbr: known.abbr, step, tone: known.tone } : { abbr: djClass, step: '', tone: 'bgn' }
}

/** 색 단계만 (`SHOWSTOPPER I` → 'ss'). 모르면 'bgn'. */
export function classTone(djClass: string): string {
  return classParts(djClass).tone
}

/**
 * 높을수록 작은 순위 값. 같은 등급 안에서는 I이 가장 높다 (MIDDLEMAN III → II가 승급).
 * 모르는 이름이면 null.
 */
export function djClassRank(djClass: string): number | null {
  const { name, step } = splitClass(djClass)
  const tier = DJ_CLASSES.findIndex((c) => c.name === name)
  if (tier < 0) return null
  const stepValue = step ? STEPS.indexOf(step) + 1 : 0
  return tier * 10 + stepValue
}

export interface DjClassPromotion {
  button: ButtonMode
  from: string
  to: string
}

/** 송신 전후 DJ CLASS를 비교해 오른 버튼만 고른다. 처음 생긴 클래스나 내려간 것은 빼고. */
export function findDjClassPromotions(
  before: DjClassMap | null,
  after: DjClassMap | null,
  buttons: readonly ButtonMode[],
): DjClassPromotion[] {
  if (!before || !after) return []
  const out: DjClassPromotion[] = []
  for (const button of buttons) {
    const prev = before[button]
    const next = after[button]
    if (!prev || !next) continue
    // 이름으로 비교하고, 모르는 이름이면 요구 DJ POWER 표로 등급을 정한다
    const fromName = djClassRank(prev.djClass) != null ? prev.djClass : classFromConversion(prev.djPowerConversion)
    const toName = djClassRank(next.djClass) != null ? next.djClass : classFromConversion(next.djPowerConversion)
    const a = djClassRank(fromName)
    const b = djClassRank(toName)
    if (a != null && b != null && b < a) out.push({ button, from: fromName, to: toName })
  }
  return out
}

/** 성과 탭 위 승급 축하 카드 (닫을 때까지 남는다) */
export interface DjClassPromotionEvent {
  id: string
  at: string
  items: DjClassPromotion[]
}

const PROMOTION_KEY = 'drillmax-djclass-promotions-v1'

export function loadPromotionEvents(): DjClassPromotionEvent[] {
  try {
    const raw = localStorage.getItem(PROMOTION_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (e): e is DjClassPromotionEvent =>
        !!e && typeof e === 'object' && typeof e.id === 'string' && Array.isArray(e.items) && e.items.length > 0,
    )
  } catch {
    return []
  }
}

export function savePromotionEvents(events: DjClassPromotionEvent[]): void {
  try {
    localStorage.setItem(PROMOTION_KEY, JSON.stringify(events))
  } catch {
    // 저장을 못 해도 이번 화면에는 보인다
  }
}
