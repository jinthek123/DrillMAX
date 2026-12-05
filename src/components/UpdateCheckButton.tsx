import { useEffect, useState } from 'react'
import { useConfirmDialog } from '../hooks/useConfirmDialog'
import { checkAppUpdate, checkAppUpdateOnce, currentAppVersion, installAppUpdate } from '../lib/appUpdate'
import { isTauri } from '../lib/bridgeUrl'
import { UpdateIcon } from './SidebarIcons'

export function UpdateCheckButton() {
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'check' | 'install'>('idle')
  const { notice, dialog } = useConfirmDialog()
  /** 앱을 켤 때 확인한 새 버전 (있으면 버튼이 반짝인다). 없거나 못 물어보면 null */
  const [available, setAvailable] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    // 조용히 한 번만: 최신이거나 인터넷이 안 되면 아무것도 보이지 않는다
    void checkAppUpdateOnce().then((report) => {
      if (alive && report.state === 'available') setAvailable(report.latest || '새 버전')
    })
    return () => {
      alive = false
    }
  }, [])

  async function onClick() {
    if (busy) return
    // 누르면 반짝이는 끈다 (확인 · 설치는 지금처럼 진행)
    setAvailable(null)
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
    phase === 'install'
      ? '업데이트 중'
      : phase === 'check'
        ? '확인 중'
        : available
          ? `${available} 업데이트가 있습니다 · 눌러서 설치`
          : '업데이트 확인'

  return (
    <>
      <button
        type="button"
        className={`sidebar-icon-btn update-check${busy ? ' is-busy' : ''}${available ? ' has-update' : ''}`}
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
