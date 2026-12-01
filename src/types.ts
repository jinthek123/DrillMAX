export type ButtonMode = '4B' | '5B' | '6B' | '8B'
export type Difficulty = 'NM' | 'HD' | 'MX' | 'SC'

export interface Chart {
  id: string
  title: string
  button: ButtonMode
  difficulty: Difficulty
  createdAt: string
  /** songs.json title 번호. 자켓 파일명과 같다. */
  titleId?: number
  composer?: string
  dlcCode?: string
  /** 직접 정렬 순서. 작을수록 위 */
  order?: number
  /** 게임 표기 레벨. 상수(floor)와 다를 수 있다. */
  level?: number
  /** 패턴 상수. 161이면 16.1층 */
  floor?: number
  /** 화면에 보이는 층 수 */
  floorName?: string
  /** V-ARCHIVE에 저장된 최고기록 (미갱신 시 기준선용) */
  archiveBest?: number
  /**
   * 판정 모드 차트: 1 = 하드(하판), 2 = 맥스(맥저). 없으면 노말.
   * 같은 곡·버튼·난이도라도 판정 모드마다 따로 차트(그래프)를 둔다. 서열표·V-Archive와 무관하다.
   */
  judgement?: 1 | 2
}

export interface Play {
  id: string
  chartId: string
  accuracy: number
  playedAt: string
  maxCombo?: boolean
  source: 'manual' | 'log' | 'live'
  status?: '미갱신' | '성공'
}

/** 100% → Perfect Play (Max Combo 체크 없이도 PP) */
export function isPerfectPlay(accuracy: number, _maxCombo?: boolean): boolean {
  return accuracy >= 100
}

/** 차트별·하루(로컬 날짜) 최고 정확도 */
export interface DailyBest {
  /** YYYY-MM-DD (로컬) */
  date: string
  chartId: string
  accuracy: number
  playId?: string
  updatedAt: string
}

/**
 * 판정 모드. drillMax.json 플레이의 `judgement`: 0 또는 없음 = 노말, 1 = 하드(하판), 2 = 맥스(맥저).
 * 난이도 HD와는 무관하다.
 */
export type JudgementCode = 0 | 1 | 2

/**
 * 하판(1) · 맥저(2) 플레이 입력. 같은 곡·버튼·난이도의 그 판정 모드 차트(없으면 만든다)에 넣는다.
 */
export interface JudgedPlay {
  judgement: 1 | 2
  title: string
  button: ButtonMode
  difficulty: Difficulty
  accuracy: number
  playedAt: string
  maxCombo?: boolean
}

export interface AppData {
  charts: Chart[]
  plays: Play[]
  /** 차트별 Daily Best (날짜당 1개, 약 30일) */
  dailyBests?: DailyBest[]
  /**
   * 사용자가 지운 플레이 지문.
   * LIVE 스냅샷/이벤트가 같은 기록을 다시 넣지 못하게 함.
   */
  suppressedKeys?: string[]
}

export interface ParsedLogPlay {
  time: string
  button: ButtonMode
  difficulty: Difficulty
  title: string
  accuracy: number
  status: '미갱신' | '성공'
  maxCombo?: boolean
}

