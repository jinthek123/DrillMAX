<p align="center">
  
# DrillMAX
</p>

<p align="center">
<img width="512" height="512" alt="app_icon" src="https://github.com/user-attachments/assets/54a2a45b-6510-40fb-931a-5948bb80768e" />
</p>

<p align="center">
  <strong>한 곡을 깎는 과정, 그 순간의 폼을 기록하다.</strong>
  <br />
  <sub>A standalone performance tracking tool for DJMAX RESPECT V.</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Platform-Windows-0078D6?style=flat-square&logo=windows" alt="Windows" />
  <img src="https://img.shields.io/badge/Version-1.4.13-5865F2?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/License-GPL--3.0-blue?style=flat-square" alt="GPL-3.0" />
  <img src="https://img.shields.io/badge/Game-DJMAX%20RESPECT%20V-orange?style=flat-square" alt="DJMAX RESPECT V" />
</p>

<p align="center">
  <a href="https://github.com/jinthek123/DrillMAX/releases">📥 Download</a>
  ·
  <a href="https://github.com/jinthek123/DrillMAX/issues">🐛 Report an Issue</a>
  ·
  <a href="./CHANGELOG.md">📋 Changelog</a>
</p>

---

## Overview

**DrillMAX**는 DJMAX RESPECT V의 플레이 기록을 PC에 모으고 분석하는 개인용 기록 도구입니다.

게임 화면에서 **Insert**(캡쳐 단축키) 한 번이면 곡·버튼·난이도·정확도·콤보를 읽어 기록합니다. 공식 최고기록 갱신 여부와 관계없이 모든 플레이를 남길 수 있어서, 최고기록만으로는 보이지 않는 지금의 컨디션과 정확도 흐름을 그래프로 확인할 수 있습니다.

**V-ARCHIVE 클라이언트 없이 혼자 동작**합니다. V-ARCHIVE Open API 조회 토큰으로 기존 최고기록을 불러오고, `account.txt`로 달성한 기록을 V-ARCHIVE에 바로 보냅니다. 곡 정보는 V-ARCHIVE 곡 목록(`songs.json`)의 곡 번호를 기준으로 맞춥니다.

> **최고 기록이 아닌, 그 기록에 도달하는 과정까지.**

---

## ✨ Key Features

| Feature | Description |
|:--|:--|
| **Insert 성과 등록** | 게임 화면을 읽어 곡·버튼·난이도·정확도·콤보(PP·MC)를 자동 인식 |
| **V-ARCHIVE 기준 판정** | 기존 V-ARCHIVE 기록보다 높거나 첫 MC면 달성, 아니면 미갱신으로 분류 |
| **V-ARCHIVE 송신** | 달성한 노말 · 하판 · 맥저 기록을 앱에서 바로 V-ARCHIVE에 등록 (동명곡은 작곡가까지 구분) |
| **HJ · MJ 성과** | 하드 판정(하판) · 맥스 판정(맥저) 기록도 같은 목록에 쌓고, ✓하면 HJMJ 성과 보관함에 모음 |
| **DJ CLASS UPDATE !** | 송신 뒤 DJ CLASS가 오르면 축하 카드 표시 |
| **GEAR (L · C · R)** | 내 기어 위치에 맞춰 캡쳐 위치를 옮겨 읽음 (2인 결과 · 버서스) |
| **성과 이미지** | 성과 카드 전체를 한 장의 이미지로 저장해 공유 |
| **DrillMAX 탭** | 정확도 그래프 · HR · 최근 50판, Charts · Stars · PP · MC · 99.90% · 99.00% 현황 |
| **행이봇 × DrillMAX** | 패턴 상수와 내 DJ CLASS TOP100 기록으로 추천곡·쉬는곡 추천 |
| **최신 데이터** | V-ARCHIVE 서열표와 행이봇 상수를 앱에서 받아 갱신 |
| **Standalone** | V-ARCHIVE 클라이언트 실행 불필요. 기록은 PC의 JSON 파일에 저장 |

## 🚀 Download

<p align="center">
  <a href="https://github.com/jinthek123/DrillMAX/releases/tag/v1.4.13">
    <img src="https://img.shields.io/badge/Download-DrillMAX%201.4.13-5865F2?style=for-the-badge&logo=windows" alt="Download DrillMAX" />
  </a>
</p>

| Item | Requirement |
|:--|:--|
| OS | Windows 10 / 11 |
| Runtime | Microsoft WebView2 (대부분의 Windows에 기본 포함) |
| Game | 16:9 **전체화면** 또는 **테두리 없는 창** |
| Installer | `DrillMAX_1.4.13_x64-setup.exe` |

[전체 Releases 보기](https://github.com/jinthek123/DrillMAX/releases)

---

## 📖 Getting Started

### 1. V-ARCHIVE 연동 설정

처음 실행하면 **V-ARCHIVE 연동 설정** 창이 뜹니다. 둘 다 등록해야 시작할 수 있으며, [v-archive.net/mypage](https://v-archive.net/mypage)에서 확인할 수 있습니다.

1. **Open API 조회 토큰**: 마이페이지에서 발급 / 복사해 붙여 넣습니다. V-ARCHIVE에 저장된 최고기록(PB)과 MC 여부를 불러와 성과 판정과 HR에 씁니다.
2. **account.txt**: 기록을 V-ARCHIVE로 보낼 때 쓰는 인증입니다. 조회 토큰과는 별개이며, V-ARCHIVE 클라이언트에 한 번 로그인하면 생기는 파일입니다.

토큰과 인증은 이 PC에만 저장됩니다. 나중에는 사이드바의 신분증 아이콘에서 바꿀 수 있습니다.

### 2. 데이터 받기 (처음 한 번 필수)

**V-Archive 서열표 데이터**와 **행이봇 상수 데이터**를 받아야 다음으로 넘어갈 수 있습니다. 상수는 수시로 바뀌므로 처음 실행할 때 가장 최신 데이터를 받습니다.

- 받은 데이터는 데이터 폴더의 `api-data`에 저장됩니다.
- 나중에 이 파일이 없어지면 앱을 켤 때 다시 받는 창이 뜹니다.

---

## 🧭 Screens

앱 안의 **INFO** 탭에도 같은 설명이 그림과 함께 있습니다.

### Sidebar

| 기능 | 설명 |
|:--|:--|
| **해·달 스위치** | 라이트 / 다크 테마 전환. 다음 실행에도 유지 |
| **차트 등록 시작** | 켜 두면 캡쳐로 읽은 결과가 달성이 아니어도 그래프에 `[미갱신]`으로 기록. 어느 탭에서든 누를 수 있음 |
| **신분증 아이콘** | V-ARCHIVE 연동 설정 (조회 토큰 · `account.txt`, 서열표 · 행이봇 데이터 다시 받기) |
| **양피지 + 아이콘** | 차트 추가. 곡 이름(자켓과 함께 검색), 버튼, 패턴을 골라 추적할 채보 등록. 동명곡은 `Alone (Nauts)`처럼 작곡가까지 |
| **업데이트 확인** | 공개 저장소의 최신 설치본 확인 및 설치 |
| **톱니바퀴** | 설정: 성과 등록 단축키(기본 Insert), 차트 등록 시작 · 중지 단축키(기본 없음), 캡쳐할 모니터, **GEAR (L · C · R)** |
| **채보 목록** | 버튼 · 난이도 · 층 뱃지. 손잡이로 순서 변경, 휴지통으로 삭제 |

### DrillMAX

<img width="1920" height="1043" alt="DrillMAX 그래프" src="docs/screenshots/1-1.png" />

<img width="1920" height="1043" alt="DrillMAX DASHBOARD" src="docs/screenshots/1-2.png" />


위에는 등록한 모든 채보의 현황이, 아래에는 고른 채보의 그래프가 나옵니다.

| KPI | Description |
|:--|:--|
| Charts | 등록된 채보 수 |
| Stars | 그래프의 별(★) 수. 그 플레이가 당시 최고기록이었던 순간 |
| PP | 정확도 100% |
| MC | Max Combo이면서 100%가 아닌 채보 |
| 99.90% / 99.00% | 최고 정확도 99.90% / 99.00% 이상 (99.90%는 99.00%에도 포함) |

- 버튼 필터(전체·4B·5B·6B·8B), 곡 제목으로 찾기

| Indicator | Description |
|:--|:--|
| **HR** | 최고 정확도. V-ARCHIVE 기록과 로컬 기록(V-ARCHIVE 로그의 `[미갱신]` 제외) 중 높은 쪽. 그래프의 HR 표시에 마우스를 올리면 값이 나옴 |
| **PP / MC** | 정확도 100% / Max Combo |

- 노란 수평선은 HR, 노란 별은 그 플레이가 당시 최고기록이었던 순간
- 플레이 추가(직접 입력), 기록 옆 휴지통으로 삭제
- **DASHBOARD**: 칸 이름(Rating · 시간)을 눌러 정렬, COUNT · AVG. · HR · Stars · LAST 5 · STD, 기록마다 HR 차 · ★ · PP · MC · FORM(3연속 상승 ↗ · 하락 ↘). 누르면 그래프에서 그 플레이를 짚어 줌
- 채보당 최근 50판 보관
- **로그 가져오기**: V-ARCHIVE 로그 텍스트를 붙여 넣어 과거 플레이 보완
- **기록 가져오기**: 저장해 둔 `drillMax.json`을 불러오기
- **데이터 폴더**: `drillMax.json` 저장 위치 변경. **뒤로가기**로 바로 전 폴더로 되돌리기

### 성과 등록

<img width="1920" height="1043" alt="성과 등록" src="docs/screenshots/2.png" />



게임 화면에서 **Insert**를 누르면 화면을 읽어 카드로 쌓습니다. 노말 · 하판 · 맥저 결과가 한 목록에 최근 캡쳐부터 쌓입니다. 곡·버튼·난이도·정확도 중 하나라도 확실히 읽지 못하면 등록하지 않고 알려 줍니다(틀린 값을 기록하지 않습니다).

**달성 기준 (V-ARCHIVE 기준, 둘 중 하나)**
1. 기존 V-ARCHIVE 정확도보다 높다 (기록이 없으면 달성)
2. V-ARCHIVE에 MC가 없던 패턴의 첫 MAX COMBO

둘 다 아니면 **미갱신**으로 갑니다. 첫 MC로 달성했지만 점수가 더 낮으면 기록 점수는 V-ARCHIVE의 더 높은 점수를 유지합니다.

| 버튼 | 설명 |
|:--|:--|
| ✓ / ✕ | 그래프에 등록 / 카드 삭제 (HJ · MJ 카드는 ✓하면 HJMJ 성과 보관함으로) |
| **미갱신** | 달성이 아니었던 최근 50개. ✓로 그래프에 `[미갱신]` 추가 |
| **이미지로 저장** | 보이는 카드 전체(닫지 않은 DJ CLASS UPDATE ! 카드 포함)를 한 장의 `.png`로 데이터 폴더의 `성과` 폴더에 저장 |
| **HJMJ 성과 보관함** | ✓로 등록한 HJ · MJ 카드 모음 |
| **V-Archive 송신** | 아직 보내지 않은 노말 · HJ · MJ 카드(보관함 포함)를 V-ARCHIVE에 등록. 보낸 카드는 `송신됨`으로 남음 |
| **휴지통** | 보이는 목록(성과 · 미갱신 · 보관함) 일괄 삭제 |
| **최신 서열표 상수 불러오기** | V-ARCHIVE 곡 목록(서열표)을 1시간에 한 번 받아 통째로 교체. 기존 차트의 레벨 · 층도 바로 바뀜 |

**DJ CLASS UPDATE !**

V-Archive 송신 뒤 DJ CLASS가 오르면(예: SHOWSTOPPER I → BEAT MAESTRO IV) 성과 목록 맨 위에 축하 카드가 나옵니다. ✕로 닫을 때까지 남습니다.

**캡쳐 가능한 화면**
- Freestyle 선곡창 · 결과창
- Open Match 로비 (FREE MATCH 방)
- Free Match 결과창 (3인 이상 왼쪽 · 3인 이상 오른쪽 · 2인)
- 버서스 라운드 결과 (ROUND 패널, 판정 뱃지 포함)
- 버서스 최종 결과 (RESULT, 라운드 사이 화면 포함)

**GEAR와 캡쳐 위치** (사이드바 톱니바퀴 안의 GEAR를 누를 때마다 L → C → R)

| 화면 | L | C | R |
|:--|:--|:--|:--|
| Free Match 2인 결과 | 왼쪽 기록 | 왼쪽 기록 | 오른쪽 기록 |
| 버서스 라운드 결과 | 가운데 패널 | 왼쪽 패널 | 가운데 패널 |
| 버서스 최종 결과 | 왼쪽 점수 | 왼쪽 점수 | 오른쪽 점수 |

**HJ · MJ (HARD JUDGEMENT · MAX JUDGEMENT)**

하드 판정(**하판**, HJ) · 맥스 판정(**맥저**, MJ) 기록입니다. 난이도 HD(HARD)와는 다른 것입니다.

- 같은 판정 모드의 내 기존 기록보다 높거나 첫 MC면 성과, 아니면 미갱신입니다.
- 하판 · 맥저는 서열표를 따르지 않아 층 자리에 **HJ · MJ** 뱃지가 붙습니다.
- ✓는 카드를 **HJMJ 성과 보관함**으로 옮기고, **차트 등록 시작** 중이면 하판 · 맥저 차트 그래프에도 넣습니다. 같은 곡이라도 노말 · 하판 · 맥저 차트는 따로입니다.
- **V-Archive 송신** 때 판정 모드(`judge`: 하판 `HD`, 맥저 `MX`)와 함께 보냅니다. 보관함은 개수 제한이 없습니다.
- 판정은 화면에서 정합니다. 버서스 라운드 결과는 HARD · MAX JUDGEMENT 뱃지를, 버서스 최종 결과는 내 카드 아래 티어를 읽습니다: DIAMOND I · MASTER · GRAND MASTER면 1·2라운드 하판 · 마지막 라운드 맥저, 그 아래 티어면 1·2라운드 노말 · 마지막 라운드 하판입니다. 티어를 못 읽어도 노말 매치로 봅니다. Freestyle · Open Match · Free Match 결과는 일반 플레이입니다.

### 행이봇 × DrillMAX

<img width="1920" height="1043" alt="행이봇 x DrillMAX" src="docs/screenshots/3.png" />


[행이봇 (Hang2bot)](https://hang2bot.vercel.app/)의 패턴 상수로 가운데 채보를 기준으로 추천곡과 쉬는곡을 각각 5곡 보여 줍니다.

- 양옆 화살표, 끌기, 키보드 ← → 로 기준 곡을 넘깁니다.
- **곡 검색**: DrillMAX에 등록하지 않은 곡도 찾아 추천을 볼 수 있습니다. 이때는 기록 추이를 볼 수 없어 주의 문구가 표시됩니다.
- **상수 그래프**: 곡의 패턴 상수를 방사형 그래프로 보여 줍니다. 추천곡 · 쉬는곡에서 기준 곡과 같은 상수는 청록색 별로 표시하고, 마우스를 올리면 패턴 이름이 나옵니다.
- 층 표기: `13.1 · 13.2 · 13.3` = 13층 하·중·상. 괄호는 기준 곡과의 칸 차이입니다. 예: 13.3에서 14.1은 `(+1)`, 13.1은 `(-2)`.
- **추천곡**: 기준 층에서 3칸 이내, 패턴 태그(상수) 구성이 비슷한 곡. 내 DJ CLASS TOP100 기록으로 더 얻을 DJ POWER가 큰 곡과 요즘 실력(최근 갱신)으로 본 예상보다 낮은 곡을 조금 앞으로
- **쉬는곡**: 기준보다 5칸 아래 층(없으면 그보다 낮은 가장 가까운 층). 기준 곡이 2.2층 이하면 1층부터. 연타 1 이상, 따닥 2 이상인 곡은 제외
- 상수가 없는 채보는 추천에서 빠지고 안내가 표시됩니다.
- 목록 제목 옆 버튼으로 그 목록만 다시 뽑기
- **최신 행이봇 상수 불러오기**: 하루 한 번, 마지막 반영 이후 바뀐 상수·설명과 새 곡만 받아 갱신

---

## 💾 Local Data

| 경로 (데이터 폴더 기준) | 내용 |
|:--|:--|
| `drillMax.json` | 채보·플레이 기록 |
| `api-data/songs.json` | 받은 V-ARCHIVE 서열표(곡 목록) |
| `api-data/hang2bot_constant.json` | 받은 행이봇 상수 |
| `api-data/archive-history.json` | V-ARCHIVE 기록 갱신 이력 (이전 점수 → 새 점수) |
| `성과/*.png` | 이미지로 저장한 성과 |
| `ocr-models/` | 화면 인식 모델 (설치할 때 들어가며, 데이터 폴더를 바꿔도 설치 폴더의 `data/`에 남습니다) |

데이터 폴더의 기본값은 설치 폴더 기준 `data/`이며, DrillMAX 탭의 **데이터 폴더**에서 바꿀 수 있습니다.

### drillMax.json

저장 형식은 `2`입니다. 채보 목록과 플레이 목록을 따로 두고, 일일 최고와 로컬 최고는 플레이에서 다시 계산합니다. 형식 1 파일도 읽으며 다음 저장부터 형식 2로 바뀝니다.

#### Root Fields

| Field | Description |
|:--|:--|
| `version` | 저장 형식 버전. 현재 `2` |
| `updatedAt` | 마지막 저장 시각 (UTC) |
| `nickname` | V-ARCHIVE 닉네임 |
| `suppressedKeys` | 삭제한 플레이가 다시 들어오지 않게 하는 지문 (`버튼\|난이도\|곡 이름\|점수\|시:분:초`) |
| `charts` | 채보 목록 |
| `plays` | 플레이 목록. 채보의 `id`로 연결 |

#### Chart Fields

| Field | Description |
|:--|:--|
| `id` | 채보 식별자. `rf:버튼\|난이도\|곡 이름` |
| `titleId` | V-ARCHIVE 곡 번호. 채보를 구분하는 기준 (동명곡도 구분). 제목만으로 정할 수 없으면 `null` |
| `title` | 곡 이름. 동명곡은 `제목 (작곡가)` |
| `composer`, `dlcCode` | 작곡가, DLC 코드. songs.json 기준. 없으면 생략 |
| `button` | `4B` `5B` `6B` `8B` |
| `difficulty` | `NM` `HD` `MX` `SC` |
| `level`, `floor`, `floorName` | 레벨과 상수. 저장할 때 songs.json(최신 서열표) 값으로 적음. 없는 값은 생략 |
| `archiveBest` | V-ARCHIVE 최고기록 |
| `judge` | 판정 모드 차트: `HD` 하판, `MX` 맥저. 생략하거나 `null`이면 `NM`(노말) |
| `order` | 사용자 지정 순서. 작을수록 위 |
| `createdAt` | 채보를 넣은 시각 |

#### Play Fields

| Field | Description |
|:--|:--|
| `id` | 플레이 식별자 |
| `chartId` | 연결된 채보의 `id` |
| `at` | 플레이 시각 |
| `score` | 정확도 |
| `status` | `미갱신` 또는 `성공` |
| `source` | `manual`, `log` (이전 버전의 `live`도 그대로 읽음) |
| `maxCombo` | Max Combo일 때만 존재 |
| `judge` | 판정 모드: `HD` 하판, `MX` 맥저. 생략하거나 `null`이면 `NM`(노말). 채보의 `judge`와 같음 |

`0.00%` 플레이는 저장하지 않습니다.

<details>
<summary>Example JSON</summary>

곡 이름과 점수는 형식을 보여 주는 가짜 값입니다.

```json
{
  "version": 2,
  "updatedAt": "2026-11-25T00:00:00.000Z",
  "nickname": "player",
  "suppressedKeys": ["4B|SC|Example|99.50|12:00:00"],
  "charts": [
    {
      "id": "rf:4B|SC|Example",
      "titleId": 1,
      "title": "Example",
      "composer": "Composer",
      "dlcCode": "T1",
      "button": "4B",
      "difficulty": "SC",
      "level": 10,
      "floor": 102,
      "floorName": "10.2",
      "order": 0,
      "archiveBest": 99.5,
      "createdAt": "2026-11-25T00:00:00.000Z"
    }
  ],
  "plays": [
    {
      "id": "play-1",
      "chartId": "rf:4B|SC|Example",
      "at": "2026-11-25T03:00:00.000Z",
      "score": 99.1,
      "status": "미갱신",
      "source": "manual"
    },
    {
      "id": "play-2",
      "chartId": "rf:4B|SC|Example",
      "at": "2026-11-25T03:10:00.000Z",
      "score": 100,
      "maxCombo": true,
      "status": "성공",
      "source": "log"
    }
  ]
}
```

</details>

> **Note:** `drillMax.json`은 V-ARCHIVE에 가져가 기록을 복원하는 형식이 아닙니다. 플레이 시각은 DrillMAX에서만 관리합니다.

⚠️ **Privacy Notice** — 기록 파일과 `api-data`에는 V-ARCHIVE 닉네임과 곡별 점수가 들어 있고, 앱 설정에는 API 토큰과 `account.txt` 인증이 저장됩니다. 파일을 공유하거나 Git 저장소에 올리기 전에 확인해 주세요.

---

## 🛠️ Development

### Requirements

| Dependency | Version |
|:--|:--|
| Node.js | 20+ |
| Rust | Stable |
| MSVC Build Tools | Required |
| WebView2 | Required |

### Commands

```bash
npm install

# 앱 실행 (화면 + Rust: 화면 인식, 로컬 서버)
npm run dev:app

# 화면만 실행 (Insert 인식·V-ARCHIVE 중계 없음)
npm run dev

# 타입 검사 + 화면 빌드
npm run build

# Windows 설치본 빌드 → src-tauri/target/release/bundle/nsis/
npm run pack
```

### Project Layout

| Path | Description |
|:--|:--|
| `src/` | 화면 (React + TypeScript) |
| `src-tauri/src/` | Rust: 화면 인식(`recognize`, `capture`), 로컬 서버(`bridge`) |
| `app-data/ocr-models/` | OCR 모델, 제목 분류 모델 (설치본에 포함) |
| `app-data/hang2bot-data/` | 설치본 기본 행이봇 상수, 갱신 스크립트 `fetch_hang2bot.py` |
| `app-data/songs/` | 기본 V-ARCHIVE 곡 목록(`songs.json`), 신곡(`upcoming.json`), 동명곡 BPM(`ambiguous-titles.json`). 실행 파일 안에 들어갑니다 |
| `src/assets/fonts/` | 글꼴 Lato · Noto Sans CJK KR · Outfit(로고)과 라이선스 (SIL OFL 1.1) |
| `app-data/jackets/` | 곡 자켓 (`{곡 번호}.webp`) |
| `scripts/playlists/` | 행이봇 추천용 패턴 주제표 생성 |

앱은 `127.0.0.1:5174`에 로컬 서버를 띄워 V-ARCHIVE API(`/proxy`)와 행이봇 API(`/hang`)를 중계합니다. 웹뷰에서 바로 부를 수 없는 요청을 위한 것이며 PC 밖에서는 접속할 수 없습니다.

---

## 🐛 Bug Reports & Support

문제가 생기거나 개선 의견이 있으면 GitHub Issues에 남겨 주세요.

- 문제 재현 방법
- 화면 캡처 (인식 문제라면 그때의 게임 화면)
- DrillMAX 버전

👉 [Open an Issue](https://github.com/jinthek123/DrillMAX/issues)

---

## 📜 License & Credits

### License

본 저장소의 코드는 [GNU General Public License v3.0](./LICENSE)을 따릅니다.

DJMAX RESPECT V 및 V-ARCHIVE 관련 명칭과 에셋의 권리는 각 권리자에게 있습니다.

패턴 상수 데이터는 [행이봇 (Hang2bot)](https://hang2bot.vercel.app/), 곡 목록과 서열표는 [V-ARCHIVE](https://v-archive.net/)의 데이터를 사용합니다.

### Disclaimer

> **Unofficial Fan-made Tool**
>
> DrillMAX는 네오위즈와 무관하게 제작된 비공식 팬메이드 도구입니다.
>
> DJMAX RESPECT V 및 관련 상표·저작물의 권리는 (주)네오위즈에 있습니다.

### Special Thanks

- [V-ARCHIVE](https://v-archive.net/)
- [행이봇 (Hang2bot)](https://hang2bot.vercel.app/)

---

<p align="center">
  <strong>DrillMAX</strong>
  <br />
  <sub>Every play counts. Every 0.01% matters.</sub>
  <br /><br />
  <a href="https://github.com/jinthek123/DrillMAX/releases">Download</a>
  ·
  <a href="https://github.com/jinthek123/DrillMAX/issues">Feedback</a>
  ·
  <a href="./CHANGELOG.md">Changelog</a>
</p>
