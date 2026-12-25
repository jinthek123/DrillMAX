import { mkdir, writeFile } from '@tauri-apps/plugin-fs'
import { revealItemInDir } from '@tauri-apps/plugin-opener'
import { difficultyTone } from '../difficultyTone'
import { isTauri } from '../bridgeUrl'
import { joinPath } from '../pathJoin'
import { resolvePersistPath } from '../autoPersist'
import type { Difficulty } from '../../types'
import type { CaptureCardView } from './captureCard'
import { displaySongTitle } from '../songCatalog'
import { classTone, DJ_CLASS_TONE_COLORS, type DjClassPromotionEvent } from '../djClass'

/** 성과 이미지는 데이터 파일 옆 `성과` 폴더에 쌓는다. */
export const ACHIEVEMENT_DIR = '성과'

/** 이미지 1배 기준 크기. 실제로는 SCALE배로 그려 글자가 또렷하게 나온다. */
const WIDTH = 960
const PAD = 40
const ROW_H = 92
const ROW_GAP = 12
/** 뱃지 너비 (앱의 --tag-h 22px × 비율 1.5 · 2.5 · 3.25) */
const TAG_SHORT = 33
const TAG_LONG = 55
const TAG_WIDE = 71.5
/** 머리 글자 기준선 / 첫 카드 위치 */
const HEAD_BASE = PAD + 30
const HEAD_H = HEAD_BASE + 26
/** 마지막 카드 아래 ~ 바닥 출처 ~ 끝 */
const FOOT_H = 58
const JACKET = 64
/** 제목 옆 DrillMAX 로고 (사이드바와 같은 앱 아이콘, public/app-icon.png) */
const APP_ICON_URL = './app-icon.png'
const LOGO_SIZE = 32
/** 이미지 전체 모서리 둥글기 (1배 기준 px) */
const IMAGE_RADIUS = 24
const SCALE = 2
/** DJ CLASS 승급 카드: 위아래 여백 · 제목 줄 · 버튼마다 한 줄 */
const PROMO_PAD = 16
const PROMO_TITLE_H = 30
const PROMO_LINE_H = 32
const PROMO_GAP = 12

function promoHeight(event: DjClassPromotionEvent) {
  return PROMO_PAD * 2 + PROMO_TITLE_H + event.items.length * PROMO_LINE_H
}

interface Look {
  color: string
  background: string
  border: string
  font: string
}

/** 앱에 실제로 그려진 모양(테마 포함)을 그대로 쓰려고, 같은 클래스의 숨은 요소에서 색·글꼴을 읽는다. */
function probeLooks(host: HTMLElement) {
  const box = document.createElement('div')
  box.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;'
  box.innerHTML = `
    <main class="main"><article class="capture-card" data-k="card">
      <h2 class="capture-card-title" data-k="title">A</h2>
      <p class="capture-card-sub" data-k="sub">A</p>
      <span class="capture-card-acc-label" data-k="acc">A</span>
      <span class="capture-card-rate" data-k="rate">A</span>
      <span class="floor-mark" data-k="floor"><span class="mono">A</span></span>
      <span class="capture-card-time mono" data-k="time">A</span>
      <span class="chart-badge" data-button="4B" data-k="4B">A</span>
      <span class="chart-badge" data-button="5B" data-k="5B">A</span>
      <span class="chart-badge" data-button="6B" data-k="6B">A</span>
      <span class="chart-badge" data-button="8B" data-k="8B">A</span>
      <span class="chart-badge" data-tone="nm" data-k="nm">A</span>
      <span class="chart-badge" data-tone="hd" data-k="hd">A</span>
      <span class="chart-badge" data-tone="mx" data-k="mx">A</span>
      <span class="chart-badge" data-tone="sc" data-k="sc">A</span>
      <span class="chart-badge" data-tone="sc-1" data-k="sc-1">A</span>
      <span class="chart-badge" data-tone="sc-6" data-k="sc-6">A</span>
      <span class="chart-badge" data-tone="sc-11" data-k="sc-11">A</span>
      <span class="badge pp" data-k="pp">A</span>
      <span class="badge mc" data-k="mc">A</span>
      <span class="badge record" data-k="record">A</span>
      <span class="badge day" data-k="day">A</span>
      <span class="badge new" data-k="new">A</span>
      <span class="judge-chip hj" data-k="hj">A</span>
      <span class="judge-chip mj" data-k="mj">A</span>
      <span class="eyebrow" data-k="eyebrow">A</span>
      <span class="capture-card-gain-tri" data-k="gainTri">A</span>
      <p class="dj-promo-title" data-k="promoTitle">A</p>
      <span class="dj-promo-from" data-k="promoFrom">A</span>
    </article></main>`
  host.appendChild(box)
  const looks = new Map<string, Look>()
  box.querySelectorAll<HTMLElement>('[data-k]').forEach((el) => {
    const cs = getComputedStyle(el)
    looks.set(el.dataset.k!, {
      color: cs.color,
      background: cs.backgroundColor,
      border: cs.borderTopColor,
      font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
    })
  })
  const page = getComputedStyle(document.body).backgroundColor
  const root = getComputedStyle(host)
  const text = root.getPropertyValue('--fw-text').trim() || '400'
  const strong = root.getPropertyValue('--fw-strong').trim() || '400'
  const family = getComputedStyle(document.body).fontFamily
  box.remove()
  const get = (k: string) => looks.get(k)!
  return { get, page, family, text, strong }
}

function isClear(color: string) {
  return !color || color === 'transparent' || /rgba\(.*,\s*0\)$/.test(color)
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

/** 동명곡은 아래 줄에 작곡가가 있으니 제목만 보인다. */
function displayTitle(c: CaptureCardView) {
  return c.title ? displaySongTitle({ title: c.title }) : '제목 미인식'
}

/** 글자가 칸을 넘으면 …로 줄인다. */
function fitText(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

function stamp(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    label: `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
    file: `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`,
  }
}

/**
 * 성과 카드 전부를 한 장의 PNG(둥근 모서리)로 그린다.
 * `host`는 테마가 적용된 화면 안의 요소 (색을 읽을 때만 잠깐 붙였다 뗀다).
 */
export async function renderAchievementImage(
  cards: CaptureCardView[],
  host: HTMLElement,
  now = new Date(),
  /** 성과 위에 함께 그릴 DJ CLASS 승급 카드 */
  promotions: DjClassPromotionEvent[] = [],
): Promise<Blob> {
  // 아직 화면에 안 쓰였어도 미리 불러와야 캔버스 글자가 대체 글꼴로 그려지지 않는다
  await Promise.all(
    ["400 16px 'Lato'", "700 16px 'Outfit'", "400 16px 'Noto Sans CJK KR'"].map((font) =>
      document.fonts?.load(font, 'A가').catch(() => []),
    ),
  )
  const look = probeLooks(host)
  const card = look.get('card')
  const promoTotal = promotions.reduce((sum, e) => sum + promoHeight(e) + PROMO_GAP, 0)
  const cardsH = cards.length > 0 ? cards.length * (ROW_H + ROW_GAP) - ROW_GAP : 0
  const height = HEAD_H + promoTotal + cardsH + FOOT_H

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')!
  ctx.scale(SCALE, SCALE)
  ctx.textBaseline = 'alphabetic'

  // 바탕: 모서리를 둥글게 자른다 (PNG라 모서리 밖은 투명). 이후 그리는 것도 이 안에만 그려진다.
  roundRect(ctx, 0, 0, WIDTH, height, IMAGE_RADIUS)
  ctx.clip()
  ctx.fillStyle = isClear(look.page) ? '#1a1326' : look.page
  ctx.fillRect(0, 0, WIDTH, height)

  // 머리: "Achievement with [로고] DrillMAX" · 오른쪽에 날짜·곡 수, 같은 기준선
  const when = stamp(now)
  const logo = await loadImage(APP_ICON_URL)
  let hx = PAD + 2
  ctx.fillStyle = look.get('title').color
  ctx.font = `${look.strong} 30px ${look.family}`
  ctx.fillText('Achievement', hx, HEAD_BASE)
  hx += ctx.measureText('Achievement').width + 10
  ctx.fillStyle = look.get('sub').color
  ctx.font = `${look.text} 20px ${look.family}`
  ctx.fillText('with', hx, HEAD_BASE)
  hx += ctx.measureText('with').width + 10
  if (logo) {
    // 앱 아이콘 (사이드바 로고와 같은 그림), 글자 높이 가운데에 맞춘다
    const top = HEAD_BASE - 26
    ctx.save()
    roundRect(ctx, hx, top, LOGO_SIZE, LOGO_SIZE, 8)
    ctx.clip()
    ctx.drawImage(logo, hx, top, LOGO_SIZE, LOGO_SIZE)
    ctx.restore()
    hx += LOGO_SIZE + 8
  }
  ctx.fillStyle = look.get('eyebrow').color
  ctx.font = `700 30px Outfit, ${look.family}`
  ctx.fillText('DrillMAX', hx, HEAD_BASE)
  ctx.fillStyle = look.get('sub').color
  ctx.font = `${look.text} 14px ${look.family}`
  ctx.textAlign = 'right'
  ctx.fillText(`${when.label} · ${cards.length}곡`, WIDTH - PAD - 2, HEAD_BASE)
  ctx.textAlign = 'left'

  const jackets = await Promise.all(
    cards.map((c) => (c.jacketUrl ? loadImage(c.jacketUrl) : Promise.resolve(null))),
  )

  // DJ CLASS 승급 카드 (성과 카드 위)
  let py = HEAD_H
  for (const event of promotions) {
    drawPromotion(ctx, look, event, py)
    py += promoHeight(event) + PROMO_GAP
  }

  cards.forEach((c, i) => {
    const y = HEAD_H + promoTotal + i * (ROW_H + ROW_GAP)
    const x = PAD
    const w = WIDTH - PAD * 2

    roundRect(ctx, x, y, w, ROW_H, 16)
    ctx.fillStyle = isClear(card.background) ? 'rgba(255,255,255,0.04)' : card.background
    ctx.fill()
    ctx.strokeStyle = card.border
    ctx.lineWidth = 1
    ctx.stroke()

    // 자켓
    const jx = x + 14
    const jy = y + (ROW_H - JACKET) / 2
    ctx.save()
    roundRect(ctx, jx, jy, JACKET, JACKET, 10)
    ctx.clip()
    const jacket = jackets[i]
    if (jacket) ctx.drawImage(jacket, jx, jy, JACKET, JACKET)
    else {
      ctx.fillStyle = 'rgba(127,127,127,0.15)'
      ctx.fillRect(jx, jy, JACKET, JACKET)
    }
    ctx.restore()

    // 오른쪽: 정확도 + MC/PP/BEST
    const right = x + w - 18
    ctx.font = `${look.strong} 32px ${look.family}`
    ctx.fillStyle = look.get('rate').color
    ctx.textAlign = 'right'
    const rateBase = y + ROW_H / 2 + 19
    ctx.fillText(c.accuracyLabel, right, rateBase)
    // 딱지 위치는 항상 100.00% 폭 기준 (정확도마다 흔들리지 않게)
    const rateW = Math.max(ctx.measureText(c.accuracyLabel).width, ctx.measureText('100.00%').width)
    ctx.font = `${look.strong} 11px ${look.family}`
    ctx.fillStyle = look.get('acc').color
    ctx.fillText('ACC.', right, rateBase - 32)
    // 이전 기록보다 오른 폭은 ACC. 왼쪽: 세모만 빨강, 숫자는 제목 색으로 작게
    if (c.gainLabel) {
      const accW = ctx.measureText('ACC.').width
      const hasTri = c.gainLabel.startsWith('▲')
      const num = hasTri ? c.gainLabel.slice(1) : c.gainLabel
      ctx.font = `${look.strong} 10px ${look.family}`
      const numW = ctx.measureText(num).width
      let gx = right - accW - 8
      ctx.fillStyle = look.get('title').color
      ctx.fillText(num, gx, rateBase - 32)
      gx -= numW + 2
      if (hasTri) {
        ctx.font = `${look.strong} 8px ${look.family}`
        ctx.fillStyle = look.get('gainTri').color
        ctx.fillText('▲', gx, rateBase - 32)
      }
    }
    ctx.textAlign = 'left'

    // HJ · MJ는 층 자리에만, BEST는 성과 카드가 모두 기록 갱신이라 붙이지 않는다 (앱 카드와 같게)
    const marks: Array<[string, string]> = []
    if (c.comboKind === 'PerfectPlay') marks.push(['PP', 'pp'])
    if (c.comboKind === 'MaxCombo') marks.push(['MC', 'mc'])
    let mx = right - rateW - 12
    ctx.font = `${look.strong} 12px ${look.family}`
    for (const [label, key] of [...marks].reverse()) {
      const m = look.get(key)
      const bw = TAG_SHORT
      mx -= bw
      // 정확도 숫자 가운데 높이에 맞춘다
      const top = rateBase - 11 - 11
      roundRect(ctx, mx, top, bw, 22, 8)
      ctx.fillStyle = m.background
      ctx.fill()
      ctx.fillStyle = m.color
      ctx.textAlign = 'center'
      ctx.fillText(label, mx + bw / 2, top + 15.5)
      ctx.textAlign = 'left'
      mx -= 6
    }

    // 가운데: 제목 / 작곡가·DLC / 버튼·난이도·층
    const tx = jx + JACKET + 16
    const textMax = mx - tx - 12
    ctx.fillStyle = look.get('title').color
    ctx.font = `${look.strong} 19px ${look.family}`
    ctx.fillText(fitText(ctx, displayTitle(c), textMax), tx, y + 30)
    const sub = [c.composer, c.dlcCode].filter(Boolean).join(' · ')
    if (sub) {
      ctx.fillStyle = look.get('sub').color
      ctx.font = `${look.text} 13px ${look.family}`
      ctx.fillText(fitText(ctx, sub, textMax), tx, y + 50)
    }

    let bx = tx
    const by = y + 59
    const badge = (label: string, key: string, minW = 0) => {
      const m = look.get(key)
      ctx.font = `${look.strong} 12px ${look.family}`
      const bw = Math.max(minW, ctx.measureText(label).width + 12)
      roundRect(ctx, bx + 0.75, by + 0.75, bw - 1.5, 20.5, 7)
      if (!isClear(m.background)) {
        ctx.fillStyle = m.background
        ctx.fill()
      }
      ctx.strokeStyle = m.border
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.fillStyle = m.color
      ctx.textAlign = 'center'
      ctx.fillText(label, bx + bw / 2, by + 15.5)
      ctx.textAlign = 'left'
      bx += bw + 6
    }
    /** 뱃지 줄 끝: `DAY +38` · `NEW!` */
    const renewal = () => {
      if (!c.renewal) return
      const m = look.get(c.renewal.isNew ? 'new' : 'day')
      const bw = c.renewal.isNew ? TAG_LONG : TAG_WIDE
      ctx.font = `${look.strong} 12px ${look.family}`
      roundRect(ctx, bx + 0.5, by + 0.5, bw - 1, 21, 7.5)
      ctx.strokeStyle = m.border
      ctx.lineWidth = 1
      ctx.stroke()
      ctx.fillStyle = m.color
      ctx.textAlign = 'center'
      ctx.fillText(c.renewal.label, bx + bw / 2, by + 15.5)
      ctx.textAlign = 'left'
    }
    if (c.button && c.difficulty) {
      badge(c.button, c.button, TAG_SHORT)
      const level = typeof c.level === 'number' ? Math.trunc(c.level) : ''
      badge(`${c.difficulty}${level}`, difficultyTone(c.difficulty as Difficulty, c.level), TAG_LONG)
    }
    // 하판 · 맥저는 층 대신 HJ · MJ 뱃지 (앱 카드와 같은 자리)
    if (c.judge) {
      const key = c.judge === 'HD' ? 'hj' : 'mj'
      const label = c.judge === 'HD' ? 'HJ' : 'MJ'
      const m = look.get(key)
      ctx.font = `${look.strong} 12px ${look.family}`
      const jw = TAG_SHORT
      roundRect(ctx, bx, by, jw, 22, 8)
      ctx.fillStyle = m.background
      ctx.fill()
      ctx.fillStyle = m.color
      ctx.textAlign = 'center'
      ctx.fillText(label, bx + jw / 2, by + 15.5)
      ctx.textAlign = 'left'
      bx += jw + 6
      renewal()
      return
    }
    // 층: 앱과 같은 테두리 뱃지 안에 계단 아이콘 + 층 이름 (라이트 모드는 앱처럼 반전된 바탕)
    const fm = look.get('floor')
    const floorLabel = c.floorName || '-'
    ctx.font = `${look.strong} 12px ${look.family}`
    const floorW = ctx.measureText(floorLabel).width + 15 // 계단 + 사이
    const fw = Math.max(TAG_LONG, floorW + 13)
    roundRect(ctx, bx + 0.75, by + 0.75, fw - 1.5, 20.5, 7)
    if (!isClear(fm.background)) {
      ctx.fillStyle = fm.background
      ctx.fill()
    }
    ctx.strokeStyle = fm.border
    ctx.lineWidth = 1.5
    ctx.stroke()
    const sx = bx + (fw - floorW) / 2
    const sy = by + 16.5
    ctx.fillStyle = fm.color
    ctx.fillRect(sx, sy - 3, 3, 3)
    ctx.fillRect(sx + 3, sy - 6, 3, 6)
    ctx.fillRect(sx + 6, sy - 9, 3, 9)
    ctx.fillText(floorLabel, sx + 15, by + 15)
    bx += fw + 6
    renewal()
  })

  // 바닥 출처
  ctx.fillStyle = look.get('sub').color
  ctx.font = `${look.text} 12px ${look.family}`
  ctx.textAlign = 'right'
  ctx.fillText('DrillMAX for DJMAX RESPECT V', WIDTH - PAD - 2, height - 24)
  ctx.textAlign = 'left'

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('이미지를 만들지 못했습니다'))),
      'image/png',
    ),
  )
}

/** 승급 카드 한 장: 금색 테두리 · "DJ CLASS UPDATE !" · 버튼마다 `이전 → 새 등급` */
function drawPromotion(
  ctx: CanvasRenderingContext2D,
  look: ReturnType<typeof probeLooks>,
  event: DjClassPromotionEvent,
  y: number,
) {
  const x = PAD
  const w = WIDTH - PAD * 2
  const h = promoHeight(event)
  const gold = look.get('promoTitle').color || '#f5c518'
  const card = look.get('card')

  // 바탕은 단색 (그라데이션 · 반짝이는 이미지에 넣지 않는다)
  roundRect(ctx, x, y, w, h, 18)
  ctx.fillStyle = isClear(card.background) ? 'rgba(255,255,255,0.04)' : card.background
  ctx.fill()

  roundRect(ctx, x, y, w, h, 18)
  ctx.strokeStyle = withAlpha(gold, 0.75)
  ctx.lineWidth = 1.5
  ctx.stroke()

  const tx = x + 20
  ctx.fillStyle = gold
  ctx.font = `${look.strong} 22px ${look.family}`
  ctx.fillText('DJ CLASS UPDATE !', tx, y + PROMO_PAD + 22)

  event.items.forEach((item, i) => {
    const mid = y + PROMO_PAD + PROMO_TITLE_H + i * PROMO_LINE_H + PROMO_LINE_H / 2
    let lx = tx
    // 버튼 뱃지
    const b = look.get(item.button)
    ctx.font = `${look.strong} 12px ${look.family}`
    const bw = ctx.measureText(item.button).width + 16
    roundRect(ctx, lx + 0.75, mid - 10.25, bw - 1.5, 20.5, 7)
    if (!isClear(b.background)) {
      ctx.fillStyle = b.background
      ctx.fill()
    }
    ctx.strokeStyle = b.border
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.fillStyle = b.color
    ctx.textAlign = 'center'
    ctx.fillText(item.button, lx + bw / 2, mid + 4.5)
    ctx.textAlign = 'left'
    lx += bw + 10
    // 이전 등급 → 새 등급
    ctx.font = `${look.strong} 16px ${look.family}`
    ctx.fillStyle = look.get('promoFrom').color
    ctx.fillText(item.from, lx, mid + 6)
    lx += ctx.measureText(item.from).width + 10
    ctx.fillStyle = gold
    ctx.fillText('→', lx, mid + 6)
    lx += ctx.measureText('→').width + 10
    ctx.font = `${look.strong} 15px ${look.family}`
    const cw = ctx.measureText(item.to).width + 18
    const tone = DJ_CLASS_TONE_COLORS[classTone(item.to)] ?? '#c0c0c0'
    if (Array.isArray(tone)) {
      const g = ctx.createLinearGradient(lx, 0, lx + cw, 0)
      g.addColorStop(0, tone[0])
      g.addColorStop(1, tone[1])
      ctx.fillStyle = g
    } else ctx.fillStyle = tone
    roundRect(ctx, lx, mid - 12, cw, 24, 7)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.fillText(item.to, lx + 9, mid + 5.5)
  })
}

/** `rgb(…)` · `#rrggbb` 색에 투명도를 붙인다. 못 읽으면 금색 */
function withAlpha(color: string, alpha: number) {
  const rgb = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(color)
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, ${alpha})`
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (hex) {
    const n = parseInt(hex[1], 16)
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
  }
  return `rgba(245, 197, 24, ${alpha})`
}

/**
 * 성과 이미지를 저장한다. 앱에서는 데이터 파일 옆 `성과` 폴더(없으면 만든다), 웹 미리보기에서는 내려받기.
 * 반환: 저장한 경로 (웹이면 파일 이름)
 */
export async function saveAchievementImage(
  blob: Blob,
  backupDir?: string,
  now = new Date(),
): Promise<string> {
  const name = `DrillMAX_성과_${stamp(now).file}.png`
  if (!isTauri()) {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return name
  }
  const target = await resolvePersistPath(backupDir)
  if (!target) throw new Error('저장 위치를 찾지 못했습니다')
  const dataDir = target.path.replace(/[/\\][^/\\]+$/, '')
  const dir = joinPath(dataDir && dataDir !== target.path ? dataDir : '.', ACHIEVEMENT_DIR)
  try {
    await mkdir(dir, { recursive: true })
  } catch {
    /* 이미 있음 */
  }
  const path = joinPath(dir, name)
  await writeFile(path, new Uint8Array(await blob.arrayBuffer()))
  try {
    await revealItemInDir(path)
  } catch {
    /* 탐색기를 못 열어도 저장은 됐다 */
  }
  return path
}
