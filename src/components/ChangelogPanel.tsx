import type { ReactNode } from 'react'
import changelogText from '../../CHANGELOG.md?raw'
import { openExternalLink } from '../lib/externalLink'
import {
  BackupDemo,
  CaptureCardDemo,
  CaptureToolbarDemo,
  ChartItemDemo,
  GearSwitchDemo,
  JacketDemo,
  KpiDemo,
  PromotionDemo,
  RecordDemo,
  SetupDemo,
  SidebarIconsDemo,
  TabDemo,
} from './InfoDemos'

/** 보여 줄 최근 버전 수 */
const RECENT_COUNT = 3

/**
 * CHANGELOG.md의 `<!-- demo:이름 -->` 줄 → 앱 화면 예시 (INFO와 같은 컴포넌트).
 * HTML 주석이라 GitHub 릴리스 노트에는 보이지 않고, 앱 CHANGELOG 탭에서만 그림으로 나온다.
 */
const DEMOS: Record<string, () => ReactNode> = {
  'tab-capture': () => <TabDemo active="capture" />,
  'tab-chart': () => <TabDemo active="chart" />,
  'tab-ai': () => <TabDemo active="ai" />,
  'capture-toolbar': () => <CaptureToolbarDemo />,
  'gear-switch': () => <GearSwitchDemo />,
  'capture-card': () => <CaptureCardDemo />,
  'judged-card': () => <CaptureCardDemo judged />,
  promotion: () => <PromotionDemo />,
  kpi: () => <KpiDemo />,
  backup: () => <BackupDemo />,
  setup: () => <SetupDemo />,
  'sidebar-icons': () => <SidebarIconsDemo />,
  'chart-item': () => <ChartItemDemo />,
  record: () => <RecordDemo />,
}

/** `jacket-<곡 번호>`는 그 곡 자켓, 나머지는 DEMOS에서 찾는다 */
function renderDemo(name: string): ReactNode {
  const jacket = /^jacket-(\d+)$/.exec(name)
  return jacket ? <JacketDemo titleId={Number(jacket[1])} /> : DEMOS[name]?.()
}

interface Item {
  text: string
  demos: string[]
}

interface Release {
  version: string
  date: string
  intro: string[]
  sections: Array<{ title: string; items: Item[] }>
}

/** CHANGELOG.md의 `## 버전 — 날짜` 묶음을 위에서부터 읽는다. */
function parseReleases(text: string): Release[] {
  const releases: Release[] = []
  let current: Release | null = null
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd()
    const head = /^## (\S+)\s*[—-]\s*(.+)$/.exec(line)
    if (head) {
      current = { version: head[1], date: head[2].trim(), intro: [], sections: [] }
      releases.push(current)
      continue
    }
    if (!current) continue
    const section = /^### (.+)$/.exec(line)
    if (section) {
      current.sections.push({ title: section[1].trim(), items: [] })
      continue
    }
    // 그림: 바로 앞 항목에 붙인다
    const demo = /^\s*<!--\s*demo:([\w-]+)\s*-->\s*$/.exec(line)
    if (demo) {
      const items = current.sections[current.sections.length - 1]?.items
      items?.[items.length - 1]?.demos.push(demo[1])
      continue
    }
    if (/^\s*<!--/.test(line)) continue
    const item = /^\s*- (.+)$/.exec(line)
    if (item && current.sections.length > 0) {
      current.sections[current.sections.length - 1].items.push({ text: item[1], demos: [] })
      continue
    }
    if (line.trim() && current.sections.length === 0) current.intro.push(line.trim())
  }
  return releases
}

/** `**굵게**` · `` `코드` `` · `[링크](주소)`만 바꿔 그린다. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  const pattern = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index))
    if (match[1] != null) out.push(<strong key={key++}>{match[1]}</strong>)
    else if (match[2] != null) out.push(<code key={key++}>{match[2]}</code>)
    else
      out.push(
        <a key={key++} href={match[4]} target="_blank" rel="noreferrer" onClick={openExternalLink}>
          {match[3]}
        </a>,
      )
    last = match.index + match[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const RECENT = parseReleases(changelogText).slice(0, RECENT_COUNT)

/** CHANGELOG 탭: 최근 3번의 패치 내역 (CHANGELOG.md에서 읽는다, 바뀐 화면은 그림으로) */
export function ChangelogPanel() {
  return (
    <main className="main info-main changelog-main">
      <header className="main-head">
        <div>
          <p className="eyebrow">CHANGELOG</p>
          <h1>패치 내역</h1>
          <p className="main-meta">최근 {RECENT.length}번의 업데이트입니다.</p>
        </div>
      </header>
      <div className="info-groups changelog-list">
        {RECENT.map((release, index) => (
          <details key={release.version} className="info-group changelog-release" open={index === 0}>
            <summary>
              <h2>
                {release.version}
                <span className="changelog-date">{release.date}</span>
              </h2>
              <span className="info-chevron" aria-hidden="true" />
            </summary>
            <div className="changelog-body">
              {release.intro.map((line, i) => (
                <p key={i} className="changelog-intro">
                  {inline(line)}
                </p>
              ))}
              {release.sections.map((section) => (
                <section key={section.title} className="changelog-section">
                  <h3>{section.title}</h3>
                  <ul>
                    {section.items.map((item, i) => (
                      <li key={i}>
                        {inline(item.text)}
                        {item.demos.map((name) => {
                          const demo = renderDemo(name)
                          return demo ? (
                            <div key={name} className="info-figure is-demo changelog-figure">
                              {demo}
                            </div>
                          ) : null
                        })}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </details>
        ))}
      </div>
    </main>
  )
}
