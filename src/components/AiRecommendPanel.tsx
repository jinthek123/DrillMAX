import { useEffect, useMemo, useState } from 'react'
import type { ArchiveDjPowerMap } from '../lib/archiveApi'
import { recommendForChart } from '../lib/elixirRecommend'
import { buildPlayerFit } from '../lib/playerFit'
import { activeSongIndex } from '../lib/songCatalog'
import { chartSongId } from '../lib/chartIdentity'
import { focusHangCatalog } from '../lib/hangCatalog'
import { ensureHangCatalog, releaseHangCatalogs } from '../lib/hang2botSync'
import { formatGap, formShift, recentForm } from '../lib/recentForm'
import { TrendBadge } from './TrendBadge'
import type { Chart, Play } from '../types'
import { Hang2botLogo } from './Hang2botLogo'
import { HangSyncFooter, useHangCatalogVersion } from './recommend/HangSyncFooter'
import { RecommendColumns } from './recommend/RecommendColumns'
import { SeedCarousel } from './recommend/SeedCarousel'

export function AiRecommendPanel({
  charts,
  selectedId,
  onSelect,
  djPowers,
  plays = [],
}: {
  charts: Chart[]
  /** 모든 플레이 (가운데 곡의 최근 폼 LAST 5 · STD를 본다) */
  plays?: Play[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** V-ARCHIVE 내 기록. 있으면 추천곡 · 쉬는곡을 내 DJ CLASS TOP100 · 정확도로 보정한다 */
  djPowers?: ArchiveDjPowerMap | null
}) {
  const selectedIndex = charts.findIndex((chart) => chart.id === selectedId)
  const index = selectedIndex >= 0 ? selectedIndex : 0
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
    if (selectedIndex >= 0 || !charts[0]) return
    onSelect(charts[0].id)
  }, [charts, onSelect, selectedIndex])

  const { button, picks, rests } = recommendation ?? {
    button: chart?.button ?? '',
    picks: [],
    rests: [],
  }

  return (
    <main className="main recommend-main">
      {chart ? (
        <SeedCarousel
          charts={charts}
          index={index}
          recommendation={recommendation}
          onSelect={onSelect}
        />
      ) : (
        <header className="main-head">
          <p className="main-meta">왼쪽 목록의 곡을 여기서 고릅니다.</p>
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
