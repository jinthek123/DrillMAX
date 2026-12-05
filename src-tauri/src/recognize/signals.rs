//! 화면 유형을 가르는 신호: 헤더 글자, FREE MATCH F, 결과창 배치 등.

use super::*;

/// FREE MATCH 뱃지 왼쪽 흰 원 + 어두운 초록 F (OCR 없이 색·밝기만).
pub fn has_free_match_f(image: &RgbaImage) -> bool {
    let (w, h) = image.dimensions();
    if w < 8 || h < 8 {
        return false;
    }
    let x1 = ((w as f64) * FREE_MATCH_F_LEFT).round() as u32;
    let x1 = x1.clamp(1, w);
    let mut white = 0_u32;
    let mut green = 0_u32;
    let mut total = 0_u32;
    for y in 0..h {
        for x in 0..x1 {
            let p = image.get_pixel(x, y).0;
            let (r, g, b) = (p[0] as i16, p[1] as i16, p[2] as i16);
            let lum = 0.299 * r as f64 + 0.587 * g as f64 + 0.114 * b as f64;
            let min_c = r.min(g).min(b);
            let max_c = r.max(g).max(b);
            if min_c >= 175 && max_c - min_c <= 35 {
                white += 1;
            }
            if g >= 40 && g > r + 8 && g > b + 8 && lum < 140.0 {
                green += 1;
            }
            total += 1;
        }
    }
    if total == 0 {
        return false;
    }
    let inv = 1.0 / total as f64;
    white as f64 * inv >= FREE_MATCH_WHITE_MIN && green as f64 * inv >= FREE_MATCH_GREEN_MIN
}

/// 화면에서 ROI3 `free_match` 칸을 잘라 원형 F Presence로 Open Match(type3)인지 본다.
pub fn looks_like_free_match(screen: &RgbaImage) -> bool {
    let field = match roi::ROI3.iter().find(|f| f.name == "free_match") {
        Some(f) => f,
        None => return false,
    };
    let crop = roi::crop_ref(screen, field.rect);
    has_free_match_f(&crop)
}

pub fn read_roi1(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI1)
}

pub fn read_roi2(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI2)
}

pub fn read_roi4(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI4)
}

pub fn read_roi5(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI5)
}

pub fn read_roi6(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI6)
}

pub fn read_roi8(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI8)
}

pub fn read_roi8_c(engine: &Engine, frame: &RoiFrame, screen: Option<&RgbaImage>) -> Roi1Values {
    read_roi_fields(engine, frame, screen, COMPOSER_ROI8_C)
}

/// 라운드 결과(versus 인게임) 패널인지. 빨간 `ROUND N` 띠(색)를 먼저 보고, 맞을 때만 `ROUND` 글자를 OCR한다.
/// `left_panel`: 기어 C 화면처럼 패널이 왼쪽에 있으면 true.
/// 기어 C에서 곡이 막 끝난 화면(가운데에 MAX COMBO 등)은 띠가 비어 있어, 그때는 패널 아래 노란 `RATE` 표로 확인한다.
pub fn looks_like_round_result(engine: &Engine, screen: &RgbaImage, left_panel: bool) -> bool {
    let rect = if left_panel { roi::ROUND_HEADER_LEFT } else { roi::ROUND_HEADER_CENTER };
    if round_band_red_ratio(screen, rect) < ROUND_BAND_RED_MIN {
        return false;
    }
    header_contains(engine, screen, rect, "ROUND")
        || (left_panel && header_contains(engine, screen, roi::ROUND_RATE_LABEL_LEFT, "RATE"))
}

/// 판정 뱃지 색 비율 문턱. 뱃지가 있으면 0.2~0.5, 없으면 0이었다.
const JUDGEMENT_COLOR_MIN: f64 = 0.08;

/// 판정 뱃지: 빨간 바탕 `HARD JUDGEMENT` → HD, 보라 바탕 `MAX JUDGEMENT` → MX, 없으면 NM.
/// BGA가 빨갛거나 보라색으로 비칠 때가 있어, 색이 걸리면 글자도 읽어 확인한다 (색이 없으면 OCR 없음).
pub(crate) fn judgement_from_badge(engine: &Engine, crop: &RgbaImage) -> &'static str {
    let Some(by_color) = judgement_color(crop) else {
        return "NM";
    };
    // 원본 → 2배 순으로 읽는다. 둘 다 `HARD`·`MAX`·`JUDG*`가 안 보이면 뱃지가 아니라 BGA 색이다.
    first_at_scales(crop, &[1, 2], |image| {
        let text: String = engine
            .general_text(image)?
            .to_ascii_uppercase()
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect();
        if text.contains("HARD") {
            Some("HD")
        } else if text.contains("MAX") {
            Some("MX")
        } else if text.contains("JUDG") || text.contains("EMENT") {
            // 판정 글자는 보이는데 HARD/MAX만 깨졌으면 색을 따른다.
            Some(by_color)
        } else {
            None
        }
    })
    .unwrap_or("NM")
}

/// 판정 뱃지 색만 본 결과. 빨강·보라가 문턱 아래면 None.
fn judgement_color(crop: &RgbaImage) -> Option<&'static str> {
    let total = (crop.width() * crop.height()).max(1) as f64;
    let (mut red, mut purple) = (0_u32, 0_u32);
    for p in crop.pixels() {
        let (r, g, b) = (p[0] as f64 / 255.0, p[1] as f64 / 255.0, p[2] as f64 / 255.0);
        let max = r.max(g).max(b);
        let min = r.min(g).min(b);
        if max < 0.45 || max - min < 0.5 * max {
            continue; // 어둡거나 채도가 낮다
        }
        let d = max - min;
        let hue = if max == r {
            60.0 * (((g - b) / d).rem_euclid(6.0))
        } else if max == g {
            60.0 * ((b - r) / d + 2.0)
        } else {
            60.0 * ((r - g) / d + 4.0)
        };
        if !(15.0..330.0).contains(&hue) {
            red += 1;
        } else if (270.0..330.0).contains(&hue) {
            purple += 1;
        }
    }
    let (red, purple) = (red as f64 / total, purple as f64 / total);
    if red.max(purple) < JUDGEMENT_COLOR_MIN {
        None
    } else if red > purple {
        Some("HD")
    } else {
        Some("MX")
    }
}

/// Free Match 2인 결과창 Type6. 왼쪽 위에 `4B TUNES`처럼 버튼 헤더가 있다.
/// Freestyle 결과창의 `5 BUTTON TUNES`와 헷갈리지 않게 `BUTTON`이 있으면 제외한다.
/// 왼쪽 헤더가 마우스 커서 등에 가려지면 오른쪽 플레이어 헤더도 본다.
pub fn looks_like_type6(engine: &Engine, screen: &RgbaImage) -> bool {
    [roi::TWO_PLAYER_HEADER, roi::TWO_PLAYER_HEADER_RIGHT].into_iter().any(|rect| {
        engine
            .general_text(&roi::crop_ref(screen, rect))
            .as_deref()
            .is_some_and(looks_like_two_player_header)
    })
}


/// 칸 OCR을 영숫자 대문자만 남겨 `needle`이 들어 있는지 본다.
pub(crate) fn header_contains(engine: &Engine, screen: &RgbaImage, rect: Rect, needle: &str) -> bool {
    engine.general_text(&roi::crop_ref(screen, rect)).is_some_and(|t| {
        t.to_ascii_uppercase()
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect::<String>()
            .contains(needle)
    })
}

/// Freestyle 선곡 화면 왼쪽 위 `FREESTYLE` (ROI1 `if_freestyle`). 결과창·Open Match에는 없다.
pub fn has_freestyle_header(engine: &Engine, screen: &RgbaImage) -> bool {
    header_contains(engine, screen, roi::FREESTYLE_HEADER, "FREESTYLE")
}

/// `제목 / 이름` 형식 결과창(정규 곡이 아님 → not a case): 아래로 내려온 `PLAY POINT` 머리글로 알아본다.
pub fn is_point_only_result(engine: &Engine, screen: &RgbaImage) -> bool {
    header_contains(engine, screen, roi::PLAY_POINT_LOW_HEADER, "PLAY")
}

/// Open Match 로비 `FREE MATCH` 뱃지 글자 (ROI3 `free_match`).
/// 아래 줄 `MATCH`는 작아서 `FREEH`·`FREEE`처럼 읽히므로 `FREE`만 본다.
pub fn has_free_match_text(engine: &Engine, screen: &RgbaImage) -> bool {
    roi::ROI3
        .iter()
        .find(|f| f.name == "free_match")
        .is_some_and(|f| header_contains(engine, screen, f.rect, "FREE"))
}

/// Freestyle 결과창 왼쪽 위 `6 BUTTON TUNES`. Free Match 결과·로비에는 이 자리에 `BUTTON`이 없다.
/// 다른 유형 신호와 결과창 점수 신호가 함께 걸렸을 때 결과창으로 정하는 데 쓴다.
pub fn has_freestyle_button_header(engine: &Engine, screen: &RgbaImage) -> bool {
    let crop = roi::crop_ref(screen, roi::ROI2[0].rect);
    engine.general_text(&crop).is_some_and(|t| {
        t.to_ascii_uppercase()
            .chars()
            .filter(char::is_ascii_alphanumeric)
            .collect::<String>()
            .contains("BUTTON")
    })
}

pub(crate) fn looks_like_two_player_header(text: &str) -> bool {
    let compact: String = text
        .to_ascii_uppercase()
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .collect();
    if compact.contains("BUTTON") || !compact.contains("TUNE") {
        return false;
    }
    compact
        .as_bytes()
        .windows(2)
        // 저해상도에서 `8B`가 `BB`로 읽히는 경우가 있어 첫 글자 `B`도 받는다.
        .any(|w| matches!(w[0], b'4' | b'5' | b'6' | b'8' | b'B') && w[1] == b'B')
}

/// Open Match 멀티(3인+) 결과창 Type4. SCORE ROI가 점수처럼 읽히면 후보.
pub fn looks_like_type4(engine: &Engine, screen: &RgbaImage) -> bool {
    score_field_reads_score(engine, screen, roi::ROI4)
}

/// Free Match 결과창 Type5(내 기록이 오른쪽 대형 구역). 오른쪽 SCORE 칸이 점수처럼 읽히면 후보.
/// Type4·Type6에서는 이 자리가 비어 있거나 작은 구역 사이 여백이다.
pub fn looks_like_type5(engine: &Engine, screen: &RgbaImage) -> bool {
    score_field_reads_score(engine, screen, roi::ROI5)
}

/// Type4 헤더 작곡가 ROI (1920×1080).
pub fn composer_roi4() -> Rect {
    COMPOSER_ROI4
}
