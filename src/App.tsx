import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { archiveLookupKey, lookupArchiveStanding, lookupBest } from './lib/archiveApi'
import {
  captureAccuracy,
  captureButtonMode,
  captureHasMaxCombo,
  type CaptureQueueItem,
  type CaptureResult,
} from './lib/capture'
import { chartSongId, compareChartOrder, findChart } from './lib/chartIdentity'
import { lastRenewedAt, lastStarAt } from './lib/renewal'
import { AddChartModal } from './components/AddChartModal'
import { ApiSetupModal } from './components/ApiSetupModal'
import { DataRequiredModal } from './components/DataRequiredModal'
import { apiDataReady } from './lib/apiData'
import { clearLegacyStorage } from './lib/legacyStorage'
import { BackupModal } from './components/BackupModal'
import { ImportLogModal } from './components/ImportLogModal'
import { AppTabs, type AppTabId } from './components/AppTabs'
import { Sidebar } from './components/Sidebar'
import { SidebarFoldButton } from './components/SidebarFoldButton'
import { HotkeyOptionsModal } from './components/HotkeyOptionsModal'
import { subscribeRecordShortcut } from './lib/applyCaptureShortcut'
import { InfoPanel } from './components/InfoPanel'
import { AiRecommendPanel } from './components/AiRecommendPanel'
import { CaptureRegisterPanel } from './components/CaptureRegisterPanel'
import { RecordSummary } from './components/RecordSummary'
import { PlayPanel } from './components/PlayPanel'
import { scheduleAutoPersist } from './lib/autoPersist'
import { ChangelogPanel } from './components/ChangelogPanel'
import { useAppData } from './hooks/useAppData'
import { useAppSettings } from './hooks/useAppSettings'
import { useArchiveBests } from './hooks/useArchiveBests'
import { useCaptureQueue } from './hooks/useCaptureQueue'
import { useJudgedCaptures } from './hooks/useJudgedCaptures'
import { useConfirmDialog } from './hooks/useConfirmDialog'
import { useRecordFile } from './hooks/useRecordFile'
import { useSongCatalog } from './hooks/useSongCatalog'
import { chartFloorName, chartLevel, findSongExact } from './lib/songCatalog'
import './styles'
import type { ButtonMode, Chart, ChartGroup, Difficulty } from './types'

const LAST_TAB_KEY = 'drillmax-last-tab'
const SIDEBAR_KEY = 'drillmax-sidebar'
const TAB_IDS: AppTabId[] = ['chart', 'capture', 'ai', 'info', 'changelog']

function loadLastTab(): AppTabId {
  try {
    const saved = localStorage.getItem(LAST_TAB_KEY) as AppTabId | null
    // 예전 '전체 성과'(overview) 탭은 DrillMAX 탭으로, 'HJMJ 성과'(judgement) 탭은 성과 등록으로 합쳤다
    if (saved === ('judgement' as AppTabId)) return 'capture'
    return saved && TAB_IDS.includes(saved) ? saved : 'chart'
  } catch {
    return 'chart'
  }
}

function loadSidebarOpen(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'closed'
  } catch {
    return true
  }
}

/** 묶음이 없을 때도 같은 배열 (사이드바 계산을 다시 하지 않게) */
const NO_GROUPS: ChartGroup[] = []

export default function App() {
  const {
    data,
    selectedId,
    setSelectedId,
    selectedChart,
    selectedPlays,
    highest,
    addChart,
    deleteChart,
    arrangeCharts,
    addGroup,
    renameGroup,
    toggleGroup,
    deleteGroup,
    setChartGroup,
    addPlay,
    addJudgedPlays,
    acceptCaptureAchievement,
    recordCaptureMiss,
    deletePlay,
    importLogPlays,
    setArchiveBest,
    raiseArchiveBests,
    applyArchiveBests,
    importFromJsonText,
    replaceAll,
    alignSongIds,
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
    saveCaptureOptions,
    apiSetupOpen,
    setApiSetupOpen,
    backupOpen,
    backupMsg,
    openBackup,
    closeBackup,
    pickBackupFolder,
    backBackupFolder,
    backupHistory,
    completeApiSetup,
  } = useAppSettings()

  /** 행이봇 탭에서 검색으로 고른, 등록하지 않은 채보 (저장하지 않는다) */
  const [guestChart, setGuestChart] = useState<Chart | null>(null)
  /** 등록된 차트를 고르면 검색으로 올린 미등록 곡은 내린다 */
  const selectChart = useCallback(
    (id: string) => {
      setGuestChart(null)
      setSelectedId(id)
    },
    [setSelectedId],
  )
  // 차트 추가 · 캡쳐 등으로 고른 차트가 바뀔 때도 내린다
  useEffect(() => setGuestChart(null), [selectedId])
  const [addOpen, setAddOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  // 차트 등록 단축키 (게임 중에도): 누를 때마다 시작 · 중지
  useEffect(() => subscribeRecordShortcut(() => setRecording((on) => !on)), [])
  /** 사이드바 톱니바퀴: 단축키 · 캡쳐 디스플레이 · GEAR 설정 */
  const [settingsOpen, setSettingsOpen] = useState(false)
  // 마지막으로 보던 탭을 다음 실행에도 연다
  const [activeTab, setActiveTab] = useState<AppTabId>(() => loadLastTab())
  useEffect(() => {
    try {
      localStorage.setItem(LAST_TAB_KEY, activeTab)
    } catch {
      /* 저장 못 해도 동작에는 상관없음 */
    }
  }, [activeTab])
  // 사이드바를 접었는지도 다음 실행까지 기억한다
  const [sidebarOpen, setSidebarOpen] = useState(loadSidebarOpen)
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? 'open' : 'closed')
    } catch {
      /* 저장 못 해도 동작에는 상관없음 */
    }
  }, [sidebarOpen])
  const { notice, dialog: appDialog } = useConfirmDialog()
  const hydrated = useRecordFile(settings.backupDir, replaceAll)
  // 기록 파일을 읽은 뒤 · 곡 목록이 바뀔 때마다 차트를 songs.json 곡 번호 기준으로 맞춘다
  useEffect(() => {
    if (hydrated) alignSongIds(songIndex)
  }, [hydrated, songIndex, alignSongIds])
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
    archiveUpdatedAtsRef,
    djPowers,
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

  // 캡쳐 · 미갱신 등록 · HJ·MJ 등록으로 새로 생긴 차트에도 받아 둔 V-ARCHIVE 기록을 붙인다 (HR 기준).
  // V-ARCHIVE 기록을 받은 뒤(djPowers가 바뀔 때)와 차트가 바뀔 때. 이미 값이 있는 차트는 건드리지 않는다.
  useEffect(() => {
    const bests = archiveBestsRef.current
    if (!bests) return
    const found = new Map<string, number>()
    for (const chart of data.charts) {
      if (chart.judge || chart.archiveBest != null) continue
      const best = lookupBest(bests, chart.button, chart.difficulty, chart.title, chart.titleId ?? songIdOf(chart.title))
      if (best != null) found.set(chart.id, best)
    }
    // 한 번에 저장한다 (차트마다 저장하면 그만큼 다시 그리고 다시 저장한다)
    raiseArchiveBests(found)
  }, [data.charts, djPowers, archiveBestsRef, songIdOf, raiseArchiveBests])

  useEffect(() => {
    if (!hydrated) return
    scheduleAutoPersist(data, {
      backupDir: settings.backupDir || undefined,
      nickname: settings.nickname || undefined,
      catalog: songs,
    })
  }, [data, settings.backupDir, settings.nickname, songs, hydrated])

  const captureQueueRef = useRef<CaptureQueueItem[]>([])
  /** 같은 패턴의 성과 카드. 곡은 번호로, 모르면 제목으로 맞춘다 */
  const cardsOfPattern = (
    cards: CaptureQueueItem[],
    title: string,
    songId: number | undefined,
    button: ButtonMode,
    difficulty: Difficulty,
  ) =>
    cards.filter((item) => {
      if (captureButtonMode(item.button) !== button || item.difficulty !== difficulty) return false
      const itemTitle = item.title?.trim()
      if (!itemTitle) return false
      const itemId = findSongExact(songIndex, itemTitle)?.title
      return songId != null && itemId != null ? itemId === songId : itemTitle === title
    })
  /**
   * `result`를 `at`에 캡쳐하기 전의 기록: V-Archive 기록 + 앞선 성과 카드(`cards`, 아직 안 보낸 것 포함).
   * 동명곡은 곡 목록에서 정식 이름·번호로 찾는다. V-Archive 기록을 아직 못 받았으면 null.
   */
  const standingBefore = (result: CaptureResult, cards: CaptureQueueItem[], at: string) => {
    const bests = archiveBestsRef.current
    const maxCombos = archiveMaxCombosRef.current
    if (!bests || !maxCombos) return null
    const title = result.title?.trim()
    const button = captureButtonMode(result.button)
    const difficulty = result.difficulty
    if (!title || !button || !difficulty) return null
    const song = findSongExact(songIndex, title)
    const name = song?.name ?? title
    const standing = lookupArchiveStanding(bests, maxCombos, button, difficulty, name, song?.title)
    // 같은 패턴의 앞선 성과 카드가 더 높으면(아직 송신 전이어도) 그 점수를 넘어야 달성이다.
    // 예: 99.66% 카드가 있는데 98.37%를 또 Insert하면 미갱신.
    const same = cardsOfPattern(cards, title, song?.title, button, difficulty)
    let { best, maxCombo } = standing
    for (const item of same) {
      const rate = item.achievement?.effectiveRate ?? item.rate
      if (typeof rate === 'number' && Number.isFinite(rate)) {
        const accuracy = Math.round(rate) / 100
        if (best == null || accuracy > best) best = accuracy
        if (captureHasMaxCombo(accuracy, item.combo)) maxCombo = true
      }
    }
    const chart = findChart(data.charts, title, button, difficulty, 'NM', song?.title)
    const renewedAt = lastRenewedAt({
      before: at,
      archive: {
        best: standing.best,
        updatedAt: archiveUpdatedAtsRef.current.get(archiveLookupKey(button, difficulty, name, song?.title)),
      },
      plays: chart ? data.plays.filter((p) => p.chartId === chart.id) : [],
      cardTimes: same.map((item) => item.capturedAt),
    })
    return { best, maxCombo, renewedAt }
  }
  const archiveStanding = (result: CaptureResult) =>
    standingBefore(result, captureQueueRef.current, new Date().toISOString())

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
    fillPrevious,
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

  /**
   * 예전 성과 카드(이전 기록 · 갱신 일시 없음)에 그 값을 채운다. V-Archive 기록을 받은 뒤 한 번.
   * - 송신 안 한 카드만: V-Archive 기록이 곧 그 플레이 전 기록이다 (송신한 카드는 이미 V-Archive에 들어가 있어 알 수 없다).
   * - 같은 패턴의 더 앞선 카드가 있으면 그 점수도 이전 기록으로 본다 (Insert 때와 같은 기준).
   */
  const standingBeforeRef = useRef(standingBefore)
  standingBeforeRef.current = standingBefore
  useEffect(() => {
    const updates = new Map<string, { rate: number | null; at: string | null }>()
    const ordered = [...captureQueue].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
    for (const [index, item] of ordered.entries()) {
      if (item.archiveSent || !item.achievement) continue
      if (item.achievement.previousRate !== undefined && item.achievement.previousAt !== undefined) continue
      const standing = standingBeforeRef.current(item, ordered.slice(0, index), item.capturedAt)
      if (!standing) continue
      updates.set(item.id, {
        rate: standing.best == null ? null : Math.round(standing.best * 100),
        at: standing.renewedAt,
      })
    }
    fillPrevious(updates)
    // V-Archive 기록을 받은 직후(djPowers가 바뀔 때)와 카드가 바뀔 때. 채운 카드는 다시 건드리지 않는다.
  }, [djPowers, captureQueue, songIndex, fillPrevious])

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

  /** 고른 차트의 마지막 기록일 · 갱신일 (DrillMAX 탭의 DAY +n). 모르면 null */
  const chartDates = (chart: Chart): { playedAt: string | null; renewedAt: string | null } => {
    const { title, button, difficulty } = chart
    // 하판 · 맥저는 V-ARCHIVE가 기록을 알려 주지 않는다
    const normal = !chart.judge
    const songId = chartSongId(chart)
    const cards = normal ? cardsOfPattern(captureQueue, title, songId, button, difficulty) : []
    // 아직 그래프 · V-ARCHIVE에 안 들어간 성과 카드가 더 높으면 그 카드가 마지막 갱신이다
    const cardIsNewer = cards.some((item) => (item.achievement?.effectiveRate ?? 0) > Math.round((highest ?? 0) * 100))
    // 그래프에 최고 기록이 있으면 그 별의 날짜 (V-ARCHIVE 날짜는 나중에 송신한 날일 수 있다)
    const star = cardIsNewer ? null : lastStarAt(selectedPlays, highest)
    const renewedAt =
      star ??
      lastRenewedAt({
        // 방금 등록한 플레이도 들어가게 조금 뒤로 잡는다
        before: new Date(Date.now() + 60_000).toISOString(),
        archive: normal
          ? {
              best: lookupBest(archiveBestsRef.current, button, difficulty, title, songId) ?? chart.archiveBest ?? null,
              updatedAt: archiveUpdatedAtsRef.current.get(archiveLookupKey(button, difficulty, title, songId)),
            }
          : { best: null },
        plays: selectedPlays,
        cardTimes: cards.map((item) => item.capturedAt),
      })
    // 갱신도 기록이다: 그래프에 없는 갱신(V-ARCHIVE · 성과 카드)이 더 최근이면 그날
    const played = [...selectedPlays.map((p) => p.playedAt), ...(renewedAt ? [renewedAt] : [])]
    const playedAt = played.reduce<string | null>((a, b) => (a && Date.parse(a) >= Date.parse(b) ? a : b), null)
    return { playedAt, renewedAt }
  }

  const sortedCharts = useMemo(
    () => [...data.charts].sort(compareChartOrder),
    [data.charts],
  )

  return (
    <div className={`app-shell${sidebarOpen ? '' : ' is-sidebar-closed'}`}>
      {appDialog}
      <div className="bg-grid" aria-hidden />
      <Sidebar
        charts={sortedCharts}
        songIndex={songIndex}
        selectedId={selectedId}
        onSelect={selectChart}
        onAdd={() => setAddOpen(true)}
        onDelete={deleteChart}
        onArrange={arrangeCharts}
        groups={data.groups ?? NO_GROUPS}
        groupActions={{
          add: addGroup,
          rename: renameGroup,
          toggle: toggleGroup,
          remove: deleteGroup,
          assign: setChartGroup,
        }}
        onOpenApiSettings={() => setApiSetupOpen(true)}
        theme={settings.theme}
        onThemeChange={setTheme}
        recording={recording}
        onRecordingChange={setRecording}
        onOpenSettings={() => setSettingsOpen(true)}
        onFold={() => setSidebarOpen(false)}
      />
      <div className="workspace">
        <AppTabs
          active={activeTab}
          onChange={setActiveTab}
          recording={recording}
          onRecordingChange={setRecording}
          lead={
            sidebarOpen ? null : (
              <SidebarFoldButton open={false} onToggle={() => setSidebarOpen(true)} />
            )
          }
        />
        {activeTab === 'chart' && (
          <PlayPanel
            summary={<RecordSummary data={data} songIndex={songIndex} onSelect={selectChart} />}
            chart={selectedChart}
            level={selectedChart ? chartLevel(songIndex, selectedChart) : undefined}
            floorName={
              selectedChart ? chartFloorName(songIndex, selectedChart) : undefined
            }
            plays={selectedPlays}
            dates={selectedChart ? chartDates(selectedChart) : null}
            highest={highest}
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
          />
        )}
        {activeTab === 'capture' && (
          <CaptureRegisterPanel
            results={captureQueue}
            unimproved={unimproved}
            onRejectUnimproved={rejectUnimproved}
            onAddUnimprovedToGraph={addUnimprovedToGraph}
            judged={judgedCaptures}
            songIndex={songIndex}
            onRefreshSongs={refreshSongs}
            backupDir={settings.backupDir || undefined}
            charts={data.charts}
            plays={data.plays}
            onAccept={acceptCapture}
            onReject={rejectCapture}
            onSent={onArchiveSent}
            onClearCaptures={clearCaptures}
            onClearUnimproved={clearUnimproved}
          />
        )}
        {activeTab === 'ai' && (
          <AiRecommendPanel
            charts={sortedCharts}
            songIndex={songIndex}
            selectedId={selectedId}
            onSelect={selectChart}
            guest={guestChart}
            onGuestChange={setGuestChart}
            djPowers={djPowers}
            plays={data.plays}
          />
        )}
        {activeTab === 'info' && <InfoPanel />}
        {activeTab === 'changelog' && <ChangelogPanel />}
      </div>

      <HotkeyOptionsModal
        open={settingsOpen}
        initial={settings.shortcuts}
        initialCaptureDisplay={settings.captureDisplay}
        gear={settings.gear}
        onGearChange={setGear}
        onClose={() => setSettingsOpen(false)}
        onSave={async (nextShortcuts, nextDisplay) => {
          await saveCaptureOptions(nextShortcuts, nextDisplay)
          setSettingsOpen(false)
        }}
      />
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
        previousDir={backupHistory.length > 0 ? backupHistory[backupHistory.length - 1] : null}
        onBack={backBackupFolder}
      />
    </div>
  )
}
