//! 글자 종류 세기·크롭 비율·확대 같은 작은 도구.

use super::*;

pub(crate) fn is_hangul(c: char) -> bool {
    matches!(c, '\u{AC00}'..='\u{D7A3}' | '\u{3131}'..='\u{318E}')
}

pub(crate) fn hangul_count(text: &str) -> usize {
    text.chars().filter(|c| is_hangul(*c)).count()
}

pub(crate) fn is_cjk_ideograph(c: char) -> bool {
    matches!(c, '\u{4E00}'..='\u{9FFF}' | '\u{3400}'..='\u{4DBF}' | '\u{F900}'..='\u{FAFF}')
}

pub(crate) fn is_kana(c: char) -> bool {
    matches!(c, '\u{3040}'..='\u{30FF}' | '\u{31F0}'..='\u{31FF}')
}

/// 한자·가나 (일본어 제목 `脳天直撃` 등).
pub(crate) fn cjk_count(text: &str) -> usize {
    text.chars()
        .filter(|c| is_cjk_ideograph(*c) || is_kana(*c))
        .count()
}

/// RANDOM UI(곡 아님).
pub fn is_random_title(title: &str) -> bool {
    title.trim().eq_ignore_ascii_case("RANDOM")
}

pub(crate) fn left_fraction(image: &RgbaImage, fraction: f64) -> RgbaImage {
    let (w, h) = image.dimensions();
    let width = ((w as f64) * fraction).round().clamp(1.0, w as f64) as u32;
    image::imageops::crop_imm(image, 0, 0, width, h).to_image()
}

pub(crate) fn right_fraction(image: &RgbaImage, fraction: f64) -> RgbaImage {
    let (w, h) = image.dimensions();
    let width = ((w as f64) * fraction).round().clamp(1.0, w as f64) as u32;
    let x0 = w.saturating_sub(width);
    image::imageops::crop_imm(image, x0, 0, width, h).to_image()
}

pub(crate) fn has_ascii_word(text: &str) -> bool {
    text.split(|c: char| !c.is_ascii_alphabetic())
        .any(|w| w.len() >= 3)
}

pub(crate) fn upscale_rgba(image: &RgbaImage, scale: u32) -> RgbaImage {
    let (w, h) = image.dimensions();
    let scale = scale.max(1);
    image::imageops::resize(
        image,
        w.saturating_mul(scale).max(1),
        h.saturating_mul(scale).max(1),
        image::imageops::FilterType::CatmullRom,
    )
}
