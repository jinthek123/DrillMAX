// 설치본 빌드 (npm run pack). 빌드한 PC의 폴더 경로가 실행 파일에 남지 않게 한다.
// - Rust가 오류 위치로 남기는 소스 경로는 짧은 이름으로 바꾼다 (--remap-path-prefix).
// - 개발 PC 폴더를 찾는 경로는 넣지 않는다 (DRILLMAX_PACK → build.rs).
// - 빌드 뒤 실행 파일에 홈 폴더 경로가 남아 있으면 실패로 끝낸다.
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const home = homedir()
const cargoHome = process.env.CARGO_HOME ?? join(home, '.cargo')

// 뒤에 적은 규칙이 먼저 쓰인다: 넓은 폴더부터 좁은 폴더 순서로
const remap = [
  [home, 'home'],
  [cargoHome, 'cargo'],
  [root, 'drillmax'],
].map(([from, to]) => `--remap-path-prefix=${from}=${to}`)

const env = {
  ...process.env,
  DRILLMAX_PACK: '1',
  CARGO_ENCODED_RUSTFLAGS: remap.join('\x1f'),
}
const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js')
const built = spawnSync(process.execPath, [cli, 'build', ...process.argv.slice(2)], { cwd: root, env, stdio: 'inherit' })
if (built.status !== 0) process.exit(built.status ?? 1)

const exe = join(root, 'src-tauri', 'target', 'release', 'drillmax.exe')
const bytes = readFileSync(exe)
const left = [home, home.replaceAll('\\', '/')].filter(
  (path) => bytes.includes(Buffer.from(path, 'utf8')) || bytes.includes(Buffer.from(path, 'utf16le')),
)
if (left.length > 0) {
  console.error(`\n배포 중단: 실행 파일에 이 PC의 경로가 남아 있습니다 (${left.join(', ')})`)
  process.exit(1)
}
console.log('\n확인: 실행 파일에 이 PC의 경로가 없습니다.')
