//! 자켓 이미지로 곡을 정한다 (ROI3 두 줄 제목).

use super::*;

/// ROI3에서 제목이 두 줄로 접히는 곡. 제목 OCR 대신 자켓으로 구분한다.
/// 자켓은 ROI3_JACKET 크기로 앱과 같게 1920×1080 정규화 후 잘라 둔 것.
pub(crate) const TWO_LINE_JACKETS: &[(&str, &[u8])] = &[
    (
        "카트라이더, 크레이지아케이드, 버블파이터 Main theme ~CHUCK Remix~",
        include_bytes!("../../assets/jackets/chuck_remix.png"),
    ),
    (
        "Tekken Tag Tournament Piano Intro -Massive True Mix-",
        include_bytes!("../../assets/jackets/tekken_tag.png"),
    ),
];
/// 16×16 축소 후 RGB 평균 절대 차. 같은 곡은 ~1, 다른 곡은 40 이상이었다.
pub const JACKET_MATCH_MAX_DIFF: f64 = 15.0;
pub(crate) const JACKET_THUMB: u32 = 16;

pub fn jacket_thumb(image: &RgbaImage) -> RgbaImage {
    image::imageops::resize(image, JACKET_THUMB, JACKET_THUMB, image::imageops::FilterType::Triangle)
}

pub fn jacket_diff(a: &RgbaImage, b: &RgbaImage) -> f64 {
    jacket_diff_except(a, b, |_, _| false)
}

/// `a` 픽셀마다 `b`의 같은 자리와 RGB 평균 절대 차. `skip(x, y)`인 자리는 뺀다 (`b`는 `a`보다 크거나 같아야 한다).
pub(crate) fn jacket_diff_except(a: &RgbaImage, b: &RgbaImage, skip: impl Fn(u32, u32) -> bool) -> f64 {
    let (mut sum, mut n) = (0_u64, 0_u64);
    for (x, y, p) in a.enumerate_pixels() {
        if skip(x, y) {
            continue;
        }
        let q = b.get_pixel(x, y);
        for c in 0..3 {
            sum += (p[c] as i32 - q[c] as i32).unsigned_abs() as u64;
        }
        n += 3;
    }
    sum as f64 / n.max(1) as f64
}

pub(crate) fn two_line_jacket_thumbs() -> &'static [(&'static str, RgbaImage)] {
    static THUMBS: std::sync::OnceLock<Vec<(&'static str, RgbaImage)>> = std::sync::OnceLock::new();
    THUMBS.get_or_init(|| {
        TWO_LINE_JACKETS
            .iter()
            .filter_map(|(title, bytes)| {
                let img = image::load_from_memory(bytes).ok()?.to_rgba8();
                Some((*title, jacket_thumb(&img)))
            })
            .collect()
    })
}

/// 1920×1080 정규화된 ROI3 화면의 자켓이 두 줄 제목 곡이면 그 제목.
pub fn two_line_title_by_jacket(screen: &RgbaImage) -> Option<&'static str> {
    let thumb = jacket_thumb(&roi::crop_ref(screen, roi::ROI3_JACKET));
    two_line_jacket_thumbs()
        .iter()
        .map(|(title, reference)| (*title, jacket_diff(&thumb, reference)))
        .filter(|(_, d)| *d <= JACKET_MATCH_MAX_DIFF)
        .min_by(|a, b| a.1.total_cmp(&b.1))
        .map(|(title, _)| title)
}

/// 결과창 머리줄 자켓(ROI2_JACKET) 곡별 대표 썸네일. 신곡은 `examples/add_header_jackets.rs`로 더한다.
const HEADER_JACKETS: &[u8] = include_bytes!("../../assets/jackets/header_jackets.bin");
/// 머리줄 자켓이 모델 1순위 곡 대표와 이 이하로 가까워야 한다. 서로 다른 곡 대표끼리는 16.5 이상 떨어져 있었다.
pub const HEADER_JACKET_MAX_DIFF: f64 = 12.0;

fn header_jacket_refs() -> &'static [(String, RgbaImage)] {
    static REFS: std::sync::OnceLock<Vec<(String, RgbaImage)>> = std::sync::OnceLock::new();
    REFS.get_or_init(|| {
        let mut out = Vec::new();
        let mut b = HEADER_JACKETS;
        let px = (JACKET_THUMB * JACKET_THUMB * 3) as usize;
        while b.len() >= 2 {
            let n = u16::from_le_bytes([b[0], b[1]]) as usize;
            if b.len() < 2 + n + px {
                break;
            }
            let title = String::from_utf8_lossy(&b[2..2 + n]).into_owned();
            let rgb = &b[2 + n..2 + n + px];
            let img = RgbaImage::from_fn(JACKET_THUMB, JACKET_THUMB, |x, y| {
                let i = ((y * JACKET_THUMB + x) * 3) as usize;
                image::Rgba([rgb[i], rgb[i + 1], rgb[i + 2], 255])
            });
            out.push((title, img));
            b = &b[2 + n + px..];
        }
        out
    })
}

/// `rect` 자리 자켓이 `title` 곡 대표와 가깝고, 다른 어느 곡보다도 가까우면 그 거리.
pub fn jacket_confirms_at(screen: &RgbaImage, rect: Rect, title: &str) -> Option<f64> {
    jacket_best_at(screen, rect).filter(|&(best, _)| best == title).map(|(_, d)| d)
}

/// 곡별 자켓 썸네일 (V-ARCHIVE 자켓, 동명곡도 곡마다 따로). `assets/jackets/build_song_jackets.py`로 만든다.
const SONG_JACKETS: &[u8] = include_bytes!("../../assets/jackets/song_jackets.bin");

/// 곡별 자켓 하나: 제목, 작곡가, 16×16 썸네일.
pub struct SongJacket {
    pub title: String,
    pub composer: String,
    pub thumb: RgbaImage,
}

pub(crate) fn song_jacket_refs() -> &'static [SongJacket] {
    static REFS: std::sync::OnceLock<Vec<SongJacket>> = std::sync::OnceLock::new();
    REFS.get_or_init(|| {
        let mut out = Vec::new();
        let mut b = SONG_JACKETS;
        let px = (JACKET_THUMB * JACKET_THUMB * 3) as usize;
        let take_str = |b: &mut &[u8]| -> Option<String> {
            let n = u16::from_le_bytes([*b.first()?, *b.get(1)?]) as usize;
            let s = String::from_utf8_lossy(b.get(2..2 + n)?).into_owned();
            *b = &b[2 + n..];
            Some(s)
        };
        while b.len() >= 2 {
            b = &b[2..]; // 곡 id
            let (Some(title), Some(composer)) = (take_str(&mut b), take_str(&mut b)) else {
                break;
            };
            let Some(rgb) = b.get(..px) else {
                break;
            };
            let thumb = RgbaImage::from_fn(JACKET_THUMB, JACKET_THUMB, |x, y| {
                let i = ((y * JACKET_THUMB + x) * 3) as usize;
                image::Rgba([rgb[i], rgb[i + 1], rgb[i + 2], 255])
            });
            out.push(SongJacket { title, composer, thumb });
            b = &b[px..];
        }
        out
    })
}

/// 아래가 가려진 정사각형 자켓. `rect`는 보이는 부분(자켓 폭 전체 · 위쪽), `side`는 자켓 한 변.
/// 곡별 자켓도 같은 비율의 위쪽 줄만 비교한다. 오른쪽 위 BPM 글자가 덮는 자리는 비교에서 뺀다.
/// 곡별 (자켓, 거리)를 가까운 순으로 돌려준다. 문턱은 부르는 쪽이 본다.
/// 버서스 결과 화면 30장 남짓에서 맞는 곡은 5~11, 2위는 33 이상이었다.
pub fn jacket_rank_top_at(screen: &RgbaImage, rect: Rect, side: u32) -> Vec<(&'static SongJacket, f64)> {
    let rows = ((JACKET_THUMB as f64 * rect.height as f64 / side.max(1) as f64).round() as u32)
        .clamp(1, JACKET_THUMB);
    let thumb = image::imageops::resize(
        &roi::crop_ref(screen, rect),
        JACKET_THUMB,
        rows,
        image::imageops::FilterType::Triangle,
    );
    // BPM 글자: 썸네일 위 2줄의 오른쪽 절반
    let covered = |x: u32, y: u32| y < 2 && x >= JACKET_THUMB / 2;
    let mut ranked: Vec<(&'static SongJacket, f64)> = song_jacket_refs()
        .iter()
        .map(|song| (song, jacket_diff_except(&thumb, &song.thumb, covered)))
        .collect();
    ranked.sort_by(|a, b| a.1.total_cmp(&b.1));
    ranked
}

/// 화면 자켓(정사각형 전체)과 곡별 V-ARCHIVE 자켓의 최대 거리. 곡 목록 모든 곡이 들어 있다.
/// 샘플 결과창 머리줄·라운드 패널 자켓 12장에서 맞는 곡은 4.6~15.2, 2위는 29.5 이상이었다.
pub const SONG_JACKET_MAX_DIFF: f64 = 20.0;
/// 1위와 2위 거리 차 최소값 (같은 자켓을 쓰는 곡끼리 헷갈리지 않게).
pub const SONG_JACKET_MIN_MARGIN: f64 = 12.0;

/// `rect` 자리 정사각형 자켓과 가장 가까운 곡 이름 (곡별 V-ARCHIVE 자켓, 문턱·2위 차를 넘을 때만). (곡 이름, 거리)
pub fn song_jacket_best_at(screen: &RgbaImage, rect: Rect) -> Option<(&'static str, f64)> {
    let thumb = jacket_thumb(&roi::crop_ref(screen, rect));
    let (mut best, mut second): (Option<(&'static SongJacket, f64)>, f64) = (None, f64::INFINITY);
    for song in song_jacket_refs() {
        let d = jacket_diff(&thumb, &song.thumb);
        match best {
            Some((_, bd)) if d >= bd => second = second.min(d),
            _ => {
                if let Some((_, bd)) = best {
                    second = second.min(bd);
                }
                best = Some((song, d));
            }
        }
    }
    best.filter(|&(_, d)| d <= SONG_JACKET_MAX_DIFF && second - d >= SONG_JACKET_MIN_MARGIN)
        .map(|(song, d)| (song.title.as_str(), d))
}

/// `rect` 자리 자켓과 가장 가까운 곡 (문턱 안이고 2위와 겹치지 않을 때만). (제목, 거리)
pub fn jacket_best_at(screen: &RgbaImage, rect: Rect) -> Option<(&'static str, f64)> {
    let thumb = jacket_thumb(&roi::crop_ref(screen, rect));
    let mut best: Option<(&'static str, f64)> = None;
    let mut second = f64::INFINITY;
    for (t, reference) in header_jacket_refs() {
        let d = jacket_diff(&thumb, reference);
        match best {
            Some((_, bd)) if d >= bd => second = second.min(d),
            _ => {
                if let Some((_, bd)) = best {
                    second = second.min(bd);
                }
                best = Some((t.as_str(), d));
            }
        }
    }
    best.filter(|&(_, d)| d <= HEADER_JACKET_MAX_DIFF && d < second)
}
