/** 층 값(131 = 13.1층) → 칸 번호. 12.3 다음이 13.1이 되도록 하·중·상 세 칸씩 센다. */
export function floorStep(floor: number): number {
  const tier = Math.floor(floor / 10)
  const sub = Math.min(Math.max(floor % 10, 1), 3)
  return tier * 3 + (sub - 1)
}
