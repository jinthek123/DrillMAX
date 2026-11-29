"""djmax_gg_playlists.py → 앱용 패턴 주제 표 (DrillMAX-app/src/lib/data/patternThemes.json).

플레이리스트 이름에서 패턴 주제(드르륵, 동치, 폭타 …)를 뽑고, 같은 주제 플레이리스트는 하나로 합친다.
출력: { "4B": { "<정규화 제목>|<난이도>": ["주제", ...] }, ... }
제목 정규화는 앱(src/lib/patternThemes.ts)의 normalizeThemeTitle과 같아야 한다.

    python -I build_playlists.py
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from djmax_gg_playlists import PLAYLISTS  # noqa: E402

OUT = HERE.parent.parent / "src" / "lib" / "data" / "patternThemes.json"

# 플레이리스트 → 패턴 주제
THEME = {
    "XjjIETa-MtKQ": "변속",
    "o5PfQrve5x32": "고속 트릴",
    "Sohyhv1pLCUK": "드르륵",
    "btJ-jywmkXl-": "동치",
    "ZgQnEdxlbPpA": "동치",
    "unyia0ZA1G2h": "레이저",
    "3_-jKhbMoaC_": "청기백기",
    "voI-unuCmeSW": "레이저",
    "Lx4GN6rcyryW": "레이저",
    "5vuEyOpezmPz": "폭타",
    "w01MuYyvyIYi": "폭타",
    "oHvuyzoiKVRC": "폭타",
    "OIk0o_W1jKEt": "겹계·데님",
    "z0zzQmkvNgfu": "계단·드르륵",
    "fvtnAa5ELutn": "동치",
    "mio0qIVwg707": "폭타",
    "Oeqs5WYRAAjb": "한손 트릴",
    "ZxP7Zs51kzM8": "겹계·데님",
}


def norm(title: str) -> str:
    t = unicodedata.normalize("NFKC", title).replace("’", "'").replace("‘", "'").lower()
    return re.sub(r"\s+", " ", t).strip()


def main():
    table: dict[str, dict[str, list[str]]] = {}
    for p in PLAYLISTS:
        theme = THEME[p["id"]]
        for entry in p["songs"]:
            title, button, pattern, _level = entry.split("|")
            key = f"{norm(title)}|{pattern}"
            themes = table.setdefault(button, {}).setdefault(key, [])
            if theme not in themes:
                themes.append(theme)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(table, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    for button, rows in sorted(table.items()):
        counts: dict[str, int] = {}
        for themes in rows.values():
            for t in themes:
                counts[t] = counts.get(t, 0) + 1
        print(button, len(rows), "patterns", counts)
    print("saved", OUT)


if __name__ == "__main__":
    main()
