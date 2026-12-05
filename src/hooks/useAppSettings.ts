import type { GearSide } from '../lib/settings'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applyCaptureDisplay,
  applyCaptureShortcut,
  applyRecordShortcut,
  applyGear,
} from '../lib/applyCaptureShortcut'
import { pickBackupDir } from '../lib/backup'
import { isTauri } from '../lib/bridgeUrl'
import {
  applyTheme,
  loadSettings,
  saveSettings,
  type AppSettings,
  type ThemeMode,
} from '../lib/settings'
import type { ShortcutBindings } from '../lib/shortcuts'
import { loadWriteAccount } from '../lib/archiveUpload'

const BACKUP_HISTORY_KEY = 'drillmax-backup-dir-history-v1'
const BACKUP_HISTORY_MAX = 10

function loadBackupHistory(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(BACKUP_HISTORY_KEY) ?? '[]') as unknown
    return Array.isArray(parsed) ? parsed.filter((d): d is string => typeof d === 'string') : []
  } catch {
    return []
  }
}

function saveBackupHistory(history: string[]) {
  try {
    localStorage.setItem(BACKUP_HISTORY_KEY, JSON.stringify(history))
  } catch {
    // 기록을 못 남겨도 폴더 변경은 된다
  }
}

/** 테마·캡쳐 옵션·백업 폴더·API 설정 상태 */
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  // 처음 시작(또는 account.txt가 없을 때)은 V-ARCHIVE 연동 설정(API 토큰 + account.txt)을 먼저 끝내야 한다
  const [apiSetupOpen, setApiSetupOpen] = useState(
    () => !loadSettings().setupDone || loadWriteAccount() == null,
  )
  const [backupOpen, setBackupOpen] = useState(false)
  const [backupMsg, setBackupMsg] = useState<string | null>(null)

  useEffect(() => {
    applyTheme(settings.theme)
  }, [settings.theme])

  useEffect(() => {
    if (!isTauri()) return
    void applyCaptureShortcut(settings.shortcuts.capture).catch((e) => {
      console.warn('[drillmax] capture shortcut:', e)
    })
  }, [settings.shortcuts.capture])

  useEffect(() => {
    if (!isTauri()) return
    void applyRecordShortcut(settings.shortcuts.record).catch((e) => {
      console.warn('[drillmax] record shortcut:', e)
    })
  }, [settings.shortcuts.record])

  useEffect(() => {
    if (!isTauri()) return
    void applyCaptureDisplay(settings.captureDisplay).catch((e) => {
      console.warn('[drillmax] capture display:', e)
    })
  }, [settings.captureDisplay])

  // 기어 위치: 켤 때와 바꿀 때마다 인식 쪽에 알려 준다
  useEffect(() => {
    if (!isTauri()) return
    void applyGear(settings.gear).catch((e) => {
      console.warn('[drillmax] gear:', e)
    })
  }, [settings.gear])

  const updateSettings = useCallback(
    (patch: Partial<AppSettings> | ((prev: AppSettings) => AppSettings)) => {
      setSettings((prev) => {
        const next =
          typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }
        saveSettings(next)
        return next
      })
    },
    [],
  )

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      updateSettings({ theme })
    },
    [updateSettings],
  )

  const saveCaptureOptions = useCallback(
    async (shortcuts: ShortcutBindings, captureDisplay: number) => {
      updateSettings({ shortcuts, captureDisplay })
      await applyCaptureShortcut(shortcuts.capture)
      await applyRecordShortcut(shortcuts.record)
      await applyCaptureDisplay(captureDisplay)
    },
    [updateSettings],
  )

  const openBackup = useCallback(() => {
    setBackupMsg(null)
    setBackupOpen(true)
  }, [])

  const closeBackup = useCallback(() => {
    setBackupOpen(false)
    setBackupMsg(null)
  }, [])

  /** 데이터 폴더를 바꾸기 전 폴더들 (뒤로가기). '' = 기본 data 폴더 */
  const [backupHistory, setBackupHistory] = useState<string[]>(loadBackupHistory)

  const pickBackupFolder = useCallback(async () => {
    try {
      const prev = settingsRef.current.backupDir || ''
      const dir = await pickBackupDir(prev || undefined)
      if (!dir) return
      if (dir !== prev) {
        setBackupHistory((h) => {
          const next = [...h, prev].slice(-BACKUP_HISTORY_MAX)
          saveBackupHistory(next)
          return next
        })
      }
      updateSettings({ backupDir: dir })
      setBackupMsg(`자동 저장 폴더: ${dir}\\drillMax.json`)
    } catch (e) {
      setBackupMsg(
        e instanceof Error ? e.message : '폴더를 선택하지 못했습니다.',
      )
    }
  }, [updateSettings])

  /** 데이터 폴더 뒤로가기: 바로 전에 쓰던 폴더로 되돌린다 */
  const backBackupFolder = useCallback(() => {
    if (backupHistory.length === 0) return
    const prev = backupHistory[backupHistory.length - 1]
    const next = backupHistory.slice(0, -1)
    setBackupHistory(next)
    saveBackupHistory(next)
    updateSettings({ backupDir: prev })
    setBackupMsg(prev ? `이전 폴더로 돌아왔습니다: ${prev}\\drillMax.json` : '이전 폴더(기본 data 폴더)로 돌아왔습니다.')
  }, [backupHistory, updateSettings])

  const completeApiSetup = useCallback(
    (apiToken: string, nickname: string) => {
      updateSettings({
        apiToken,
        nickname,
        setupDone: true,
      })
      setApiSetupOpen(false)
    },
    [updateSettings],
  )

  const setGear = useCallback(
    (gear: GearSide) => updateSettings({ gear }),
    [updateSettings],
  )

  return {
    settings,
    updateSettings,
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
  }
}
