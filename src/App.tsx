import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { lookupArchiveStanding, lookupBest } from './lib/archiveApi'
import {
  captureAccuracy,
  captureButtonMode,
  captureHasMaxCombo,
  type CaptureQueueItem,
  type CaptureResult,
} from './lib/capture'
import { compareChartOrder } from './lib/chartIdentity'
import { AddChartModal } from './components/AddChartModal'
import { ApiSetupModal } from './components/ApiSetupModal'
import { DataRequiredModal } from './components/DataRequiredModal'
import { apiDataReady } from './lib/apiData'
import { clearLegacyStorage } from './lib/legacyStorage'
import { BackupModal } from './components/BackupModal'
import { ImportLogModal } from './components/ImportLogModal'
import { AppTabs, type AppTabId } from './components/AppTabs'
import { JudgementPanel } from './components/JudgementPanel'
import { Sidebar } from './components/Sidebar'
import { InfoPanel } from './components/InfoPanel'
import { AiRecommendPanel } from './components/AiRecommendPanel'
import { CaptureRegisterPanel } from './components/CaptureRegisterPanel'
import { OverviewPanel } from './components/OverviewPanel'
import { PlayPanel } from './components/PlayPanel'
import { scheduleAutoPersist } from './lib/autoPersist'
import { useAppData } from './hooks/useAppData'
import { useAppSettings } from './hooks/useAppSettings'
import { useArchiveBests } from './hooks/useArchiveBests'
import { useCaptureQueue } from './hooks/useCaptureQueue'
import { useJudgedCaptures } from './hooks/useJudgedCaptures'
import { useConfirmDialog } from './hooks/useConfirmDialog'
import { useRecordFile } from './hooks/useRecordFile'
import { useSongCatalog } from './hooks/useSongCatalog'
import { chartFloorName, chartLevel, findSongExact } from './lib/songCatalog'
import './App.css'

const LAST_TAB_KEY = 'drillmax-last-tab'
const TAB_IDS: AppTabId[] = ['overview', 'chart', 'capture', 'ai', 'info', 'judgement']

function loadLastTab(): AppTabId {
  try {
    const saved = localStorage.getItem(LAST_TAB_KEY) as AppTabId | null
    return saved && TAB_IDS.includes(saved) ? saved : 'overview'
  } catch {
    return 'overview'
  }
}

export default function App() {
  const {
    data,
    selectedId,
    setSelectedId,
    selectedChart,
    selectedPlays,
    highest,
    latestPlay,
    addChart,
    deleteChart,
    reorderCharts,
    addPlay,
    addJudgedPlays,
    acceptCaptureAchievement,
    recordCaptureMiss,
    deletePlay,
    importLogPlays,
    setArchiveBest,
    applyArchiveBests,
    importFromJsonText,
    replaceAll,
  } = useAppData()
  const {
    songs,
    index: songIndex,
    status: catalogStatus,
    refresh: refreshSongs,
  } = useSongCatalog()
  const {
    settings,
    setTheme,
    setGear,
    setHardJudgement,
    saveCaptureOptions,
    apiSetupOpen,
    setApiSetupOpen,
    backupOpen,
    backupMsg,
    openBackup,
    closeBackup,
    pickBackupFolder,
    completeApiSetup,
  } = useAppSettings()

  const [addOpen, setAddOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  // 마지막으로 보던 탭을 다음 실행에도 연다
  const [activeTab, setActiveTab] = useState<AppTabId>(() => loadLastTab())
  useEffect(() => {
    try {
      localStorage.setItem(LAST_TAB_KEY, activeTab)
    } catch {
      /* 저장 못 해도 동작에는 상관없음 */
    }
  }, [activeTab])
  const { notice, dialog: appDialog } = useConfirmDialog()
  const hydrated = useRecordFile(settings.backupDir, replaceAll)
  // 처음 설정 뒤 api-data의 서열표·행이봇 파일이 없어졌으면 다시 받게 한다 (앱에 든 예전 데이터로 돌아가지 않게)
  const [missingData, setMissingData] = useState<{ songs: boolean; hang2bot: boolean } | null>(
    null,
  )
  useEffect(() => {
    if (!settings.setupDone) return
    let alive = true
    void apiDataReady().then((ready) => {
      if (alive && (!ready.songs || !ready.hang2bot)) setMissingData(ready)
    })
    // 받은 데이터가 있으면 예전 브라우저 저장소 사본은 지운다
    void clearLegacyStorage()
    return () => {
      alive = false
    }
  }, [settings.setupDone, settings.backupDir])
  // V-Archive 기록은 곡 번호로 맞춘다 (동명곡 구분). 곡 목록이 늦게 와도 동기화를 다시 돌리지 않게 ref로 본다.
  const songIndexRef = useRef(songIndex)
  songIndexRef.current = songIndex
  const songIdOf = useCallback(
    (title: string) => findSongExact(songIndexRef.current, title)?.title,
    [],
  )
  const applyArchiveBestsById = useCallback(
    (bests: Map<string, number>) =>
      applyArchiveBests(bests, (chart) => chart.titleId ?? songIdOf(chart.title)),
    [applyArchiveBests, songIdOf],
  )
  const {
    archiveBestsRef,
    archiveMaxCombosRef,
    syncArchiveBests,
    refreshArchiveBest,
    rememberArchiveSent,
    refreshButtonBests,
  } = useArchiveBests({
      setupDone: settings.setupDone,
      apiToken: settings.apiToken,
      nickname: settings.nickname,
      setArchiveBest,
      applyArchiveBests: applyArchiveBestsById,
      songIdOf,
    })

  useEffect(() => {
    if (!hydrated) return
    scheduleAutoPersist(data, {
      backupDir: settings.backupDir || undefined,
      nickname: settings.nickname || undefined,
      catalog: songs,
    })
  }, [data, settings.backupDir, settings.nickname, songs, hydrated])

  const openChartTab = useCallback(
    (id: string) => {
      setSelectedId(id)
      setActiveTab('chart')
    },
    [setSelectedId],
  )

  /** Insert 결과의 V-Archive 현재 기록. 동명곡은 곡 목록에서 정식 이름·번호로 찾는다. */
  // 성과 목록에 이미 있는 카드 (아직 V-Archive로 안 보낸 것 포함). 판정 때 V-Archive 기록과 함께 본다.
  const captureQueueRef = useRef<CaptureQueueItem[]>([])
  const archiveStanding = (result: CaptureResult) => {
    const bests = archiveBestsRef.current
    const maxCombos = archiveMaxCombosRef.current
    if (!bests || !maxCombos) return null
    const title = result.title?.trim()
    const button = captureButtonMode(result.button)
    const difficulty = result.difficulty
    if (!title || !button || !difficulty) return null
    const song = findSongExact(songIndex, title)
    const standing = lookupArchiveStanding(
      bests,
      maxCombos,
      button,
      difficulty,
      song?.name ?? title,
      song?.title,
    )
    // 같은 패턴의 앞선 성과 카드가 더 높으면(아직 송신 전이어도) 그 점수를 넘어야 달성이다.
    // 예: 99.66% 카드가 있는데 98.37%를 또 Insert하면 미갱신.
    const sameSong = (item: CaptureQueueItem) => {
      if (captureButtonMode(item.button) !== button || item.difficulty !== difficulty) return false
      const itemTitle = item.title?.trim()
      if (!itemTitle) return false
      const itemSong = findSongExact(songIndex, itemTitle)
      return song && itemSong ? itemSong.title === song.title : itemTitle === title
    }
    let best = standing.best
    let maxCombo = standing.maxCombo
    for (const item of captureQueueRef.current) {
      if (!sameSong(item)) continue
      const rate = item.achievement?.effectiveRate ?? item.rate
      if (typeof rate === 'number' && Number.isFinite(rate)) {
        const accuracy = Math.round(rate) / 100
        if (best == null || accuracy > best) best = accuracy
        if (captureHasMaxCombo(accuracy, item.combo)) maxCombo = true
      }
    }
    return { best, maxCombo }
  }

  // 하드 · 맥스 판정 성과 ([HJ][MJ] 성과 탭)
  const judgedCaptures = useJudgedCaptures({
    charts: data.charts,
    plays: data.plays,
    addJudgedPlays,
    recording,
  })

  const {
    captureQueue,
    unimproved,
    rejectUnimproved,
    addUnimprovedToGraph,
    rejectCapture,
    acceptCapture,
    markSentCaptures,
    clearCaptures,
    clearUnimproved,
  } =
    useCaptureQueue({
      data,
      recording,
      recordCaptureMiss,
      acceptCaptureAchievement,
      onJudgedCapture: judgedCaptures.addJudgedCapture,
      onNotice: (message) => {
        const unrecognized = message === '인식할 수 없는 창입니다'
        void notice({
          title: unrecognized ? '인식할 수 없는 창' : 'DrillMAX',
          message: unrecognized
            ? 'Freestyle 선택/결과 화면으로 보이지 않습니다.'
            : message,
        })
      },
      setActiveTab,
      archiveStanding,
      // 판정 전에 그 버튼의 V-Archive 기록을 다시 읽는다 (V-Archive에서 지운 기록도 바로 반영)
      beforeJudge: (result) => {
        const button = captureButtonMode(result.button)
        return button ? refreshButtonBests(button) : Promise.resolve()
      },
    })
  captureQueueRef.current = captureQueue

  /** V-Archive 송신 성공: 송신됨으로 표시하고, 보낸 기록을 V-Archive 기준에 바로 반영한다. */
  const onArchiveSent = (ids: string[]) => {
    const drop = new Set(ids)
    rememberArchiveSent(
      captureQueue.flatMap((item) => {
        const title = item.title?.trim()
        const button = captureButtonMode(item.button)
        const difficulty = item.difficulty
        const score =
          item.achievement != null
            ? Math.round(item.achievement.effectiveRate) / 100
            : captureAccuracy(item.rate)
        if (!drop.has(item.id) || !title || !button || !difficulty || score == null) return []
        const song = findSongExact(songIndex, title)
        return [
          {
            button,
            difficulty,
            name: song?.name ?? title,
            songId: song?.title,
            score,
            maxCombo: captureHasMaxCombo(score, item.combo),
          },
        ]
      }),
    )
    markSentCaptures(ids)
  }

  const knownTitles = useMemo(
    () => [...new Set(data.charts.map((c) => c.title))],
    [data.charts],
  )

  const playCounts = useMemo(() => {
    const map: Record<string, number> = {}
    for (const p of data.plays) {
      map[p.chartId] = (map[p.chartId] ?? 0) + 1
    }
    return map
  }, [data.plays])

  const sortedCharts = useMemo(
    () => [...data.charts].sort(compareChartOrder),
    [data.charts],
  )

  return (
    <div className="app-shell">
      {appDialog}
      <div className="bg-grid" aria-hidden />
      <Sidebar
        charts={sortedCharts}
        songIndex={songIndex}
        selectedId={selectedId}
        playCounts={playCounts}
        onSelect={setSelectedId}
        onAdd={() => setAddOpen(true)}
        onDelete={deleteChart}
        onReorder={reorderCharts}
        onOpenApiSettings={() => setApiSetupOpen(true)}
        theme={settings.theme}
        onThemeChange={setTheme}
      />
      <div className="workspace">
        <AppTabs active={activeTab} onChange={setActiveTab} />
        {activeTab === 'overview' && (
          <OverviewPanel
            data={data}
            songIndex={songIndex}
            onOpenChart={openChartTab}
            selectedId={selectedId}
            onOpenImport={() => setImportOpen(true)}
            onExport={openBackup}
            onReorder={reorderCharts}
            recording={recording}
            onRecordingChange={setRecording}
          />
        )}
        {activeTab === 'chart' && (
          <PlayPanel
            chart={selectedChart}
            level={selectedChart ? chartLevel(songIndex, selectedChart) : undefined}
            floorName={
              selectedChart ? chartFloorName(songIndex, selectedChart) : undefined
            }
            plays={selectedPlays}
            highest={highest}
            latestPlay={latestPlay}
            onAddPlay={(accuracy, playedAt, maxCombo) => {
              if (!selectedChart) return
              addPlay(selectedChart.id, accuracy, playedAt, {
                maxCombo,
                source: 'manual',
              })
            }}
            onDeletePlay={deletePlay}
            onOpenImport={() => setImportOpen(true)}
            onExport={openBackup}
            onImportJson={(file) => {
              const reader = new FileReader()
              reader.onload = () => {
                try {
                  importFromJsonText(String(reader.result ?? ''))
                } catch {
                  void notice({
                    title: '가져오기',
                    message: 'JSON을 읽지 못했습니다.',
                  })
                }
              }
              reader.readAsText(file)
            }}
            recording={recording}
            onRecordingChange={setRecording}
          />
        )}
        {activeTab === 'capture' && (
          <CaptureRegisterPanel
            shortcuts={settings.shortcuts}
            captureDisplay={settings.captureDisplay}
            results={captureQueue}
            unimproved={unimproved}
            onRejectUnimproved={rejectUnimproved}
            onAddUnimprovedToGraph={addUnimprovedToGraph}
            songIndex={songIndex}
            onRefreshSongs={refreshSongs}
            gear={settings.gear}
            onGearChange={setGear}
            backupDir={settings.backupDir || undefined}
            charts={data.charts}
            plays={data.plays}
            onSaveCaptureOptions={saveCaptureOptions}
            onAccept={acceptCapture}
            onReject={rejectCapture}
            onSent={onArchiveSent}
            onClearCaptures={clearCaptures}
            onClearUnimproved={clearUnimproved}
          />
        )}
        {activeTab === 'judgement' && (
          <JudgementPanel
            captures={judgedCaptures}
            songIndex={songIndex}
            gear={settings.gear}
            onGearChange={setGear}
            hardJudgement={settings.hardJudgement}
            onHardJudgementChange={setHardJudgement}
            backupDir={settings.backupDir || undefined}
          />
        )}
        {activeTab === 'ai' && (
          <AiRecommendPanel
            charts={sortedCharts}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        )}
        {activeTab === 'info' && <InfoPanel />}
      </div>

      <AddChartModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(title, button, difficulty) => {
          const id = addChart(title, button, difficulty)
          if (id) {
            const cached = lookupBest(
              archiveBestsRef.current,
              button,
              difficulty,
              title,
              songIdOf(title),
            )
            if (cached != null) setArchiveBest(id, cached)
            setActiveTab('chart')
          }
        }}
        songIndex={songIndex}
        catalogStatus={catalogStatus}
        knownTitles={knownTitles}
      />
      <ImportLogModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={(plays, dateYmd) => {
          const { added, needArchive } = importLogPlays(plays, dateYmd)
          for (const t of needArchive) {
            refreshArchiveBest(
              t.chartId,
              t.title,
              t.button,
              t.difficulty,
              settings.nickname,
            )
          }
          return { added }
        }}
      />

      {missingData && !apiSetupOpen && (
        <DataRequiredModal
          songsReady={missingData.songs}
          hangReady={missingData.hang2bot}
          onDownloadSongs={refreshSongs}
          onDone={() => setMissingData(null)}
        />
      )}
      <ApiSetupModal
        open={apiSetupOpen}
        required={!settings.setupDone}
        initialToken={settings.apiToken}
        initialNickname={settings.nickname}
        onClose={
          settings.setupDone ? () => setApiSetupOpen(false) : undefined
        }
        onSave={async (apiToken, nickname) => {
          const resolved = await syncArchiveBests(apiToken, nickname)
          completeApiSetup(apiToken, resolved || nickname)
        }}
        onDownloadSongs={refreshSongs}
      />

      <BackupModal
        open={backupOpen}
        backupDir={settings.backupDir}
        message={backupMsg}
        onClose={closeBackup}
        onPickFolder={() => {
          void pickBackupFolder()
        }}
      />
    </div>
  )
}
