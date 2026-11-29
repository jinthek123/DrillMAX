//! MAX COMBO 표시(아이콘·뱃지·왕관) 판별.

use super::*;

/// 분석 탭·디버그용 MAX COMBO Presence.
pub fn has_max_combo_presence(engine: &Engine, image: &RgbaImage) -> bool {
    has_max_combo_mark(engine, image)
}

/// Type1 선택창=작은 아이콘(밝기). Type2/4 결과창=뱃지 OCR (PP 리본·이펙트 밝기 오탐 방지).
pub(crate) fn has_max_combo_mark(engine: &Engine, image: &RgbaImage) -> bool {
    let (w, h) = image.dimensions();
    if w == 0 || h == 0 {
        return false;
    }
    // Type1 아이콘(~88×88)만 밝기. 그 외(넓은 Type2·큰 Type4 칸)는 OCR.
    if w <= 100 && h <= 100 {
        has_icon(image)
    } else {
        has_max_combo_badge(engine, image)
    }
}

pub(crate) fn has_max_combo_badge(engine: &Engine, image: &RgbaImage) -> bool {
    // 결과창 중앙 아트(왕관·흰 획)만으로 단정하면 비MC도 오탐 → OCR로 MAX/COMBO 확인.
    // PERFECT PLAY / BEST COMBO 만으로는 MC 아님.
    let boosted = upscale_rgba(image, 2);
    for img in [image, &boosted] {
        if let Some(text) = engine.general_text(img) {
            let compact: String = text
                .to_ascii_uppercase()
                .chars()
                .filter(|c| c.is_ascii_alphanumeric())
                .collect();
            if compact.contains("PERFECTPLAY") || compact.contains("BESTCOMBO") {
                continue;
            }
            if compact.contains("MAXCOMBO")
                || (compact.contains("COMBO") && compact.contains("MAX"))
            {
                return true;
            }
            // `MAX`만 보이면 왕관이 있을 때만 (중앙 장식 오탐 완화)
            if (compact.contains("MAX") || compact.contains("M4X") || compact.contains("MAO"))
                && compact.contains("COM")
                && has_yellow_crown(image)
            {
                return true;
            }
        }
    }
    false
}

pub(crate) fn has_yellow_crown(image: &RgbaImage) -> bool {
    let (w, h) = image.dimensions();
    if w < 8 || h < 8 {
        return false;
    }
    let y1 = (h as f64 * 0.45).round() as u32;
    let mut yellow = 0_u32;
    for y in 0..y1 {
        for x in 0..w {
            let p = image.get_pixel(x, y).0;
            if p[0] >= 160 && p[1] >= 120 && p[2] <= 110 && p[0] >= p[2].saturating_add(40) {
                yellow += 1;
            }
        }
    }
    let area = (w * y1.max(1)) as f64;
    yellow as f64 / area >= 0.01 && yellow >= 8
}
