import type { Play } from '../types'

/**
 * V-ARCHIVE 로그가 [미갱신]이라고 적은 플레이: 그때 최고 기록을 못 넘은 것이 확실하다.
 * 앱에서 등록한 기록(source 'manual')의 미갱신은 아직 성과로 ✓ 하지 않았다는 뜻이라, 점수로 직접 비교해야 한다.
 */
export function isLogMiss(play: Pick<Play, 'status' | 'source'>): boolean {
  return play.status === '미갱신' && play.source !== 'manual'
}

/** 로컬 그래프 PB만. [미갱신]·브이아카 archiveBest는 제외. 성과 판정용이다 (방금 등록한 미갱신과 비교하지 않게). */
export function computeLocalHighest(
  plays: Array<Pick<Play, 'accuracy' | 'status'>> | null | undefined,
): number | null {
  let fromPlays: number | null = null
  if (plays) {
    for (const p of plays) {
      if (p.status === '미갱신') continue
      if (fromPlays == null || p.accuracy > fromPlays) fromPlays = p.accuracy
    }
  }
  return fromPlays
}

/**
 * 화면에 보이는 HR = V-ARCHIVE 기록과 로컬 기록 중 높은 쪽.
 * 앱에서 등록한 기록은 ✓ 전([미갱신])이어도 넣고, V-ARCHIVE 로그의 [미갱신]만 뺀다.
 */
export function computeHighest(
  plays: Array<Pick<Play, 'accuracy' | 'status' | 'source'>> | null | undefined,
  archiveBest?: number | null,
): number | null {
  let fromPlays: number | null = null
  for (const p of plays ?? []) {
    if (!isLogMiss(p) && (fromPlays == null || p.accuracy > fromPlays)) fromPlays = p.accuracy
  }
  const fromArchive = archiveBest ?? null
  if (fromPlays == null && fromArchive == null) return null
  return Math.max(fromPlays ?? 0, fromArchive ?? 0)
}
