"""V-ARCHIVE에 신곡 번호가 생기면 임시 번호(9001~)를 진짜 번호로 바꾼다.

    python -I scripts/promote_upcoming.py            # 바꿀 곡만 보여 준다
    python -I scripts/promote_upcoming.py --apply    # 실제로 바꾼다

하는 일 (--apply):
- V-ARCHIVE songs.json을 받아 app-data/songs/songs.json으로 저장한다.
- upcoming.json의 곡 중 V-ARCHIVE 목록에 같은 제목이 생긴 곡은
  자켓 app-data/jackets/<임시>.webp → <진짜>.webp로 옮기고 upcoming.json에서 뺀다.
- 자켓 인식용 song_jackets.bin을 다시 만든다.

앱은 이미 깔린 사용자에게도 따로 맞춰 준다: 곡 목록에 같은 제목이 생기면 임시 곡을 빼고
기록(차트)의 곡 번호를 진짜 번호로 옮긴다. 이 스크립트는 다음 배포에 넣을 파일을 정리하는 용도.
"""
import json
import os
import subprocess
import sys
import unicodedata
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SONGS = os.path.join(ROOT, 'app-data', 'songs', 'songs.json')
UPCOMING = os.path.join(ROOT, 'app-data', 'songs', 'upcoming.json')
JACKETS = os.path.join(ROOT, 'app-data', 'jackets')
ARCHIVE_SONGS = 'https://v-archive.net/db/v2/songs.json'


def key(name: str) -> str:
    """앱의 normalizeSongKey와 같게 (+ 전각 문자는 반각으로)."""
    return ' '.join(unicodedata.normalize('NFKC', name).strip().lower().split())


def main() -> int:
    apply = '--apply' in sys.argv
    req = urllib.request.Request(ARCHIVE_SONGS, headers={'User-Agent': 'DrillMAX'})
    raw = urllib.request.urlopen(req, timeout=30).read().decode('utf-8-sig')
    archive = json.loads(raw)
    by_name = {}
    for song in archive:
        by_name.setdefault(key(song['name']), []).append(song)

    doc = json.load(open(UPCOMING, encoding='utf-8-sig'))
    keep, moved = [], []
    for song in doc['songs']:
        hits = by_name.get(key(song['name']), [])
        if len(hits) == 1:
            moved.append((song, hits[0]))
        else:
            keep.append(song)
            if len(hits) > 1:
                print(f"! 같은 제목이 여러 곡: {song['name']} → {[h['title'] for h in hits]} (직접 정해 주세요)")

    print(f"V-ARCHIVE 곡 {len(archive)}개, 마지막 번호 {max(s['title'] for s in archive)}")
    for temp, real in moved:
        print(f"  {temp['title']} → {real['title']}  {real['name']}")
    print(f"번호가 생긴 곡 {len(moved)}개, 아직 없는 곡 {len(keep)}개")
    for song in keep:
        print(f"  (대기) {song['title']}  {song['name']}")

    if not apply:
        print('\n바꾸려면 --apply를 붙여 다시 실행하세요.')
        return 0

    with open(SONGS, 'w', encoding='utf-8', newline='') as f:
        f.write(raw)
    for temp, real in moved:
        src = os.path.join(JACKETS, f"{temp['title']}.webp")
        dst = os.path.join(JACKETS, f"{real['title']}.webp")
        if os.path.isfile(dst):
            print(f"  자켓 {real['title']}.webp가 이미 있어 그대로 둡니다 (임시 {temp['title']}.webp는 남김)")
        elif os.path.isfile(src):
            os.replace(src, dst)
    doc['songs'] = keep
    with open(UPCOMING, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    subprocess.run(
        [sys.executable, '-I', os.path.join('assets', 'jackets', 'build_song_jackets.py')],
        cwd=os.path.join(ROOT, 'src-tauri'),
        check=True,
    )
    print('완료. 남은 임시 자켓(9001~)은 upcoming.json에 남은 곡 것입니다.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
