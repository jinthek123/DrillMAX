"""app-data/jackets/{id}.webp (V-ARCHIVE 곡 자켓)을 16×16 썸네일로 묶어 song_jackets.bin을 만든다.

곡마다: u16 id · u16 이름 길이 · 이름(UTF-8) · u16 작곡가 길이 · 작곡가(UTF-8) · 16×16×3 RGB.
동명곡도 곡마다 따로 들어가므로 자켓으로 작곡가까지 정할 수 있다 (버서스 결과 ROI9).
곡 목록(또는 songs/upcoming.json)이 바뀌면 `python -I assets/jackets/build_song_jackets.py` (src-tauri에서)로 다시 만든다.
"""
import json
import os
import struct

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
APP_DATA = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'app-data'))
THUMB = 16

songs = json.load(open(os.path.join(APP_DATA, 'songs', 'songs.json'), encoding='utf-8-sig'))
# V-ARCHIVE에 아직 없는 신곡 (임시 번호 9001~). 같은 제목이 곡 목록에 생기면 그쪽을 쓴다.
_upcoming = os.path.join(APP_DATA, 'songs', 'upcoming.json')
if os.path.isfile(_upcoming):
    _known = {s['name'].strip().lower() for s in songs}
    songs += [s for s in json.load(open(_upcoming, encoding='utf-8-sig'))['songs'] if s['name'].strip().lower() not in _known]
out = bytearray()
count = 0
for song in songs:
    path = os.path.join(APP_DATA, 'jackets', f"{song['title']}.webp")
    if not os.path.isfile(path):
        continue
    img = Image.open(path).convert('RGB').resize((THUMB, THUMB), Image.BILINEAR)
    name = song['name'].strip().encode('utf-8')
    composer = (song.get('composer') or '').strip().encode('utf-8')
    out += struct.pack('<HH', song['title'], len(name)) + name
    out += struct.pack('<H', len(composer)) + composer
    out += img.tobytes()
    count += 1
open(os.path.join(HERE, 'song_jackets.bin'), 'wb').write(out)
print(count, 'jackets', len(out), 'bytes')
