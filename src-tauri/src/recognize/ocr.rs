//! OCR 호출과 결과 정리(부호 정리, 호출 수 통계).

use super::*;

/// 프로파일용: OCR 호출 수와 누적 시간(µs).
pub(crate) static OCR_CALLS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub(crate) static OCR_MICROS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

/// (호출 수, 누적 초)를 돌려주고 0으로 되돌린다.
pub fn take_ocr_stats() -> (u64, f64) {
    use std::sync::atomic::Ordering::Relaxed;
    (OCR_CALLS.swap(0, Relaxed), OCR_MICROS.swap(0, Relaxed) as f64 / 1e6)
}

pub(crate) fn read_text(predictor: &TextRecognitionPredictor, image: &RgbaImage) -> Option<String> {
    let started = std::time::Instant::now();
    let out = read_text_inner(predictor, image);
    OCR_CALLS.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    OCR_MICROS.fetch_add(started.elapsed().as_micros() as u64, std::sync::atomic::Ordering::Relaxed);
    out
}

pub(crate) fn read_text_inner(predictor: &TextRecognitionPredictor, image: &RgbaImage) -> Option<String> {
    // RGBA 전체 clone 없이 RGB 버퍼 1회 할당
    let rgb: image::RgbImage = image::buffer::ConvertBuffer::convert(image);
    let output = predictor.predict(vec![rgb]).ok()?;
    // scores는 0.0~1.0. 지금은 비어 있지 않은 문자열만 쓰고, 임계값은 두지 않는다.
    let text = output.texts.into_iter().next()?.trim().to_string();
    (!text.is_empty()).then_some(text)
}

pub(crate) fn clean_ocr(text: &str) -> String {
    let mapped: String = text
        .chars()
        .map(|c| match c {
            '∅' | 'ø' => 'Ø',
            '擊' => '撃', // 정체 → 일본 신자체(곡명 표기)
            c => c,
        })
        .collect();
    // ` + + +` → `+++` 후 DATAMOSH+++++++ → DATAMOSH++
    static SPACED_PLUS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s*\+\s*").unwrap());
    let plus_joined = SPACED_PLUS.replace_all(mapped.trim(), "+");
    collapse_plus_runs(plus_joined.trim()).trim().to_string()
}

pub(crate) fn collapse_plus_runs(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut plus = 0_usize;
    for c in text.chars() {
        if c == '+' {
            plus += 1;
            continue;
        }
        if plus > 0 {
            out.push_str(if plus >= 2 { "++" } else { "+" });
            plus = 0;
        }
        out.push(c);
    }
    if plus > 0 {
        out.push_str(if plus >= 2 { "++" } else { "+" });
    }
    out
}
