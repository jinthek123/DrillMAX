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
    let mut sum = 0_u64;
    for (p, q) in a.pixels().zip(b.pixels()) {
        for c in 0..3 {
            sum += (p[c] as i32 - q[c] as i32).unsigned_abs() as u64;
        }
    }
    sum as f64 / (a.width() * a.height() * 3) as f64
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

/// 결과창 머리줄 자켓(ROI2_JACKET) 곡별 대표 썸네일. `examples/build_header_jackets.rs`로 만든다.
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

/// 1920×1080 정규화된 결과창의 머리줄 자켓이 `title` 곡 대표와 가깝고, 다른 어느 곡보다도 가까우면 그 거리.
pub fn header_jacket_confirms(screen: &RgbaImage, title: &str) -> Option<f64> {
    let thumb = jacket_thumb(&roi::crop_ref(screen, roi::ROI2_JACKET));
    let mut mine = None;
    let mut other = f64::INFINITY;
    for (t, reference) in header_jacket_refs() {
        let d = jacket_diff(&thumb, reference);
        if t == title {
            mine = Some(d);
        } else {
            other = other.min(d);
        }
    }
    mine.filter(|&d| d <= HEADER_JACKET_MAX_DIFF && d < other)
}
