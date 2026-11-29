import { open } from '@tauri-apps/plugin-dialog'
import { isTauri } from './bridgeUrl'

/** 백업 폴더 선택 (디렉터리) */
export async function pickBackupDir(
  current?: string,
): Promise<string | null> {
  if (!isTauri()) return null
  const selected = await open({
    directory: true,
    multiple: false,
    defaultPath: current || undefined,
    title: '백업 폴더 선택',
  })
  if (typeof selected === 'string' && selected) return selected
  return null
}
