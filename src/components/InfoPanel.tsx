import captureRoi1 from '../assets/info/capture-roi1.webp'
import captureRoi2 from '../assets/info/capture-roi2.webp'
import captureRoi3 from '../assets/info/capture-roi3.webp'
import captureRoi4 from '../assets/info/capture-roi4.webp'
import captureRoi5 from '../assets/info/capture-roi5.webp'
import captureRoi6 from '../assets/info/capture-roi6.webp'
import captureRoi8 from '../assets/info/capture-roi8.webp'
import captureRoi9 from '../assets/info/capture-roi9.webp'
import type { ReactNode } from 'react'
import {
  AddChartDemo,
  ButtonDemo,
  CaptureCardDemo,
  DataDownloadDemo,
  GearDemo,
  GearSwitchDemo,
  JudgementChipsDemo,
  KeyDemo,
  UnimprovedDemo,
  ButtonFilterDemo,
  KpiDemo,
  RecordDemo,
  RerollDemo,
  SearchDemo,
  SidebarActionsDemo,
  SortDemo,
  SyncButtonDemo,
  TabDemo,
  ThemeDemo,
  ToolbarButtonDemo,
  TrashDemo,
} from './InfoDemos'
import { Hang2botName } from './Hang2botName'

function Shot({
  image,
  demo,
  title,
  children,
}: {
  /** 화면 스크린샷 */
  image?: string
  /** 앱 컴포넌트로 그린 버튼·입력칸 예시 (InfoDemos) */
  demo?: ReactNode
  title: string
  children: string
}) {
  return (
    <article className={`info-shot${image || demo ? '' : ' is-text'}`}>
      {image ? (
        <div className="info-figure">
          <img src={image} alt="" />
        </div>
      ) : null}
      {demo ? <div className="info-figure is-demo">{demo}</div> : null}
      <div>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </article>
  )
}

/** 탭 하나 = 접고 펼 수 있는 묶음. 제목을 누르면 열리고 닫힌다. */
function Group({
  title,
  children,
  open = false,
}: {
  title: ReactNode
  children: ReactNode
  open?: boolean
}) {
  return (
    <details className="info-group" open={open}>
      <summary>
        <h2>{title}</h2>
        <span className="info-chevron" aria-hidden="true" />
      </summary>
      <div className="info-shots">{children}</div>
    </details>
  )
}

/** Insert로 읽을 수 있는 화면 예시 */
const CAPTURE_SCREENS: { image: string; title: string; note: string }[] = [
  { image: captureRoi1, title: 'Freestyle 선곡창', note: '곡을 고른 상태. 선택한 패턴의 기록을 읽습니다.' },
  { image: captureRoi2, title: 'Freestyle 결과창', note: '곡을 끝낸 뒤 결과 화면입니다.' },
  { image: captureRoi3, title: 'Open Match 로비', note: 'FREE MATCH 방에서 곡을 고른 상태입니다.' },
  { image: captureRoi4, title: 'Free Match 결과 (3인 이상 왼쪽)', note: '내 기록이 왼쪽 큰 카드인 화면입니다.' },
  { image: captureRoi5, title: 'Free Match 결과 (3인 이상 오른쪽)', note: '내 기록이 오른쪽 큰 카드인 화면입니다.' },
  { image: captureRoi6, title: 'Free Match 결과 (2인)', note: '두 사람이 좌우로 나뉜 화면입니다. 내 기록은 GEAR가 L·C면 왼쪽, R이면 오른쪽에서 읽습니다.' },
  {
    image: captureRoi8,
    title: '버서스 라운드 결과',
    note: '라운드가 끝난 뒤 ROUND 패널입니다. 패널 위치와 내 기록은 GEAR로 정합니다(L·R은 가운데 패널, C는 왼쪽 패널). HARD JUDGEMENT · MAX JUDGEMENT 뱃지가 있으면 HJMJ 성과 탭으로 갑니다.',
  },
  {
    image: captureRoi9,
    title: '버서스 최종 결과 (RESULT)',
    note: '라운드별 곡과 점수를 한 번에 등록합니다. 라운드 사이 화면도 끝난 라운드만 읽습니다. 내 점수는 GEAR가 L·C면 왼쪽, R이면 오른쪽이고, -인 라운드는 등록하지 않습니다. 판정 뱃지가 없어 카드 아래 티어(두 사람이 같습니다)로 정합니다: DIAMOND I · MASTER · GRAND MASTER면 1·2라운드 하판 · 마지막 맥저, 그 아래 티어면 1·2라운드 노말 · 마지막 하판. 티어를 못 읽으면 판정을 정할 수 없어 등록하지 않습니다.',
  },
]

function CaptureScreens() {
  return (
    <div className="info-captures">
      {CAPTURE_SCREENS.map((screen) => (
        <figure key={screen.title} className="info-capture">
          <img src={screen.image} alt={screen.title} loading="lazy" />
          <figcaption>
            <strong>{screen.title}</strong>
            <span>{screen.note}</span>
          </figcaption>
        </figure>
      ))}
    </div>
  )
}

export function InfoPanel() {
  return (
    <main className="main info-main">
      <header className="main-head">
        <div>
          <p className="eyebrow">INFO</p>
          <h1>사용 방법</h1>
          <p className="main-meta">각 제목을 누르면 펼쳐지고, 다시 누르면 접힙니다.</p>
        </div>
      </header>
      <div className="info-groups">
        <Group title="처음 시작">
          <Shot demo={<SidebarActionsDemo only="api" />} title="V-ARCHIVE API 연동">
            처음 켜면 V-ARCHIVE Open API 조회 토큰을 넣는 카드가 뜹니다. 토큰을 저장하면 그 계정의 기존 최고기록(PB)과 MC 여부를 불러옵니다. 사이드바의 API 키 설정으로 다시 열 수 있습니다.
          </Shot>
          <Shot demo={<DataDownloadDemo />} title="데이터 받기 (처음 한 번 필수)">
            상수는 수시로 바뀌므로 처음에는 V-Archive 서열표 데이터와 행이봇 상수 데이터를 둘 다 받아야 넘어갈 수 있습니다. 받은 데이터는 데이터 폴더의 api-data에 저장됩니다. 나중에 이 파일이 없어지면 앱을 켤 때 다시 받는 카드가 뜹니다.
          </Shot>
        </Group>

        <Group title="사이드바">
          <Shot demo={<ThemeDemo />} title="라이트/다크">
            해·달 스위치입니다. 해 쪽으로 옮기면 밝은 화면, 달 쪽으로 옮기면 어두운 화면이 됩니다. 동그라미가 있는 쪽이 지금 모드입니다.
          </Shot>
          <Shot demo={<AddChartDemo />} title="차트 추가">
            곡 이름, 버튼, 패턴을 골라 왼쪽 목록에 넣습니다. 차트 카드의 휴지통으로 지울 수 있습니다.
          </Shot>
          <Shot demo={<SidebarActionsDemo only="api" />} title="API 키 설정">
            V-ARCHIVE Open API 토큰을 저장하고, 그 계정의 기존 최고기록을 불러옵니다. 서열표·행이봇 상수 데이터도 여기서 다시 받을 수 있습니다.
          </Shot>
          <Shot demo={<SidebarActionsDemo only="update" />} title="Update 확인">
            공개 저장소의 최신 설치본을 확인합니다. 더 새 버전이 있으면 설치 파일을 받습니다.
          </Shot>
        </Group>

        <Group title="전체 성과">
          <Shot demo={<TabDemo active="overview" />} title="전체 성과">
            넣어 둔 곡을 한 화면에서 비교하는 탭입니다.
          </Shot>
          <Shot demo={<KpiDemo />} title="위 숫자">
            차트 수, 플레이 수, 100%인 PP, 100%가 아닌 Max Combo인 MC, 99.9% 이상, 99.8% 이상입니다. 99.9% 기록은 99.8에도 들어갑니다. 하판 · 맥저 차트는 세지 않습니다(HJMJ 성과 탭에서 따로 셉니다).
          </Shot>
          <Shot demo={<RecordDemo />} title="등록 시작">
            누르면 플레이 등록을 시작합니다. 켜져 있는 동안 성과 등록(Insert)으로 읽은 결과가 기록 갱신이 아니어도 그래프에 [미갱신]으로 바로 들어갑니다. 끈 동안의 플레이는 나중에 채워 넣지 않습니다.
          </Shot>
          <Shot demo={<ButtonFilterDemo />} title="버튼 필터">
            전체 또는 4B, 5B, 6B, 8B만 카드에 보여 줍니다.
          </Shot>
          <Shot demo={<SearchDemo />} title="곡 제목 검색">
            적은 글자가 들어간 곡만 남깁니다.
          </Shot>
          <Shot demo={<SortDemo />} title="정렬">
            사용자 지정 순서, 대시보드 순서, 최근 플레이, 가장 오래된 플레이, 플레이 많은 순, 미갱신 많은 순, 기록 갱신 폭 높은 순, 기록 갱신 폭 낮은 순, 이름 중에서 고릅니다. 갱신 폭은 마지막으로 기록을 넘긴 점수 차이입니다. 카드나 왼쪽 목록의 손잡이를 끌면 사용자 지정 순서로 저장됩니다. 목록 끝에서 계속 끌면 그 방향으로 더 스크롤됩니다.
          </Shot>
          <Shot demo={<ToolbarButtonDemo label="로그 가져오기" />} title="로그 가져오기">
            V-ARCHIVE 로그를 붙여 넣어 기록을 추가합니다.
          </Shot>
          <Shot demo={<ToolbarButtonDemo label="데이터 폴더" />} title="데이터 폴더">
            성적이 저장되는 drillMax.json 폴더를 바꿉니다. 같은 폴더 안에 받은 데이터(api-data)와 성과 이미지(성과)도 저장됩니다.
          </Shot>
        </Group>

        <Group title="단일 곡 기록">
          <Shot demo={<TabDemo active="chart" />} title="단일 곡 기록">
            전체 성과 카드에서 고른 곡의 기록과 그래프를 보는 탭입니다. 왼쪽 목록은 지금 탭을 유지한 채 그 곡으로 옮깁니다. 위 HR은 최고 정확도(V-ARCHIVE 기록과 로컬 기록 중 높은 쪽)이고, Current는 가장 최근 플레이입니다. 기록 옆 휴지통으로 플레이를 지웁니다.
          </Shot>
        </Group>

        <Group title="일반 성과 등록">
          <Shot demo={<TabDemo active="capture" />} title="일반 성과 등록">
            Insert로 읽은 결과를 확인하고 그래프·V-ARCHIVE에 올리는 탭입니다. 위 오른쪽은 캡쳐 옵션(톱니바퀴)과 일괄 삭제(휴지통), 가운데 줄은 미갱신·이미지로 저장·V-Archive 송신, 아래 오른쪽은 최신 서열표 상수 불러오기입니다.
          </Shot>
          <Shot demo={<KeyDemo label="Insert" />} title="Insert로 성과 등록">
            게임 화면에서 Insert를 누르면 화면을 읽어 곡, 버튼, 난이도, 정확도, 콤보(PP·MC)를 알아냅니다. 게임은 16:9 전체화면이나 테두리 없는 창이어야 합니다. 곡·버튼·난이도·정확도 중 하나라도 확실히 못 읽으면 등록하지 않고 알려 줍니다. 읽을 수 있는 화면은 아래 '캡쳐 가능한 화면'에 있습니다.
          </Shot>
          <Shot demo={<GearSwitchDemo />} title="GEAR (L · C · R)">
            게임에서 내 자리(기어 위치)를 고르는 스위치입니다. 누를 때마다 L → C → R로 바뀝니다. 화면만으로는 내 기록이 어느 쪽인지 알 수 없는 경우가 있어서, GEAR에 맞춰 캡쳐할 위치를 옮겨 읽습니다. 2인 Free Match 결과는 L·C면 왼쪽, R이면 오른쪽 기록을 읽고, 버서스 라운드 결과는 L·R이면 가운데 패널, C면 왼쪽 패널을 읽습니다. 버서스 최종 결과는 L·C면 왼쪽, R이면 오른쪽 점수가 내 기록입니다. 게임에서 기어를 바꿨다면 여기도 같이 바꿔 주세요.
          </Shot>
          <Shot demo={<CaptureCardDemo />} title="달성 기준">
            V-ARCHIVE 기록과 비교합니다. 기존 V-ARCHIVE 정확도보다 높거나, V-ARCHIVE에 MC가 없던 패턴의 첫 MC면 달성으로 카드가 쌓입니다. 둘 다 아니면 미갱신으로 갑니다. 첫 MC로 달성했지만 점수가 더 낮으면 기록 점수는 V-ARCHIVE의 높은 점수를 유지합니다.
          </Shot>
          <Shot demo={<CaptureCardDemo sent />} title="성과 카드">
            ✓는 그래프에 등록, ✕는 삭제입니다. 그래프에 등록하거나 V-ARCHIVE로 보내도 카드는 남습니다(성과 이미지용). 보낸 카드에는 Sent가 붙습니다.
          </Shot>
          <Shot demo={<UnimprovedDemo />} title="미갱신">
            Insert로 읽었지만 달성이 아니었던 곡(최근 50개)을 보여 줍니다. ✓는 그래프에 [미갱신]으로 추가, ✕는 삭제입니다. 다시 누르면 성과 카드로 돌아갑니다.
          </Shot>
          <Shot demo={<ButtonDemo label="이미지로 저장" />} title="이미지로 저장">
            지금 보이는 카드(성과 또는 미갱신)를 한 장의 이미지(.png)로 만들어 데이터 폴더의 성과 폴더에 저장하고, 탐색기에서 그 파일을 보여 줍니다.
          </Shot>
          <Shot demo={<ButtonDemo label="V-Archive 송신" primary />} title="V-Archive 송신">
            아직 보내지 않은 성과 카드를 V-ARCHIVE에 올립니다. API 키와 별개로 account.txt가 필요합니다. 동명곡(Alone 등)은 작곡가까지 맞춰 보냅니다.
          </Shot>
          <Shot demo={<GearDemo />} title="캡쳐 옵션 (톱니바퀴)">
            성과 등록 단축키(기본 Insert), 캡쳐할 모니터, V-ARCHIVE 송신용 account.txt를 정합니다.
          </Shot>
          <Shot demo={<TrashDemo />} title="일괄 삭제 (휴지통)">
            톱니바퀴 아래 버튼입니다. 지금 보이는 목록(성과 또는 미갱신)을 확인 후 한 번에 지웁니다. 아직 송신하지 않은 카드가 있으면 함께 알려 줍니다.
          </Shot>
          <Shot demo={<SyncButtonDemo label="최신 서열표 상수 불러오기" />} title="최신 서열표 상수 불러오기">
            아래쪽 버튼입니다. 1시간에 한 번 V-ARCHIVE 곡 목록(서열표)을 받아 통째로 바꿉니다. 곡 정보·층·자켓과 화면 인식에 쓰는 곡 이름이 바로 바뀝니다.
          </Shot>
        </Group>

        <Group title="HJMJ 성과">
          <Shot demo={<TabDemo active="judgement" />} title="HJMJ 성과">
            하드 판정(하판, HJ) · 맥스 판정(맥저, MJ)으로 친 기록을 모으는 탭입니다. V-ARCHIVE는 판정 모드 기록을 직접 입력해야 해서, 일반 성과와 섞지 않고 여기서 따로 관리합니다. Insert로 하판 · 맥저 기록을 읽으면 이 탭으로 바로 옮겨집니다. 위 BEST · MC · PP는 성과와 보관함 카드를 함께 셉니다.
          </Shot>
          <Shot demo={<JudgementChipsDemo />} title="HJ · MJ 뱃지">
            HJ는 하판, MJ는 맥저입니다. 난이도 HD(HARD)와는 다른 것입니다. 하판 · 맥저는 서열표를 따르지 않아서, 카드 · 왼쪽 목록 · 전체 성과 · 단일 곡 기록에서 층 대신 HJ · MJ 뱃지가 붙습니다.
          </Shot>
          <Shot demo={<JudgementChipsDemo />} title="판정은 화면에서 정합니다">
            버서스 라운드 결과는 화면의 HARD · MAX JUDGEMENT 뱃지를 읽습니다. 버서스 최종 결과(RESULT)는 카드 아래 티어(두 사람이 같습니다)로 정합니다: DIAMOND I · MASTER · GRAND MASTER면 1·2라운드 하판 · 마지막 라운드 맥저, 그 아래 티어면 1·2라운드 노말 · 마지막 라운드 하판입니다. Freestyle · Open Match · Free Match 결과는 일반 플레이입니다.
          </Shot>
          <Shot demo={<CaptureCardDemo />} title="달성 기준과 ✓">
            판정 모드마다 내 기록과 따로 비교합니다. 그 판정 모드의 기존 최고 정확도보다 높거나 첫 MC면 성과 카드가 쌓이고, 아니면 미갱신으로 갑니다. ✓를 누르면 카드가 보관함으로 옮겨지고, 등록 시작 중이면 하판 · 맥저 차트 그래프(전체 성과 · 단일 곡 기록)에도 들어갑니다. 같은 곡이라도 노말 · 하판 · 맥저 차트는 따로입니다.
          </Shot>
          <Shot demo={<ButtonDemo label="보관함 2" />} title="보관함">
            ✓로 등록한 카드가 옮겨지는 곳입니다. V-ARCHIVE에 판정 모드 등록 기능이 생길 때까지 임시로 모아 둡니다. 개수 제한이 없고, 다음 성과 판단의 기준에도 들어갑니다. 여기서 지워도 그래프에 등록한 기록은 남습니다.
          </Shot>
          <Shot demo={<UnimprovedDemo />} title="미갱신 · 이미지로 저장">
            미갱신은 하판 · 맥저로 읽었지만 기록 갱신이 아니었던 곡입니다. 이미지로 저장은 지금 보이는 목록(성과 · 미갱신 · 보관함)을 한 장의 이미지로 성과 폴더에 저장합니다.
          </Shot>
        </Group>

        <Group title="캡쳐 가능한 화면">
          <CaptureScreens />
        </Group>

        <Group
          title={
            <>
              <Hang2botName /> x DrillMAX
            </>
          }
        >
          <Shot demo={<TabDemo active="ai" />} title="행이봇 x DrillMAX">
            가운데 곡을 기준으로 추천곡과 쉬는곡을 보는 탭입니다. 양옆 화살표, 끌기, 키보드 ← →로 곡을 넘기고, 왼쪽 목록에서 고르면 그 곡이 가운데로 옵니다. 계단 옆 숫자는 층으로 13.1·13.2·13.3은 13층 하·중·상입니다. 괄호는 가운데 곡과의 칸 차이로, 13.3에서 14.1은 +1, 13.1은 -2입니다.
          </Shot>
          <Shot demo={<RerollDemo />} title="다시 뽑기">
            추천곡과 쉬는곡 제목 오른쪽에 있습니다. 그 목록만 다시 뽑습니다. 곡을 바꾸면 처음 목록으로 돌아갑니다.
          </Shot>
          <Shot demo={<SyncButtonDemo label="최신 행이봇 상수 불러오기" />} title="최신 행이봇 상수 불러오기">
            하루에 한 번 누를 수 있습니다. 마지막으로 반영한 뒤 행이봇에서 바뀐 상수·설명과 새로 추가된 곡만 받아 데이터 폴더의 api-data에 저장합니다. 실패하면 그날은 다시 누를 수 없고 기존 상수를 유지합니다.
          </Shot>
        </Group>
      </div>
      <footer className="info-legal">
        <p>DJMAX RESPECT V 및 관련 상표·저작물의 권리는 (주)네오위즈에 있습니다.</p>
        <p>V-ARCHIVE, 행이봇 관련 명칭과 에셋의 권리는 각 권리자의 권한 설정을 따릅니다.</p>
      </footer>
    </main>
  )
}
