//! ROI 칸 읽기: 버튼·레이트·점수·BREAK, 칸 묶음(`read_roi_fields`).

use super::*;

pub(crate) fn read_roi_fields(
    engine: &Engine,
    frame: &RoiFrame,
    screen: Option<&RgbaImage>,
    composer_roi: Rect,
) -> Roi1Values {
    let mut values = Roi1Values::default();
    let mut max_combo = None;
    // None=미판독, Some(n)=BREAK 수치
    let mut break_count: Option<u32> = None;
    for crop in &frame.crops {
        match crop.field.method {
            Method::OcrButton => {
                values.button = engine
                    .general_text(&crop.raw)
                    .as_deref()
                    .and_then(parse_button);
            }
            Method::OcrRate => {
                values.rate = read_rate(engine, crop);
            }
            Method::OcrScore => {
                values.rate = engine
                    .general_text(&crop.raw)
                    .as_deref()
                    .and_then(parse_score_digits);
            }
            Method::OcrTitle => {
                // composer 칸도 OcrTitle method를 쓰지만, 제목 필드를 덮으면 안 된다.
                // 작곡가는 ambiguous일 때 COMPOSER_ROI*로만 읽는다.
                if crop.field.name == "composer" {
                    continue;
                }
                let (title, ocr, score) = read_title(engine, &crop.raw, screen, composer_roi);
                values.title = title;
                values.title_ocr = ocr;
                values.title_score = score;
            }
            Method::OcrDifficulty => {
                values.difficulty = read_difficulty_badge(engine, &crop.raw);
            }
            Method::OcrBreak => {
                break_count = read_break_count(engine, &crop.raw);
            }
            Method::OcrBreakDigits => {
                break_count = read_break_digits(engine, &crop.raw);
            }
            Method::SelectedSlot { labels } => {
                values.difficulty = read_difficulty(engine, &crop.raw, labels);
            }
            Method::Presence => max_combo = Some(&crop.raw),
            // type3 판별은 `looks_like_free_match`에서 별도 처리.
            Method::FreeMatchF => {}
            Method::Judgement => values.judgement = Some(judgement_from_badge(engine, &crop.raw)),
            // 자켓은 제목 읽기에서 화면을 직접 자른다.
            Method::Jacket => {}
        }
        // 기록에 꼭 필요한 칸(버튼·난이도·레이트·제목)을 못 읽었으면 어차피 기록하지 않는다.
        // 나머지 칸 OCR을 건너뛰어 거절을 빨리 낸다 (다른 화면에서 OCR이 수십 번 돌던 문제).
        let missing = match crop.field.method {
            Method::OcrButton => values.button.is_none(),
            Method::OcrDifficulty | Method::SelectedSlot { .. } => values.difficulty.is_none(),
            Method::OcrRate | Method::OcrScore => values.rate.is_none(),
            Method::OcrTitle if crop.field.name != "composer" => {
                !values.title_score.is_some_and(|s| s >= RECORD_MIN_TITLE_SCORE)
            }
            _ => false,
        };
        if missing {
            break;
        }
    }
    let max_combo_present = max_combo.is_some_and(|img| has_max_combo_mark(engine, img));
    values.combo = values.rate.map(|rate| {
        // BREAK>0 이면 비MC (뱃지 OCR 오탐보다 수치 우선).
        // BREAK==0 또는 (미판독 + MAX COMBO 뱃지)면 MC.
        roi::combo_mark(rate, || match break_count {
            Some(0) => true,
            Some(_) => false,
            None => max_combo_present,
        })
    });
    values
}

pub(crate) fn parse_button(text: &str) -> Option<u8> {
    let first = text.chars().find(char::is_ascii_digit)?;
    matches!(first, '4' | '5' | '6' | '8').then(|| first as u8 - b'0')
}

pub(crate) fn read_rate(engine: &Engine, crop: &roi::RoiCrop) -> Option<u32> {
    // prepared 우선 (빨간 글씨). 성공하면 raw OCR 생략.
    let prepared = crop.prepared.to_rgba8();
    if let Some(v) = engine.general_text(&prepared).as_deref().and_then(parse_rate) {
        return Some(v);
    }
    engine.general_text(&crop.raw).as_deref().and_then(parse_rate)
}

pub(crate) fn parse_rate(text: &str) -> Option<u32> {
    // 넓은 크롭에 Record/Combo 잔상이 섞여도, 유효 rate 후보 중 최대값을 고른다.
    // (`0.00` 잡음보다 `100.00` / `99.56` 우선)
    static RATE: Lazy<Regex> =
        Lazy::new(|| Regex::new(r"(\d{1,3})[.,](\d{2})").unwrap());
    static RATE_FLAT: Lazy<Regex> =
        Lazy::new(|| Regex::new(r"(?i)\b100\s*00\s*%?").unwrap());
    let mut best: Option<u32> = None;
    for caps in RATE.captures_iter(text) {
        let Ok(whole) = caps[1].parse::<u32>() else {
            continue;
        };
        let Ok(frac) = caps[2].parse::<u32>() else {
            continue;
        };
    let value = whole * 100 + frac;
        if value <= 10_000 {
            best = Some(best.map_or(value, |p| p.max(value)));
        }
    }
    if best.is_none() && RATE_FLAT.is_match(text) {
        return Some(10_000);
    }
    // OCR이 `10000%`처럼 소수점 없이 읽을 때
    if best.is_none() {
        let digits: String = text.chars().filter(|c| c.is_ascii_digit()).collect();
        if digits == "10000" || digits.ends_with("10000") {
            return Some(10_000);
        }
    }
    best
}

/// 결과창 점수 `999740` → 99.97%(9997). `1000000` → 100.00%(PP).
pub(crate) fn parse_score_digits(text: &str) -> Option<u32> {
    let digits: String = text.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.is_empty() {
        return None;
    }
    let n: u64 = digits.parse().ok()?;
    if n >= 1_000_000 {
        return Some(10_000);
    }
    if digits.len() < 3 {
        return None;
    }
    let hundredths = (n / 100) as u32;
    (hundredths <= 10_000).then_some(hundredths)
}

/// BREAK 옆 수치: 항상 **0 또는 자연수(1,2,3…)**.
/// 라벨 OCR 깨짐(`BREAN` 등)은 무시하고, 오른쪽 수치에 해당하는 **마지막 연속 숫자**만 쓴다.
pub(crate) fn parse_break_value(text: &str) -> Option<u32> {
    // 예: "MAX 1 0" / "BREAK 22" → 마지막 덩어리 `0` / `22`
    let mut last = None;
    let mut cur = String::new();
    for c in text.chars() {
        if c.is_ascii_digit() {
            cur.push(c);
        } else if !cur.is_empty() {
            last = Some(std::mem::take(&mut cur));
        }
    }
    if !cur.is_empty() {
        last = Some(cur);
    }
    let digits = last?;
    let n: u32 = digits.parse().ok()?;
    // 비정상적으로 큰 값은 OCR 오인으로 폐기
    const MAX_BREAK: u32 = 9_999;
    (n <= MAX_BREAK).then_some(n)
}

pub(crate) fn crop_xy(image: &RgbaImage, x0: u32, y0: u32, width: u32, height: u32) -> RgbaImage {
    let (w, h) = image.dimensions();
    let x0 = x0.min(w.saturating_sub(1));
    let y0 = y0.min(h.saturating_sub(1));
    let width = width.max(1).min(w.saturating_sub(x0));
    let height = height.max(1).min(h.saturating_sub(y0));
    image::imageops::crop_imm(image, x0, y0, width, height).to_image()
}

/// 왼쪽=BREAK 라벨(고정), 오른쪽=수치.
/// 크롭에 MAX 1% 행이 섞일 수 있어 하단·우측을 여러 번 시도한다.
/// 공격적 전처리 OCR이 노이즈를 숫자로 오인할 수 있어 합의·빨간 0 링을 우선한다.
pub(crate) fn read_break_count(engine: &Engine, image: &RgbaImage) -> Option<u32> {
    let (w, h) = image.dimensions();
    if w == 0 || h == 0 {
        return None;
    }
    // Type4: 빨간 숫자만 위에 있고 아래는 BREAK 문구. 상단·전체도 후보에 넣는다.
    let mut candidates = Vec::new();
    for &(y_frac, h_frac) in &[
        (0.0, 0.55),
        (0.0, 0.70),
        (0.40, 0.60),
        (0.50, 0.50),
        (0.0, 1.0),
    ] {
        let y0 = ((h as f64) * y_frac).round() as u32;
        let hh = (((h as f64) * h_frac).round() as u32).max(1);
        let row = crop_xy(image, 0, y0, w, hh);
        for &x_frac in &[0.58_f64, 0.66, 0.74, 0.82] {
            let x0 = ((row.width() as f64) * x_frac).round() as u32;
            candidates.push(crop_xy(
                &row,
                x0,
                0,
                row.width().saturating_sub(x0),
                row.height(),
            ));
        }
    }
    let mut votes: Vec<(u32, bool)> = Vec::new(); // (value, from_plain_ocr)
    for crop in &candidates {
        if let Some((n, plain)) = ocr_break_digits(engine, crop) {
            votes.push((n, plain));
            // 일반 OCR이 같은 값을 두 번 읽으면 충분하다 (나머지 후보는 속도만 잡아먹는다).
            if plain && votes.iter().filter(|(m, p)| *p && *m == n).count() >= 2 {
                return Some(n);
            }
        }
    }
    // plain OCR 우선 (노이즈 오인 적음)
    let mut counts = std::collections::BTreeMap::<u32, u32>::new();
    let mut plain_counts = std::collections::BTreeMap::<u32, u32>::new();
    for (n, plain) in &votes {
        *counts.entry(*n).or_insert(0) += 1;
        if *plain {
            *plain_counts.entry(*n).or_insert(0) += 1;
        }
    }
    if let Some((&n, _)) = plain_counts.iter().max_by_key(|(_, c)| *c) {
        return Some(n);
    }
    // 부스트 OCR: 0은 2표, 그 외는 3표 (8/9 오인 완화)
    if let Some(n) = counts
        .iter()
        .filter(|(&n, &c)| c >= 3 || (c >= 2 && n == 0))
        .max_by_key(|(_, c)| *c)
        .map(|(&n, _)| n)
    {
        return Some(n);
    }
    // OCR 실패시에만 빨간 0 링 폴백 (BREAK 1/2 빨간 숫자를 0으로 우기지 않음)
    if votes.is_empty() && red_zero_blob(image) {
        return Some(0);
    }
    None
}

/// 숫자만 담긴 BREAK 칸(ROI2). 칸 전체를 읽고, 안 읽히면 빨간 `0` 링으로 폴백한다.
pub(crate) fn read_break_digits(engine: &Engine, image: &RgbaImage) -> Option<u32> {
    // BREAK 숫자는 빨간 글씨다. 결과창 연출의 노란·흰 빛줄기가 숫자 옆을 지나가면
    // 그대로 읽을 때 `0`이 `10`이 되므로, 빨간 잉크만 남긴 흑백 이미지를 먼저 읽는다.
    if let Some(n) = engine
        .general_text(&red_ink_mask(image))
        .as_deref()
        .and_then(parse_break_value)
    {
        return Some(n);
    }
    if let Some((n, _)) = ocr_break_digits(engine, image) {
        return Some(n);
    }
    red_zero_blob(image).then_some(0)
}

/// 빨간 글씨만 검정, 나머지는 흰색으로 만든 뒤 오른쪽 끝 숫자 덩어리만 남긴다.
/// 숫자는 오른쪽 정렬이고, 주황 빛줄기 잔상은 숫자 왼쪽에 떨어져 있다.
pub(crate) fn red_ink_mask(image: &RgbaImage) -> RgbaImage {
    const PAD: u32 = 8;
    const MAX_GAP: u32 = 6; // 두 자리 숫자 사이 간격보다 크고, 빛줄기와의 간격보다 작게
    let (w, h) = image.dimensions();
    let is_red = |p: &image::Rgba<u8>| {
        let (r, g, b) = (p[0] as i16, p[1] as i16, p[2] as i16);
        r >= 170 && g <= 120 && b <= 120 && r - g >= 100
    };
    let cols: Vec<u32> = (0..w)
        .filter(|&x| (0..h).filter(|&y| is_red(image.get_pixel(x, y))).count() >= 3)
        .collect();
    let (x0, x1) = match cols.last() {
        Some(&last) => {
            let mut start = last;
            for &c in cols.iter().rev() {
                if start - c > MAX_GAP {
                    break;
                }
                start = c;
            }
            (start.saturating_sub(2), (last + 3).min(w))
        }
        None => (0, w),
    };
    let mut out = RgbaImage::from_pixel(x1 - x0 + PAD * 2, h + PAD * 2, image::Rgba([255, 255, 255, 255]));
    for y in 0..h {
        for x in x0..x1 {
            if is_red(image.get_pixel(x, y)) {
                out.put_pixel(x - x0 + PAD, y + PAD, image::Rgba([0, 0, 0, 255]));
            }
        }
    }
    upscale_rgba(&out, 2)
}

/// (값, plain_ocr인가). plain=일반 OCR, false=적색 강조 부스트.
pub(crate) fn ocr_break_digits(engine: &Engine, image: &RgbaImage) -> Option<(u32, bool)> {
    if let Some(n) = engine
        .general_text(image)
        .as_deref()
        .and_then(parse_break_value)
    {
        return Some((n, true));
    }
    let (w, h) = image.dimensions();
    if w == 0 || h == 0 {
        return None;
    }
    // 빨간 BREAK 숫자: R 채널 강조 → 반전·확대
    let mut strong = RgbaImage::new(w, h);
    for (x, y, p) in image.enumerate_pixels() {
        let v = p[0].max(p[1]).max(p[2]);
        let red_boost = p[0].saturating_sub(p[1] / 2).saturating_sub(p[2] / 2);
        let v = v.max(red_boost);
        strong.put_pixel(x, y, image::Rgba([v, v, v, 255]));
    }
    image::imageops::invert(&mut strong);
    let scaled = upscale_rgba(&strong, 5);
    engine
        .general_text(&scaled)
        .as_deref()
        .and_then(parse_break_value)
        .map(|n| (n, false))
}

/// 우측 적색 픽셀이 `0` 링처럼 보이면 true (저대비 빨간 0 OCR 폴백).
pub(crate) fn red_zero_blob(image: &RgbaImage) -> bool {
    let (w, h) = image.dimensions();
    if w < 8 || h < 4 {
        return false;
    }
    let x0 = (w as f64 * 0.62).round() as u32;
    let mut red_px = 0_u32;
    let mut min_x = w;
    let mut max_x = 0_u32;
    let mut min_y = h;
    let mut max_y = 0_u32;
    for y in 0..h {
        for x in x0..w {
            let p = image.get_pixel(x, y).0;
            // 어두운 배경 위 빨간 잉크 (G·B보다 R이 뚜렷)
            if p[0] as i16 - p[1] as i16 >= 25 && p[0] as i16 - p[2] as i16 >= 25 && p[0] >= 60 {
                red_px += 1;
                min_x = min_x.min(x);
                max_x = max_x.max(x);
                min_y = min_y.min(y);
                max_y = max_y.max(y);
            }
        }
    }
    if red_px < 6 || red_px > 400 {
        return false;
    }
    let bw = max_x.saturating_sub(min_x).max(1);
    let bh = max_y.saturating_sub(min_y).max(1);
    // 0은 대략 정사각~세로로 긴 링. 가로로 너무 길면 라벨 잔상.
    bw <= bh.saturating_mul(2) && bh <= bw.saturating_mul(2) && bw >= 3 && bh >= 3
}

/// 결과창 점수 ROI에 점수처럼 보이는 숫자가 있으면 Type 2.
pub fn looks_like_result_screen(engine: &Engine, screen: &RgbaImage) -> bool {
    score_field_reads_score(engine, screen, roi::ROI2)
}

/// ROI의 SCORE 칸(`OcrScore`)이 점수 숫자처럼 읽히는지. 결과창 유형 판별 공통.
pub(crate) fn score_field_reads_score(engine: &Engine, screen: &RgbaImage, fields: &[roi::RoiField]) -> bool {
    let Some(field) = fields.iter().find(|f| matches!(f.method, Method::OcrScore)) else {
        return false;
    };
    engine
        .general_text(&roi::crop_ref(screen, field.rect))
        .as_deref()
        .is_some_and(looks_like_score_text)
}

/// 화면 유형 판별용: SCORE 칸 OCR이 정말 점수 숫자인지.
///
/// 결과창 SCORE는 5~7자리 숫자 한 덩어리다(`998655`, `1000000`, 아주 낮으면 `14240`).
/// 선곡 화면에서는 같은 자리에 곡 목록·콤보 수가 걸려 `113`, `201 VoidRover…`, `空 登401919`처럼
/// 짧은 숫자나 글자 섞인 문자열이 읽히므로, 5자리 이상 연속 숫자이면서 글자 대부분이 숫자일 때만 점수로 본다.
pub(crate) fn looks_like_score_text(text: &str) -> bool {
    let chars: Vec<char> = text
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ',' && *c != '.')
        .collect();
    if chars.is_empty() {
        return false;
    }
    let digits = chars.iter().filter(|c| c.is_ascii_digit()).count();
    let longest_run = text
        .split(|c: char| !c.is_ascii_digit() && c != ',')
        .map(|run| run.chars().filter(|c| c.is_ascii_digit()).count())
        .max()
        .unwrap_or(0);
    (5..=7).contains(&longest_run) && digits * 10 >= chars.len() * 8
}
