# 개발용 도구 (examples)

`cargo run --release --example <이름> -- <인자>`. 앱과 같은 인식 경로를 쓴다.

| 이름 | 하는 일 |
|---|---|
| `analyze_one` | 이미지 한 장 이상을 분석해 칸별 값·신뢰도·메모와 걸린 시간을 출력한다. `ANALYZE_JSON=<파일>`이면 마지막 보고서를 JSON으로도 저장한다. |
| `dev_page` | 앱 없이 로컬 브리지만 띄워 개발자 이미지 분석 페이지를 연다: `http://localhost:5174/dev/` (앱이 켜져 있으면 앱에서 같은 주소로 열린다). |

데이터 갱신 스크립트는 앱 저장소에 있다:
- 행이봇 상수 번들: `app-data/hang2bot-data/fetch_hang2bot.py`
- 패턴 주제표: `scripts/playlists/build_playlists.py` → `src/lib/data/patternThemes.json`

`assets/jackets/header_jackets.bin`(결과창 머리줄 자켓 대표)은 학습 데이터로 만든 고정 파일이다. 만든 도구와 원본 화면은 정리했다.
