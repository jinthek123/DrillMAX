import captureRoi1 from '../assets/info/capture-roi1.webp'
import { StarIcon } from './StarIcon'
import { HjmjArchiveLabel } from './HjmjArchiveLabel'
import captureRoi2 from '../assets/info/capture-roi2.webp'
import captureRoi3 from '../assets/info/capture-roi3.webp'
import captureRoi4 from '../assets/info/capture-roi4.webp'
import captureRoi5 from '../assets/info/capture-roi5.webp'
import captureRoi6 from '../assets/info/capture-roi6.webp'
import captureRoi8 from '../assets/info/capture-roi8.webp'
import captureRoi9 from '../assets/info/capture-roi9.webp'
import type { ReactNode } from 'react'
import {
  BackupDemo,
  ButtonDemo,
  ButtonFilterDemo,
  CaptureCardDemo,
  CaptureToolbarDemo,
  ChartItemDemo,
  DataDownloadDemo,
  FloorDemo,
  GearSwitchDemo,
  JudgementChipsDemo,
  KeyDemo,
  KpiDemo,
  PlayHistoryDemo,
  SettingsDemo,
  UpdateShineDemo,
  FormNoteDemo,
  RecordTrendDemo,
  HjmjUnsupportedDemo,
  PromotionDemo,
  RecommendAlgorithmDemo,
  RecommendScoreDemo,
  TagRadarDemo,
  RecordDemo,
  RecordCompactDemo,
  RenewalAgeDemo,
  RerollDemo,
  SearchDemo,
  SeedSearchDemo,
  SetupDemo,
  SidebarFoldDemo,
  SidebarIconsDemo,
  SyncButtonDemo,
  TabDemo,
  ThemeDemo,
  ToolbarButtonDemo,
  TrashDemo,
  UnimprovedDemo,
  UnregisteredNoteDemo,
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
  children: ReactNode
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
    note: '라운드가 끝난 뒤 ROUND 패널입니다. 패널 위치와 내 기록은 GEAR로 정합니다(L·R은 가운데 패널, C는 왼쪽 패널). HARD JUDGEMENT · MAX JUDGEMENT 뱃지가 있으면 HJ · MJ 카드로 성과 등록에 쌓입니다.',
  },
  {
    image: captureRoi9,
    title: '버서스 최종 결과 (RESULT)',
    note: '라운드별 곡과 점수를 한 번에 등록합니다. 라운드 사이 화면도 끝난 라운드만 읽습니다. 내 점수는 GEAR가 L·C면 왼쪽, R이면 오른쪽이고, -인 라운드는 등록하지 않습니다. 판정 뱃지가 없어 카드 아래 티어(두 사람이 같습니다)로 정합니다: DIAMOND I · MASTER · GRAND MASTER면 1·2라운드 하판 · 마지막 맥저, 그 아래 티어면 1·2라운드 노말 · 마지막 하판. 티어를 못 읽어도 노말 매치로 봅니다.',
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
          <Shot demo={<SetupDemo />} title="V-ARCHIVE 연동 설정 (필수)">
            처음 켜면 V-ARCHIVE 연동 설정 카드가 뜹니다. Open API 조회 토큰과 account.txt를 둘 다 등록해야 시작할 수 있습니다. 둘 다 https://v-archive.net/mypage 에서 확인할 수 있습니다. 토큰으로 내 최고기록(PB) · MC 여부를 불러오고, account.txt로 갱신한 기록을 V-ARCHIVE에 송신합니다. account.txt는 이 PC에만 저장되며 다른 사람은 볼 수 없습니다. 나중에 account.txt 등록을 해제하면 앱을 켤 때 다시 이 카드가 뜹니다.
          </Shot>
          <Shot demo={<DataDownloadDemo />} title="데이터 받기 (처음 한 번 필수)">
            상수는 수시로 바뀌므로 처음에는 V-Archive 서열표 데이터와 행이봇 상수 데이터를 둘 다 받아야 넘어갈 수 있습니다. 받은 데이터는 데이터 폴더의 api-data에 저장됩니다. 나중에 이 파일이 없어지면 앱을 켤 때 다시 받는 카드가 뜹니다.
          </Shot>
        </Group>

        <Group title="사이드바">
          <Shot demo={<SidebarFoldDemo />} title="접기 · 펴기">
            사이드바 맨 위, 로고 오른쪽 버튼을 누르면 접히고, 접은 뒤에는 탭 줄 맨 왼쪽 버튼으로 다시 폅니다. 접은 상태는 앱을 다시 켜도 그대로입니다.
          </Shot>
          <Shot demo={<ThemeDemo />} title="라이트/다크">
            해·달 스위치입니다. 해 쪽으로 옮기면 밝은 화면, 달 쪽으로 옮기면 어두운 화면이 됩니다. 동그라미가 있는 쪽이 지금 모드입니다.
          </Shot>
          <Shot demo={<RecordDemo />} title="차트 등록 시작">
            어느 탭에서든 누를 수 있고, 설정에서 정한 단축키로 게임 중에도 켜고 끌 수 있습니다. 켜 둔 동안 캡쳐 단축키(기본 Insert)로 읽은 결과가 기록 갱신이 아니어도 차트 그래프에 [미갱신]으로 바로 들어갑니다. 끈 동안의 플레이는 나중에 채워 넣지 않습니다.
          </Shot>
          <Shot demo={<RecordCompactDemo />} title="차트 등록 상태">
            차트 등록 시작과 같은 버튼이 탭 줄의 INFO 왼쪽에 글자 없이 늘 보입니다. 세모는 꺼짐, 빨간 테두리에 깜빡이는 점은 차트 등록 중입니다. 사이드바를 접어 두어도 여기서 확인하고, 눌러서 켜고 끌 수 있습니다.
          </Shot>
          <Shot demo={<SidebarIconsDemo />} title="버튼">
            위 줄은 V-ARCHIVE 연동 설정(신분증) · 업데이트 확인 · 설정(톱니바퀴), 아래 줄은 차트 추가(양피지 +) · 묶음 추가(폴더 +)입니다. 아이콘에 마우스를 올리면 이름이 나옵니다.
          </Shot>
          <Shot demo={<SidebarIconsDemo only="setup" />} title="V-ARCHIVE 연동 설정">
            Open API 조회 토큰과 account.txt를 바꾸거나 다시 등록합니다. 서열표 · 행이봇 상수 데이터도 여기서 다시 받을 수 있습니다.
          </Shot>
          <Shot demo={<SidebarIconsDemo only="add" />} title="차트 추가">
            곡 이름, 버튼, 패턴을 골라 왼쪽 목록에 넣습니다.
          </Shot>
          <Shot demo={<UpdateShineDemo />} title="업데이트 확인">
            공개 저장소의 최신 설치본을 확인합니다. 더 새 버전이 있으면 설치 파일을 받습니다. 앱을 켤 때도 한 번 확인해서, 새 버전이 있으면 이 아이콘이 반짝입니다.
          </Shot>
          <Shot demo={<SettingsDemo />} title="설정 (톱니바퀴)">
            성과 등록 단축키(기본 Insert), 차트 등록 시작 · 중지 단축키(기본 없음), 캡쳐할 모니터, GEAR를 정합니다. 단축키 칸을 누른 뒤 원하는 키를 누르고, 지우기로 끌 수 있습니다. 단축키는 게임 중(앱이 뒤에 있어도) 동작하며, 두 단축키에 같은 키는 쓸 수 없습니다. API 토큰 · account.txt는 신분증 아이콘에서 바꿉니다.
          </Shot>
          <Shot demo={<ChartItemDemo />} title="차트 목록">
            버튼 · 난이도 · 층이 뱃지로 붙습니다. 누르면 지금 탭을 유지한 채 그 곡으로 옮기고, 고른 차트의 휴지통으로 지웁니다. 손잡이를 끌면 순서를 바꿉니다.
          </Shot>
        </Group>

        <Group title="DrillMAX">
          <Shot demo={<TabDemo active="chart" />} title="DrillMAX">
            왼쪽 목록에서 고른 곡의 기록과 그래프를 보는 탭입니다. 그래프의 HR 선은 최고 정확도(V-ARCHIVE 기록과 로컬 기록 중 높은 쪽)이고, 마우스를 올리면 그 값과 V-ARCHIVE 기록을 보여 줍니다. 그래프의 별(<StarIcon />)은 그때 최고 기록을 갱신한 플레이입니다. 한 곡에 최근 50개까지 남습니다.
          </Shot>
          <Shot demo={<RenewalAgeDemo />} title="DAY +n">
            곡 제목 위에서 오늘까지 며칠 지났는지 보여 줍니다. 빨간 시계는 마지막 기록일(갱신이 아니어도 마지막으로 친 날), 노란 별은 마지막 갱신일부터 센 날입니다. 오늘이면 DAY +0이고, 마우스를 올리면 날짜가 나옵니다. 색은 그래프의 점 · 별과 같습니다. 성과 카드의 DAY는 이전 갱신 뒤 며칠 만에 갱신했는지입니다. HJ · MJ는 DrillMAX 기록으로만 셉니다.
          </Shot>
          <Shot demo={<KpiDemo />} title="위 숫자">
            Charts는 차트 수, Stars는 그래프의 별(<StarIcon />) 수, PP는 100%, MC는 100%가 아닌 Max Combo, 99.90%와 99.00%는 그 정확도 이상인 플레이 수입니다. 99.90% 기록은 99.00%에도 들어갑니다. 하판 · 맥저 차트는 세지 않습니다.
          </Shot>
          <Shot demo={<ButtonFilterDemo />} title="버튼 필터">
            전체 또는 4B, 5B, 6B, 8B만 위 숫자와 곡 찾기에 넣습니다.
          </Shot>
          <Shot demo={<SearchDemo />} title="곡 제목으로 찾기">
            적은 글자가 들어간 곡을 최근 플레이 순으로 보여 줍니다. 누르거나 Enter를 누르면 그 곡으로 옮깁니다.
          </Shot>
          <Shot demo={<PlayHistoryDemo />} title="DASHBOARD">
            고른 차트의 플레이를 모두 보여 줍니다. 칸 이름 Rating · 시간을 누르면 그 순서로 정렬하고, 다시 누르면 반대로 정렬합니다(같은 차트에서는 rating이 정확도와 같은 순서입니다). 위 줄은 COUNT(플레이 수) · AVG.(평균) · HR(최고 기록) · Stars(기록 갱신 수)와 최근 폼인 LAST 5(최근 5판 평균과 그 이전 판 평균의 차) · STD(최근 5판의 기복)입니다. 카드에는 HR과의 차이, 최고 기록을 갱신한 플레이(<StarIcon />), PP · MC, FORM(3번 이상 연속 상승 ↗ · 하락 ↘)이 나옵니다. 카드를 누르면 그래프에서 그 플레이를 짚어 줍니다.
          </Shot>
          <Shot demo={<FloorDemo />} title="층 뱃지">
            서열표 층입니다. 13.1 · 13.2 · 13.3은 13층 하 · 중 · 상입니다. 하판 · 맥저 차트는 층 대신 HJ · MJ 뱃지가 붙습니다.
          </Shot>
          <Shot demo={<ToolbarButtonDemo label="로그 가져오기" />} title="로그 가져오기">
            V-ARCHIVE 로그를 붙여 넣어 기록을 추가합니다.
          </Shot>
          <Shot demo={<BackupDemo />} title="데이터 폴더">
            성적이 저장되는 drillMax.json 폴더를 바꿉니다. 같은 폴더 안에 받은 데이터(api-data)와 성과 이미지(성과)도 저장됩니다. 뒤로가기는 바로 전에 쓰던 폴더로 되돌립니다.
          </Shot>
          <Shot demo={<ToolbarButtonDemo label="기록 가져오기" />} title="기록 가져오기">
            예전에 저장해 둔 drillMax.json 파일을 골라 기록을 불러옵니다.
          </Shot>
        </Group>

        <Group title="성과 등록">
          <Shot demo={<TabDemo active="capture" />} title="성과 등록">
            캡쳐 단축키(기본 Insert)로 읽은 결과를 확인하고 그래프 · V-ARCHIVE에 올리는 탭입니다. 노말과 하드 판정(HJ) · 맥스 판정(MJ) 결과가 한 목록에 최근 캡쳐부터 쌓입니다. 위 BEST · MC · PP는 지금 목록의 기록 갱신 수입니다.
          </Shot>
          <Shot demo={<KeyDemo label="Insert" />} title="캡쳐 단축키로 성과 등록">
            게임 화면에서 캡쳐 단축키를 누르면 화면을 읽어 곡, 버튼, 난이도, 판정, 정확도, 콤보(PP · MC)를 알아냅니다. 게임은 16:9 전체화면이나 테두리 없는 창이어야 합니다. 곡 · 버튼 · 난이도 · 정확도 중 하나라도 확실히 못 읽으면 등록하지 않고 알려 줍니다. 읽을 수 있는 화면은 아래 '캡쳐 가능한 화면'에 있습니다.
          </Shot>
          <Shot demo={<GearSwitchDemo />} title="GEAR (L · C · R)">
            사이드바의 톱니바퀴(설정) 안에 있습니다. 게임에서 내 자리(기어 위치)를 고르며, 누를 때마다 L → C → R로 바뀝니다. 2인 Free Match 결과는 L · C면 왼쪽, R이면 오른쪽 기록을 읽고, 버서스 라운드 결과는 L · R이면 가운데 패널, C면 왼쪽 패널을 읽습니다. 버서스 최종 결과는 L · C면 왼쪽, R이면 오른쪽 점수가 내 기록입니다. 게임에서 기어를 바꿨다면 여기도 같이 바꿔 주세요.
          </Shot>
          <Shot demo={<CaptureCardDemo />} title="성과 카드">
            V-ARCHIVE 기록보다 높거나 첫 MC면 카드가 쌓이고, 아니면 미갱신으로 갑니다. ACC. 왼쪽 ▲는 이전 기록보다 오른 폭입니다. DAY +38은 V-ARCHIVE와 DrillMAX의 마지막 갱신일 중 더 최근 날부터 38일째에 갱신했다는 뜻이고, 같은 날이면 DAY +0입니다. 처음 등록한 기록에는 NEW!가 붙습니다. HJ · MJ는 V-ARCHIVE가 기록을 알려 주지 않아 DrillMAX 기록으로만 셉니다. PP · MC 카드는 반짝입니다. ✓는 그래프에 등록, ✕는 삭제이며, 등록하거나 송신해도 카드는 남습니다(성과 이미지용). 보낸 카드에는 Sent가 붙습니다.
          </Shot>
          <Shot demo={<CaptureCardDemo judged />} title="HJ · MJ 카드">
            하판 · 맥저 결과는 층 자리에 HJ · MJ 뱃지가 붙고, 그 판정 모드의 내 기록과 따로 비교합니다. ✓를 누르면 HJMJ 성과 보관함으로 옮겨지고, 차트 등록 시작 중이면 하판 · 맥저 차트 그래프에도 들어갑니다. 같은 곡이라도 노말 · 하판 · 맥저 차트는 따로입니다.
          </Shot>
          <Shot demo={<JudgementChipsDemo />} title="HJ · MJ 뱃지">
            HJ는 하판, MJ는 맥저입니다. 난이도 HD(HARD)와는 다른 것입니다. 버서스 라운드 결과는 화면의 HARD · MAX JUDGEMENT 뱃지를 읽고, 버서스 최종 결과(RESULT)는 카드 아래 티어로 정합니다: DIAMOND I · MASTER · GRAND MASTER면 1 · 2라운드 하판 · 마지막 맥저, 그 아래면 1 · 2라운드 노말 · 마지막 하판입니다.
          </Shot>
          <Shot demo={<CaptureToolbarDemo />} title="가운데 버튼 줄">
            왼쪽부터 미갱신, 이미지로 저장, HJMJ 성과 보관함, V-Archive 송신입니다. 미갱신 · 보관함은 한 번 더 누르면 성과 목록으로 돌아갑니다.
          </Shot>
          <Shot demo={<UnimprovedDemo />} title="미갱신">
            읽었지만 기록 갱신이 아니었던 곡(노말 · HJ · MJ)을 보여 줍니다. 노말 카드의 ✓는 그래프에 [미갱신]으로 추가, ✕는 삭제입니다.
          </Shot>
          <Shot demo={<ButtonDemo label="이미지로 저장" />} title="이미지로 저장">
            지금 보이는 목록을 한 장의 이미지(.png)로 만들어 데이터 폴더의 성과 폴더에 저장하고, 탐색기에서 그 파일을 보여 줍니다. 성과 목록이면 닫지 않은 DJ CLASS 승급 카드도 맨 위에 함께 들어갑니다. 이미지에는 반짝이가 들어가지 않습니다.
          </Shot>
          <Shot demo={<ButtonDemo label={<HjmjArchiveLabel count={2} />} />} title="HJMJ 성과 보관함">
            ✓로 등록한 HJ · MJ 카드가 모이는 곳입니다. 다음 성과 판단의 기준에도 들어가며, 아직 안 보낸 카드는 V-Archive 송신 때 함께 보냅니다. 여기서 지워도 그래프에 등록한 기록은 남습니다.
          </Shot>
          <Shot demo={<ButtonDemo label="V-Archive 송신" primary />} title="V-Archive 송신">
            아직 보내지 않은 노말 · HJ · MJ 성과 카드(보관함 포함)를 V-ARCHIVE에 올립니다. HJ · MJ는 판정 모드까지 함께 보내 노말 기록과 따로 등록합니다. 동명곡(Alone 등)은 작곡가까지 맞춰 보냅니다. 보낸 뒤 V-ARCHIVE DJ CLASS를 다시 읽어 바뀐 버튼의 DJ CLASS와 늘어난 DJ POWER를 알려 줍니다.
          </Shot>
          <Shot demo={<PromotionDemo />} title="DJ CLASS UPDATE !">
            송신 뒤 DJ CLASS가 올랐으면(예: MIDDLEMAN III → II, SHOWSTOPPER I → BEAT MAESTRO IV) 성과 목록 맨 위에 축하 카드가 나옵니다. 다른 카드처럼 목록 안에서 함께 스크롤되고, ✕로 닫을 때까지 남습니다.
          </Shot>
          <Shot demo={<TrashDemo />} title="일괄 삭제 (휴지통)">
            지금 보이는 목록(성과 · 미갱신 · 보관함)을 확인 후 한 번에 지웁니다. 아직 송신하지 않은 카드가 있으면 함께 알려 줍니다.
          </Shot>
          <Shot demo={<SyncButtonDemo label="최신 서열표 상수 불러오기" />} title="최신 서열표 상수 불러오기">
            아래쪽 버튼입니다. 1시간에 한 번 V-ARCHIVE 곡 목록(서열표)을 받아 통째로 바꿉니다. 곡 정보 · 층 · 자켓과 화면 인식에 쓰는 곡 이름이 바로 바뀝니다.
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
            탭의 행이봇을 누르면 열립니다. 가운데 곡을 기준으로 추천곡과 쉬는곡을 보는 탭입니다. 양옆 화살표, 끌기, 키보드 ← →로 곡을 넘기고, 왼쪽 목록에서 고르면 그 곡이 가운데로 옵니다. 계단 옆 숫자는 층으로 13.1·13.2·13.3은 13층 하·중·상입니다. 괄호는 가운데 곡과의 칸 차이로, 13.3에서 14.1은 +1, 13.1은 -2입니다.
          </Shot>
          <Shot demo={<TagRadarDemo />} title="상수 그래프">
            가운데 곡과 추천곡 · 쉬는곡의 행이봇 상수를 방사형 그래프로 보여 줍니다. 안쪽 원부터 1 · 2 · 3이고, 바깥으로 뻗은 쪽이 그 곡에서 강한 패턴입니다. 가운데 곡에서 흐린 이름은 상수가 없는 패턴입니다. 추천곡 · 쉬는곡에서 청록색 별과 숫자는 가운데 곡과 상수가 같은(패턴과 숫자가 모두 같은) 패턴입니다. 추천곡 · 쉬는곡 그래프는 숫자만 보이고, 그래프에서 그 방향에 마우스를 올리면 이름이 나옵니다. 축은 버튼마다 다르며 행이봇 사이트 그래프와 같은 순서입니다.
          </Shot>
          <Shot demo={<SeedSearchDemo />} title="곡 검색">
            탭 맨 위에서 곡 제목이나 작곡가로 찾습니다. DrillMAX에 등록하지 않은 곡도 나옵니다. 버튼을 고르고 결과의 난이도를 누르면 그 채보가 가운데로 옵니다. 이미 등록한 채보면 그 차트가 선택됩니다. 등록하지 않은 채보는 사이드바나 기록에 추가되지 않으며, 다른 곡으로 넘기면 사라집니다.
          </Shot>
          <Shot demo={<UnregisteredNoteDemo />} title="등록하지 않은 곡">
            등록하지 않은 곡은 최근 폼(기록 추이)을 볼 수 없어 주의 문구가 함께 나옵니다. V-ARCHIVE 기록이 있으면 내 기록 보정은 그대로 적용됩니다.
          </Shot>
          <Shot demo={<RecommendAlgorithmDemo />} title="추천 알고리즘 한눈에">
            가운데 곡에서 위아래 3칸 안의 곡이 추천곡 후보입니다. 후보마다 점수를 매겨 높은 순으로 5곡을 보여 줍니다. 기본은 층 거리(1칸 멀어질 때마다 −1)이고, 결이 비슷하거나 지금 치면 이득인 곡에 가산점을 줍니다. 가산점의 단위도 칸이라, 막대 길이는 그 곡을 몇 칸만큼 가깝게 쳐 주는지입니다. 쉬는곡은 5칸 아래 층에서 따로 고릅니다.
          </Shot>
          <Shot demo={<RecommendScoreDemo />} title="추천곡 점수 계산">
            상수 3 공유는 두 곡 모두 그 태그의 행이봇 상수가 3일 때만 하나로 셉니다. 하나만 같아도 2칸이라, 2칸 떨어진 곡이 같은 칸 곡과 동점이 됩니다. 패턴 주제는 유저 플레이리스트 묶음이며 1칸을 넘지 않게 0.9로 두어 주로 같은 칸 안의 순서만 바꿉니다. 태그 유사도는 두 곡의 행이봇 상수 전체를 비교한 값(코사인 유사도)으로, 층 차이를 뒤집지 못할 만큼(최대 0.45)만 더합니다. 최근 폼이나 최근 갱신이 좋으면 한 칸 위, 폼이 나쁘면 한 칸 아래 칸을 거리 0으로 봅니다. 점수가 같으면 제목 순입니다.
          </Shot>
          <Shot demo={<RerollDemo />} title="다시 뽑기">
            추천곡과 쉬는곡 제목 오른쪽에 있습니다. 그 목록만 다시 뽑습니다. 곡을 바꾸면 처음 목록으로 돌아갑니다.
          </Shot>
          <Shot demo={<TabDemo active="ai" />} title="내 기록으로 보정">
            V-ARCHIVE API 키가 있으면 내 기록으로 순서를 보정합니다. DJ CLASS는 버튼별 DJ POWER TOP100 합계이고, TOP100은 구곡 상위 70개와 신곡 상위 30개입니다. DJ POWER 가산은 그 곡의 최대 DJ POWER에서 지금 DJ POWER와 커트라인(구곡은 구곡 70위, 신곡은 신곡 30위) 중 큰 값을 뺀 만큼, 즉 그 곡을 잘 치면 DJ CLASS에 실제로 더해질 양입니다. 추천 범위 안에서 가장 큰 곡이 0.6칸을 받고 나머지는 그 비율만큼 받습니다. 예상보다 낮은 곡은 바로 아래 '최근 갱신으로 보정'에서 설명합니다. 두 항목을 합쳐도 한 칸 남짓이라 층 · 상수로 정한 순서를 크게 뒤집지는 않습니다.
          </Shot>
          <Shot demo={<RecordTrendDemo />} title="최근 갱신으로 보정">
            V-ARCHIVE가 곡마다 알려 주는 마지막 갱신 날짜로 요즘 실력을 봅니다. 예상 정확도는 위아래 4칸 안의 내 기록을, 가까운 층과 최근에 갱신한 기록일수록 무겁게 본 중앙값입니다. 내 기록이 예상보다 낮으면 추천곡에서 앞으로 옵니다. 100%까지 남은 차이가 예상의 두 배면 0.4칸이고, 180일 넘게 묵은 기록이면 0.2칸을 더 받습니다. 3일 안에 갱신한 곡은 0.5칸 뒤로 갑니다. 또 비슷한 층(위아래 3칸)에서 최근 60일 동안 갱신한 곡이 8곡 이상이고 예전 기록보다 확실히 좋으면, 추천곡을 한 칸 위 층부터, 쉬는곡을 4칸 아래에서 고릅니다. V-ARCHIVE는 최고 기록만 알려 주므로 이 값으로 층을 내리지는 않습니다. 카드의 예상은 예상보다 낮게 친 곡과 안 친 곡에만 나옵니다.
          </Shot>
          <Shot demo={<FormNoteDemo />} title="최근 폼 반영">
            가운데 곡의 최근 폼(DASHBOARD의 LAST 5 · STD)도 봅니다. 최근 5판 평균이 그 이전 판 평균보다 0.30 이상 높고 기복이 ±0.60 이하면 폼이 좋다고 보고 추천곡을 한 칸 위 층부터, 쉬는곡을 4칸 아래에서 고릅니다. 최근 평균이 이전 판보다 0.30 이상 낮거나 기복이 ±1.00 이상이면 추천곡을 한 칸 아래 층부터, 쉬는곡을 6칸 아래에서 고릅니다. 반영했을 때는 추천 목록 위에 알려 줍니다. 3판보다 적게 친 곡은 반영하지 않습니다. 폼은 나쁜데 비슷한 층의 최근 갱신은 좋으면 층을 그대로 둡니다.
          </Shot>
          <Shot title="쉬는곡 고르기">
            가운데 곡보다 5칸 아래 층(그 칸에 곡이 없으면 그보다 낮은 가장 가까운 층)에서 3곡, 그 아래 3칸 안의 다음 층에서 2곡을 고릅니다. 다음 층이 없으면 5곡 모두 첫 층에서 고릅니다. 가운데 곡이 2.2층 이하면 1층부터 고르고, 다음 층은 바로 위 층입니다(가운데 곡 층에 닿으면 쓰지 않음). 연타 상수가 1 이상이거나 따닥 상수가 2 이상인 곡은 뺍니다. 순서는 예상 정확도 이상으로 친 편한 곡, 안 친 곡, 예상보다 낮게 친 곡 순이고, 같은 무리 안에서는 가운데 곡과 태그가 덜 비슷한(결이 다른) 곡부터입니다. 다시 뽑기를 누르면 이 순서 없이 무작위로 고릅니다.
          </Shot>
          <Shot demo={<HjmjUnsupportedDemo />} title="하판 · 맥저 차트">
            HJ · MJ 차트는 서열표(행이봇 상수)를 따르지 않아 추천곡 · 쉬는곡을 보여 주지 않고 안내만 띄웁니다.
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
