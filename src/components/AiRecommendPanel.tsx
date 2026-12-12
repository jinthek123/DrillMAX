import { useEffect, useMemo, useState } from 'react'
import type { ArchiveDjPowerMap } from '../lib/archiveApi'
import { recommendForChart } from '../lib/elixirRecommend'
import { buildPlayerFit } from '../lib/playerFit'
import { activeSongIndex, type SongIndex } from '../lib/songCatalog'
import { chartSongId, createChart, findChart } from '../lib/chartIdentity'
import { focusHangCatalog } from '../lib/hangCatalog'
import { ensureHangCatalog, releaseHangCatalogs } from '../lib/hang2botSync'
import { formatGap, formShift, recentForm } from '../lib/recentForm'
import { TrendBadge } from './TrendBadge'
import type { Chart, Play } from '../types'
import { Hang2botLogo } from './Hang2botLogo'
import { HangSyncFooter, useHangCatalogVersion } from './recommend/HangSyncFooter'
import { RecommendColumns } from './recommend/RecommendColumns'
import { SeedCarousel } from './recommend/SeedCarousel'
import { SeedSearch } from './recommend/SeedSearch'
import { UnregisteredNote } from './recommend/UnregisteredNote'

export function AiRecommendPanel({
  charts: savedCharts,
  songIndex,
  selectedId,
  onSelect,
  guest,
  onGuestChange,
  djPowers,
  plays = [],
}: {
  charts: Chart[]
  /** 모든 플레이 (가운데 곡의 최근 폼 LAST 5 · STD를 본다) */
  plays?: Play[]
  selectedId: string | null
  /** 등록된 차트를 고른다 (검색으로 올린 미등록 곡은 내려간다) */
  onSelect: (id: string) => void
  songIndex: SongIndex
  /** 검색으로 고른, DrillMAX에 등록하지 않은 채보. 저장하지 않고 이 탭의 기준 곡으로만 쓴다 */
  guest: Chart | null
  onGuestChange: (chart: Chart) => void
  /** V-ARCHIVE 내 기록. 있으면 추천곡 · 쉬는곡을 내 DJ CLASS TOP100 · 정확도로 보정한다 */
  djPowers?: ArchiveDjPowerMap | null
}) {
  const selectedIndex = savedCharts.findIndex((chart) => chart.id === selectedId)
  // 미등록 곡은 고른 차트 바로 다음 자리에 잠깐 끼워, 양옆으로 넘기면 등록된 곡으로 돌아가게 한다
  const charts = useMemo(
    () =>
      guest
        ? [...savedCharts.slice(0, selectedIndex + 1), guest, ...savedCharts.slice(selectedIndex + 1)]
        : savedCharts,
    [savedCharts, guest, selectedIndex],
  )
  const index = guest ? selectedIndex + 1 : Math.max(selectedIndex, 0)
  const chart = charts[index]
  const catalogVersion = useHangCatalogVersion()
  const [rollState, setRollState] = useState({ id: '', picks: 0, rests: 0 })
  const [loadedButton, setLoadedButton] = useState('')
  const chartId = chart?.id ?? ''
  const rolls =
    rollState.id === chartId ? rollState : { id: chartId, picks: 0, rests: 0 }
  const catalogReady = chart != null && loadedButton === chart.button

  useEffect(() => releaseHangCatalogs, [])

  useEffect(() => {
    if (!chart) return
    let cancel = false
    const button = chart.button
    void ensureHangCatalog(button).finally(() => {
      if (cancel) return
      focusHangCatalog(button)
      setLoadedButton(button)
    })
    return () => {
      cancel = true
    }
  }, [chart, catalogVersion])

  const chartButton = chart?.button
  const fit = useMemo(() => {
    if (!chartButton) return null
    // 안 친 곡의 신곡 여부는 songs.json에서 (DJ CLASS TOP100은 구곡 70 + 신곡 30)
    const newTab = new Map<number, boolean>()
    for (const { song } of activeSongIndex().entries) {
      if (typeof song.title === 'number') newTab.set(song.title, song.newTab === true)
    }
    return buildPlayerFit(djPowers, chartButton, (id) => newTab.get(id))
  }, [djPowers, chartButton])

  // 가운데 곡의 최근 폼 (DASHBOARD와 같은 기준)
  const form = useMemo(() => {
    if (!chart) return null
    const mine = plays
      .filter((p) => p.chartId === chart.id)
      .sort((a, b) => a.playedAt.localeCompare(b.playedAt))
    return recentForm(mine)
  }, [chart, plays])
  // 추천은 판정(한 칸)이 바뀔 때만 다시 고른다 (플레이가 늘 때마다 행이봇 목록 전체를 다시 정렬하지 않게)
  const shift = formShift(form)

  const recommendation = useMemo(
    () =>
      chart && catalogReady
        ? recommendForChart(
            {
              title: chart.title,
              titleId: chartSongId(chart),
              button: chart.button,
              pattern: chart.difficulty,
            },
            { picks: rolls.picks, rests: rolls.rests },
            fit,
            shift,
          )
        : null,
    [chart, catalogReady, rolls.picks, rolls.rests, catalogVersion, fit, shift],
  )

  useEffect(() => {
    if (guest || selectedIndex >= 0 || !savedCharts[0]) return
    onSelect(savedCharts[0].id)
  }, [savedCharts, onSelect, selectedIndex, guest])

  // 보던 미등록 곡이 그사이 등록되면(차트 추가 · 캡쳐) 등록된 차트로 바꾼다
  useEffect(() => {
    if (!guest) return
    const saved = findChart(savedCharts, guest.title, guest.button, guest.difficulty, 'NM', guest.titleId)
    if (saved) onSelect(saved.id)
  }, [guest, savedCharts, onSelect])

  const { button, picks, rests } = recommendation ?? {
    button: chart?.button ?? '',
    picks: [],
    rests: [],
  }

  return (
    <main className="main recommend-main">
      <SeedSearch
        songIndex={songIndex}
        currentButton={chart?.button}
        onPick={(song, button, difficulty) => {
          const saved = findChart(savedCharts, song.name, button, difficulty, 'NM', song.title)
          if (saved) {
            onSelect(saved.id)
            return
          }
          const id = `guest:${song.title ?? song.name}|${button}|${difficulty}`
          onGuestChange(createChart(song.name, button, difficulty, id, 'NM', song.title))
        }}
      />
      {chart ? (
        <SeedCarousel
          charts={charts}
          index={index}
          recommendation={recommendation}
          onSelect={onSelect}
        />
      ) : (
        <header className="main-head">
          <p className="main-meta">위에서 곡을 검색하거나 왼쪽 목록에서 고릅니다.</p>
        </header>
      )}

      {chart?.judge ? (
        // 하판 · 맥저는 서열표(상수)를 따르지 않아 행이봇 추천을 낼 수 없다
        <div className="recommend-unassigned">
          <p>HARD JUDGEMENT, MAX JUDGEMENT는 행이봇 x DrillMAX 기능을 지원하지 않습니다.</p>
        </div>
      ) : chart && catalogReady && recommendation && !recommendation.floorName ? (
        <div className="recommend-unassigned">
          <p>
            아직 <Hang2botLogo /> 상수가 배정되지 않았습니다.
          </p>
        </div>
      ) : !chart || catalogReady ? (
        <>
        {guest ? <UnregisteredNote /> : null}
        {form && shift !== 0 ? (
          <p className="recommend-form-note">
            {/* 색은 화살표 뱃지에만 (상승 빨강 · 하락 파랑), 글자는 기본 카드처럼 */}
            <TrendBadge dir={shift > 0 ? 'up' : 'down'} />
            최근 폼 반영 · LAST {form.count} {form.gap != null ? `${formatGap(form.gap)} · ` : ''}STD ±
            {form.spread.toFixed(2)} →{' '}
            {shift > 0
              ? '추천곡은 한 칸 위 층부터, 쉬는곡은 4칸 아래에서 골랐습니다.'
              : '추천곡은 한 칸 아래 층부터, 쉬는곡은 6칸 아래에서 골랐습니다.'}
          </p>
        ) : null}
        <RecommendColumns
          button={button}
          seedTags={recommendation?.tags ?? []}
          picks={picks}
          rests={rests}
          onRerollPicks={() =>
            setRollState({
              id: chartId,
              picks: rolls.picks + 1,
              rests: rolls.rests,
            })
          }
          onRerollRests={() =>
            setRollState({
              id: chartId,
              picks: rolls.picks,
              rests: rolls.rests + 1,
            })
          }
        />
        </>
      ) : null}
      <HangSyncFooter />
    </main>
  )
}
