import { useState } from 'react'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { checkAppUpdate, currentAppVersion, installAppUpdate } from '../lib/appUpdate'
import { isTauri } from '../lib/bridgeUrl'
import { UpdateIcon } from './SidebarIcons'

export function UpdateCheckButton() {
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'check' | 'install'>('idle')
  const { notice, dialog } = useConfirmDialog()

  async function onClick() {
    if (busy) return
    setBusy(true)
    setPhase('check')
    try {
      const report = await checkAppUpdate(await currentAppVersion())
      if (report.state === 'current') {
        await notice({ title: 'DrillMAX', message: '이미 최신 버전입니다.' })
        return
      }
      if (report.state !== 'available') {
        await notice({
          title: 'DrillMAX',
          message: report.detail || '업데이트를 확인하지 못했습니다.',
        })
        return
      }
      if (!isTauri()) {
        await notice({
          title: 'DrillMAX',
          message: '설치된 앱에서 업데이트할 수 있습니다.',
        })
        return
      }
      setPhase('install')
      const installed = await installAppUpdate()
      if (installed.state === 'current') {
        await notice({ title: 'DrillMAX', message: '이미 최신 버전입니다.' })
        return
      }
      if (installed.state === 'failed') {
        await notice({
          title: 'DrillMAX',
          message: installed.detail || '설치 파일을 받지 못했습니다.',
        })
      }
    } catch {
      await notice({
        title: 'DrillMAX',
        message: '업데이트를 확인하지 못했습니다.',
      })
    } finally {
      setBusy(false)
      setPhase('idle')
    }
  }

  const label =
    phase === 'install' ? '업데이트 중' : phase === 'check' ? '확인 중' : '업데이트 확인'

  return (
    <>
      <button
        type="button"
        className={`sidebar-icon-btn update-check${busy ? ' is-busy' : ''}`}
        disabled={busy}
        aria-label={label}
        title={label}
        onClick={() => void onClick()}
      >
        <UpdateIcon />
      </button>
      {dialog}
    </>
  )
}
