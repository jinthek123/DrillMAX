import type {
  AppData,
  ButtonMode,
  Chart,
  ChartGroup,
  DailyBest,
  Difficulty,
  Play,
  Judge,
  JudgedMode,
} from '../types'
import { buildSongIndex, chartSong, type SongEntry } from './songCatalog'
import { isDiscardAccuracy } from './dailyBest'
import { judgedMode } from './judge'
import { round2 } from './math'

/** V-ARCHIVE songs.json 과 맞춘 패턴 필드 + DrillMax 성적 */
export interface DrillMaxPattern {
  level?: number
  floor?: number | null
  floorName?: string | null
  /** 로컬 최고 정확도 (archive API의 score 와 동일 의미) */
  score?: number
  maxCombo?: boolean
  /** V-ARCHIVE PB */
  archiveBest?: number
  /** 전체 성과·사이드바의 직접 정렬 순서 */
  order?: number
  /** 단일 곡: 모든 플레이 (시·분·초 포함) */
  plays?: Array<{
    id?: string
    at: string
    score: number
    maxCombo?: boolean
    status?: '미갱신' | '성공'
    source?: Play['source']
  }>
  /** 전체 성과용 일최고 (날짜당 1개) — plays 있으면 로드 시 재계산 가능 */
  dailyBests?: Array<{
    date: string
    score: number
    maxCombo?: boolean
    status?: '미갱신' | '성공'
    source?: Play['source']
    updatedAt?: string
  }>
}

export interface DrillMaxSong {
  /** songs.json 의 title (곡 ID). 모르면 null */
  title: number | null
  name: string
  composer: string
  dlcCode: string
  patterns: Partial<
    Record<ButtonMode, Partial<Record<Difficulty, DrillMaxPattern>>>
  >
}

export interface DrillMaxFile {
  version: 1
  updatedAt: string
  nickname?: string
  /** 삭제된 LIVE/로그 플레이 지문 (재수집 방지) */
  suppressedKeys?: string[]
  songs: DrillMaxSong[]
}

/** 사용자 기록. 차트는 기준 정보 스냅샷, 플레이는 사건 로그. */
export interface RecordChart {
  id: string
  titleId: number | null
  title: string
  composer?: string
  dlcCode?: string
  button: ButtonMode
  difficulty: Difficulty
  level?: number
  floor?: number
  floorName?: string
  order?: number
  archiveBest?: number
  createdAt: string
  /** 판정 모드 차트: 'HD' 하판 · 'MX' 맥저. 없으면 노말 */
  judge?: JudgedMode
  /** 1.4.5까지의 이름 (1 하판 · 2 맥저). 읽기만 한다 */
  judgement?: number
  /** 사이드바 묶음 id (groups) */
  groupId?: string
}

export interface RecordPlay {
  id: string
  chartId: string
  at: string
  score: number
  maxCombo?: boolean
  status?: '미갱신' | '성공'
  source?: Play['source']
  /** 판정 모드: 'HD' 하판 · 'MX' 맥저. 없으면 노말. 그 플레이의 차트 판정 모드와 같다. */
  judge?: JudgedMode
  /** 1.4.5까지의 이름 (1 하판 · 2 맥저). 읽기만 한다 */
  judgement?: number
  /** 예전 형식(차트 없이 저장한 하판·맥저 플레이)을 읽을 때만 쓴다 */
  title?: string
  button?: ButtonMode
  difficulty?: Difficulty
}

export interface RecordFile {
  version: 2
  updatedAt: string
  nickname?: string
  suppressedKeys?: string[]
  /** 사이드바 차트 묶음 (미션곡 · 사설 단위인정 등) */
  groups?: ChartGroup[]
  charts: RecordChart[]
  plays: RecordPlay[]
}

/** 저장된 묶음 목록을 읽는다 (모양이 맞는 것만) */
function readGroups(value: unknown): ChartGroup[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: ChartGroup[] = []
  for (const g of value) {
    if (!g || typeof g.id !== 'string' || typeof g.name !== 'string') continue
    const group: ChartGroup = { id: g.id, name: g.name }
    if (g.collapsed === true) group.collapsed = true
    if (typeof g.order === 'number' && Number.isFinite(g.order)) group.order = g.order
    out.push(group)
  }
  return out
}

const BUTTONS: ButtonMode[] = ['4B', '5B', '6B', '8B']
const DIFFS: Difficulty[] = ['NM', 'HD', 'MX', 'SC']

function stableChartId(
  name: string,
  button: ButtonMode,
  difficulty: Difficulty,
  judge: Judge = 'NM',
): string {
  // 예전 파일의 id와 같게 하판은 J1, 맥저는 J2
  const suffix = judge === 'HD' ? '|J1' : judge === 'MX' ? '|J2' : ''
  return `rf:${button}|${difficulty}|${name}${suffix}`
}

function finiteLevel(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** AppData → 사용자 기록 파일. 일최고는 저장하지 않고 플레이에서 다시 만든다. */
export function toRecordFile(
  data: AppData,
  opts?: { nickname?: string; catalog?: SongEntry[] },
): RecordFile {
  // 곡 정보(작곡가 · DLC · 레벨 · 층)는 songs.json이 기준. 곡 목록에 없을 때만 차트에 남은 값을 쓴다.
  const cat = buildSongIndex(opts?.catalog ?? [])
  const charts = data.charts.map((chart) => {
    const meta = chartSong(cat, chart)
    const catPat = meta?.patterns?.[chart.button]?.[chart.difficulty]
    const composer = meta?.composer || chart.composer || ''
    const dlcCode = meta?.dlcCode || chart.dlcCode || ''
    const row: RecordChart = {
      id: chart.id,
      titleId: meta?.title ?? chart.titleId ?? null,
      title: chart.title,
      button: chart.button,
      difficulty: chart.difficulty,
      createdAt: chart.createdAt,
    }
    if (composer) row.composer = composer
    if (dlcCode) row.dlcCode = dlcCode
    const level = catPat ? catPat.level : chart.level
    if (finiteLevel(level) != null) row.level = finiteLevel(level)
    const floor = catPat ? catPat.floor : chart.floor
    if (typeof floor === 'number' && Number.isFinite(floor)) row.floor = floor
    const floorName = (catPat ? catPat.floorName : chart.floorName) || ''
    if (floorName) row.floorName = floorName
    if (typeof chart.order === 'number') row.order = chart.order
    if (typeof chart.archiveBest === 'number') row.archiveBest = round2(chart.archiveBest)
    if (chart.judge) row.judge = chart.judge
    if (chart.groupId) row.groupId = chart.groupId
    return row
  })
  const judgeOf = new Map(
    data.charts.filter((chart) => chart.judge).map((chart) => [chart.id, chart.judge!]),
  )
  charts.sort(
    (a, b) =>
      (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) ||
      a.title.localeCompare(b.title, 'ko') ||
      a.button.localeCompare(b.button) ||
      a.difficulty.localeCompare(b.difficulty),
  )

  const plays = data.plays.map((play) => {
    const row: RecordPlay = {
      id: play.id,
      chartId: play.chartId,
      at: play.playedAt,
      score: round2(play.accuracy),
      source: play.source,
    }
    if (play.maxCombo) row.maxCombo = true
    if (play.status) row.status = play.status
    // 판정 모드: 하판 HD · 맥저 MX (노말은 적지 않는다)
    const judge = judgeOf.get(play.chartId)
    if (judge) row.judge = judge
    return row
  })
  plays.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))

  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    nickname: opts?.nickname || undefined,
    suppressedKeys:
      data.suppressedKeys && data.suppressedKeys.length > 0
        ? data.suppressedKeys
        : undefined,
    groups: data.groups && data.groups.length > 0 ? data.groups : undefined,
    charts,
    plays,
  }
}

/** DrillMax.json → AppData */
export function fromDrillMaxFile(file: DrillMaxFile): AppData {
  const charts: Chart[] = []
  const plays: Play[] = []
  const dailyBests: DailyBest[] = []

  for (const song of file.songs ?? []) {
    const name = song.name?.trim()
    if (!name) continue
    for (const button of BUTTONS) {
      const byDiff = song.patterns?.[button]
      if (!byDiff) continue
      for (const difficulty of DIFFS) {
        const pat = byDiff[difficulty]
        if (!pat) continue
        const id = stableChartId(name, button, difficulty)
        charts.push({
          id,
          title: name,
          button,
          difficulty,
          createdAt: file.updatedAt || new Date().toISOString(),
          titleId: typeof song.title === 'number' ? song.title : undefined,
          composer: song.composer || undefined,
          dlcCode: song.dlcCode || undefined,
          archiveBest: pat.archiveBest,
          order: typeof pat.order === 'number' ? pat.order : undefined,
          level:
            typeof pat.level === 'number' && Number.isFinite(pat.level)
              ? pat.level
              : undefined,
          floor: typeof pat.floor === 'number' && Number.isFinite(pat.floor) ? pat.floor : undefined,
          floorName: pat.floorName || undefined,
        })

        if (Array.isArray(pat.plays) && pat.plays.length > 0) {
          for (const row of pat.plays) {
            const score = round2(row.score)
            if (isDiscardAccuracy(score)) continue
            const at = row.at || file.updatedAt || new Date().toISOString()
            plays.push({
              id: row.id || crypto.randomUUID(),
              chartId: id,
              accuracy: score,
              playedAt: new Date(at).toISOString(),
              maxCombo: row.maxCombo,
              source: row.source ?? 'log',
              status: row.status,
            })
          }
        } else if (Array.isArray(pat.dailyBests) && pat.dailyBests.length > 0) {
          // 구포맷: 일최고만 있음 → 정오 스텁으로 복원 (LIVE 배지 오인 방지)
          for (const d of pat.dailyBests) {
            const score = round2(d.score)
            if (isDiscardAccuracy(score)) continue
            const playId = crypto.randomUUID()
            const playedAt = `${d.date}T12:00:00`
            plays.push({
              id: playId,
              chartId: id,
              accuracy: score,
              playedAt: new Date(playedAt).toISOString(),
              maxCombo: d.maxCombo,
              source: 'log',
              status: d.status,
            })
          }
        } else if (
          typeof pat.score === 'number' &&
          !isDiscardAccuracy(pat.score)
        ) {
          const playId = crypto.randomUUID()
          plays.push({
            id: playId,
            chartId: id,
            accuracy: round2(pat.score),
            playedAt: file.updatedAt || new Date().toISOString(),
            maxCombo: pat.maxCombo,
            source: 'log',
          })
        }

        for (const row of pat.dailyBests ?? []) {
          const score = round2(row.score)
          if (!row.date || isDiscardAccuracy(score)) continue
          dailyBests.push({
            date: row.date,
            chartId: id,
            accuracy: score,
            updatedAt: row.updatedAt || `${row.date}T12:00:00.000Z`,
          })
        }
      }
    }
  }

  return {
    charts,
    plays,
    dailyBests,
    suppressedKeys: Array.isArray(file.suppressedKeys)
      ? file.suppressedKeys
      : undefined,
  }
}

const BUTTON_SET = new Set<string>(BUTTONS)
const DIFF_SET = new Set<string>(DIFFS)

function isButton(value: unknown): value is ButtonMode {
  return typeof value === 'string' && BUTTON_SET.has(value)
}

function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && DIFF_SET.has(value)
}

/** 기록 파일 v2 → AppData. 일최고는 플레이에서 다시 계산한다. */
export function fromRecordFile(file: RecordFile): AppData {
  const charts: Chart[] = []
  const plays: Play[] = []
  for (const row of file.charts ?? []) {
    if (!row || typeof row.id !== 'string' || typeof row.title !== 'string') continue
    if (!isButton(row.button) || !isDifficulty(row.difficulty)) continue
    charts.push({
      id: row.id,
      title: row.title.trim(),
      button: row.button,
      difficulty: row.difficulty,
      createdAt: row.createdAt || file.updatedAt || new Date().toISOString(),
      titleId: typeof row.titleId === 'number' ? row.titleId : undefined,
      composer: row.composer || undefined,
      dlcCode: row.dlcCode || undefined,
      order: typeof row.order === 'number' ? row.order : undefined,
      level: finiteLevel(row.level),
      floor: typeof row.floor === 'number' && Number.isFinite(row.floor) ? row.floor : undefined,
      floorName: row.floorName || undefined,
      archiveBest: typeof row.archiveBest === 'number' ? row.archiveBest : undefined,
      judge: judgedMode(row.judge ?? row.judgement),
      groupId: typeof row.groupId === 'string' ? row.groupId : undefined,
    })
  }
  const chartById = new Map(charts.map((chart) => [chart.id, chart]))
  for (const row of file.plays ?? []) {
    // 예전 형식: 판정 모드 차트 없이 저장한 하판·맥저 플레이 → 그 판정 모드 차트로 옮긴다.
    const judge = judgedMode(row?.judge ?? row?.judgement)
    if (row && judge) {
      const owner = chartById.get(row.chartId)
      if (!owner || owner.judge !== judge) {
        const title = (typeof row.title === 'string' ? row.title : owner?.title)?.trim()
        const button = isButton(row.button) ? row.button : owner?.button
        const difficulty = isDifficulty(row.difficulty) ? row.difficulty : owner?.difficulty
        if (!title || !button || !difficulty) continue
        const id = stableChartId(title, button, difficulty, judge)
        if (!chartById.has(id)) {
          const chart: Chart = {
            id,
            title,
            button,
            difficulty,
            createdAt: row.at || file.updatedAt || new Date().toISOString(),
            judge,
          }
          charts.push(chart)
          chartById.set(id, chart)
        }
        row.chartId = id
      }
    }
    if (!row || typeof row.id !== 'string' || !chartById.has(row.chartId)) continue
    if (typeof row.score !== 'number' || !Number.isFinite(row.score)) continue
    const score = round2(row.score)
    if (isDiscardAccuracy(score)) continue
    const source = row.source === 'manual' || row.source === 'live' || row.source === 'log' ? row.source : 'log'
    plays.push({
      id: row.id,
      chartId: row.chartId,
      accuracy: score,
      playedAt: new Date(row.at || file.updatedAt || Date.now()).toISOString(),
      maxCombo: row.maxCombo === true,
      source,
      status: row.status === '미갱신' || row.status === '성공' ? row.status : undefined,
    })
  }
  return {
    charts,
    plays,
    dailyBests: [],
    suppressedKeys: Array.isArray(file.suppressedKeys) ? file.suppressedKeys : undefined,
    groups: readGroups(file.groups),
  }
}

/** v2 기록 파일, v1 곡 트리, 구 AppData JSON 을 모두 읽는다. */
export function parsePersistedJson(raw: string): AppData {
  const parsed = JSON.parse(raw) as RecordFile | DrillMaxFile | AppData
  if (parsed && typeof parsed === 'object' && (parsed as RecordFile).version === 2 && Array.isArray((parsed as RecordFile).charts)) {
    return fromRecordFile(parsed as RecordFile)
  }
  if (
    parsed &&
    typeof parsed === 'object' &&
    'songs' in parsed &&
    Array.isArray((parsed as DrillMaxFile).songs)
  ) {
    return fromDrillMaxFile(parsed as DrillMaxFile)
  }
  const legacy = parsed as AppData
  if (!Array.isArray(legacy.charts) || !Array.isArray(legacy.plays)) {
    throw new Error('잘못된 JSON 형식입니다.')
  }
  return {
    charts: legacy.charts,
    plays: legacy.plays,
    dailyBests: Array.isArray(legacy.dailyBests) ? legacy.dailyBests : [],
    suppressedKeys: Array.isArray(legacy.suppressedKeys)
      ? legacy.suppressedKeys
      : undefined,
    groups: readGroups(legacy.groups),
  }
}

export function stringifyRecord(file: RecordFile): string {
  return JSON.stringify(file, null, 2)
}
