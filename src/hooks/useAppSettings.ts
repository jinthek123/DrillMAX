import type { GearSide } from '../lib/settings'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  applyCaptureDisplay,
  applyCaptureShortcut,
  applyGear,
  applyHardJudgement,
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

/** 테마·캡쳐 옵션·백업 폴더·API 설정 상태 */
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings())
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const [apiSetupOpen, setApiSetupOpen] = useState(
    () => !loadSettings().setupDone,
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

  useEffect(() => {
    if (!isTauri()) return
    void applyHardJudgement(settings.hardJudgement).catch((e) => {
      console.warn('[drillmax] hard judgement:', e)
    })
  }, [settings.hardJudgement])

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

  const pickBackupFolder = useCallback(async () => {
    try {
      const dir = await pickBackupDir(
        settingsRef.current.backupDir || undefined,
      )
      if (!dir) return
      updateSettings({ backupDir: dir })
      setBackupMsg(`자동 저장 폴더: ${dir}\\drillMax.json`)
    } catch (e) {
      setBackupMsg(
        e instanceof Error ? e.message : '폴더를 선택하지 못했습니다.',
      )
    }
  }, [updateSettings])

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

  const setHardJudgement = useCallback(
    (hardJudgement: boolean) => updateSettings({ hardJudgement }),
    [updateSettings],
  )

  return {
    settings,
    updateSettings,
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
  }
}
