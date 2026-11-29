"""행이봇(https://hang2bot.vercel.app/) 공개 데이터를 모두 받아 hang2bot_constant.json으로 저장한다.

- songs: 버튼별 상수표 (곡·패턴·상수·태그·설명 …)   GET /songs/{4,5,6,8}?page=&limit=
- latest_change_at: 가장 최근 변경 시각 (앱은 이 뒤의 변경만 받는다)   GET /change-events?page=&limit=
- notes: 관리자 노트 (전체 + 버튼별)                  GET /change-events/notes?button=
곡마다 앱 자켓 경로 title_jacket(jackets/{title_index}.webp)을 붙인다 (자켓 파일이 있을 때만).
로그인이 필요한 데이터는 받지 않는다. 요청 사이에 잠깐 쉰다.

    python -I fetch_hang2bot.py
"""
import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
OUT = HERE / "hang2bot_constant.json"
API = "https://djmax-bf8a54aa6ab0.herokuapp.com"
HEADERS = {"User-Agent": "DrillMAX", "Accept": "application/json"}
PAUSE = 0.5


def get(path: str):
    for attempt in range(3):
        try:
            req = urllib.request.Request(API + path, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40) as r:
                data = json.loads(r.read())
            time.sleep(PAUSE)
            return data
        except Exception as e:  # 네트워크 일시 오류
            print(f"  retry {attempt + 1} {path}: {e}")
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"failed: {path}")


def paged(path: str, key: str, limit: int):
    first = get(f"{path}{'&' if '?' in path else '?'}page=1&limit={limit}")
    items = list(first[key])
    page = 1
    while len(items) < first["total"]:
        page += 1
        nxt = get(f"{path}{'&' if '?' in path else '?'}page={page}&limit={limit}")
        if not nxt[key]:
            break
        items += nxt[key]
    return first["total"], items


JACKETS = HERE.parent / "jackets"


def add_jacket(row: dict) -> dict:
    index = row.get("title_index")
    if isinstance(index, int) and (JACKETS / f"{index}.webp").is_file():
        row["title_jacket"] = f"jackets/{index}.webp"
    return row


def main():
    songs = {}
    for button in (4, 5, 6, 8):
        total, rows = paged(f"/songs/{button}", "songs", 80)
        songs[f"{button}B"] = [add_jacket(r) for r in rows]
        print(f"songs {button}B: {len(rows)}/{total}")
    total, events = paged("/change-events", "events", 100)
    print(f"change_events: {len(events)}/{total}")
    notes = {}
    for button in ("all", "4B", "5B", "6B", "8B"):
        notes[button] = get(f"/change-events/notes?button={button}").get("notes", [])
        print(f"notes {button}: {len(notes[button])}")
    data = {
        "source": "https://hang2bot.vercel.app/",
        "api": API,
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "songs": songs,
        # 앱은 변경 기록 전체가 아니라 마지막 시각만 쓴다 (증분 갱신의 시작점). 앱 용량을 줄이려고 시각만 둔다.
        "latest_change_at": max((e.get("changed_at") or "" for e in events), default=""),
        "notes": notes,
    }
    # 앱에 그대로 들어가므로 공백 없이 저장한다
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("saved", OUT, f"{OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
