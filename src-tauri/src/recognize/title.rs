//! 제목 읽기: 분류 모델 → OCR(빠른 → 깊은) → 곡 목록 fuzzy, 동명곡 작곡가 구분.

use super::*;

/// 기록에 쓰는 제목의 최소 점수 (분류 모델 확률 또는 OCR fuzzy 점수). 이보다 낮으면 기록하지 않는다.
pub const RECORD_MIN_TITLE_SCORE: f32 = 0.80;

/// ROI3 제목 칸 분류 모델이 이 확률 이상이면 OCR 없이 그 제목을 쓴다.
/// 학습 때 label smoothing을 써서 정답도 0.88~0.97 정도로 나온다. 모르는 칸은 0.1 미만이었다.
pub const TITLE_MODEL_MIN_PROB: f32 = 0.80;

/// 긴 제목은 한 줄에 맞춰 작은 글씨로 줄어 OCR이 몇 글자씩 틀린다. 모델이 이만큼 확신하면 OCR은
/// 곡 목록 전체에서 그 곡에 가장 가깝기만 해도 확인으로 친다. 모르는 곡은 모델 확률이 0.1 미만이었다.
pub const TITLE_MODEL_SURE_PROB: f32 = 0.90;
/// 그때 OCR이 그 곡과 닮은 최소 정도, 다음으로 닮은 곡과 벌어져야 하는 최소 차.
pub const TITLE_OCR_CLOSEST_MIN: f32 = 0.50;
pub const TITLE_OCR_CLOSEST_MARGIN: f32 = 0.10;

/// 결과창(머리줄 자켓이 있는 화면)에서 모델 1순위가 이 확률 이상이고 자켓도 그 곡이면 받아들인다.
/// 모르는 제목 칸은 0.1 미만이었다. `덫`처럼 한 글자 제목은 0.6대로 나오고 OCR도 못 읽는다.
pub const TITLE_MODEL_JACKET_MIN_PROB: f32 = 0.40;
/// 모델+자켓 일치로 정한 제목의 점수 (기록 문턱 RECORD_MIN_TITLE_SCORE 이상).
pub const TITLE_MODEL_JACKET_SCORE: f32 = 0.90;

/// 1920×1080 기준 제목 칸 크롭을 분류 모델로 읽어, 문턱 이상일 때만 돌려준다.
pub(crate) fn title_by_model(engine: &Engine, crop: &RgbaImage) -> Option<(String, f32)> {
    let (title, p) = engine.title_cls.as_ref()?.classify(crop)?;
    (p >= TITLE_MODEL_MIN_PROB).then(|| (title.to_string(), p))
}

/// 이미 잘라 둔 제목 칸을 분류 모델로 읽는다. 검증용.
pub fn classify_title_crop(engine: &Engine, crop: &RgbaImage) -> Option<(String, f32)> {
    engine.title_cls.as_ref()?.classify(crop).map(|(t, p)| (t.to_string(), p))
}

/// Small+한국어 병합 후 행이봇 제목에 fuzzy 매칭한다.
/// 반환: (최종 제목, OCR 원문, 매칭 점수)
pub(crate) fn read_title(
    engine: &Engine,
    image: &RgbaImage,
    screen: Option<&RgbaImage>,
    composer_roi: Rect,
) -> (Option<String>, Option<String>, Option<f32>) {
    // 통합 제목 모델이 확신해도 증거 하나로는 받지 않는다. 모델은 모르는 곡(새 곡)도 아는 곡 중 하나로 답하므로
    // 자켓이나 OCR이 같은 곡이라고 할 때만 그 제목을 쓴다. 아니면 아래 OCR 길로 간다.
    if let Some((title, p)) = title_by_model(engine, image) {
        if let Some(how) = model_title_confirmed(engine, image, screen, composer_roi, &title, p) {
            let title = disambiguate_duplicate_title(engine, screen, title, composer_roi);
            return (Some(title), Some(format!("제목 분류 모델 {:.1}% + {how}", p * 100.0)), Some(p));
        }
    }
    // 결과창: 모델 1순위가 애매해도 머리줄 자켓이 같은 곡이면 그 제목 (증거 두 개).
    if let Some((screen, jacket)) = screen.zip(jacket_rect_for(composer_roi)) {
        if let Some((title, p)) = engine.title_cls.as_ref().and_then(|m| m.classify(image)) {
            if p >= TITLE_MODEL_JACKET_MIN_PROB && jacket_confirms_at(screen, jacket, title).is_some() {
                let title = disambiguate_duplicate_title(engine, Some(screen), title.to_string(), composer_roi);
                let note = format!("제목 분류 모델 {:.1}% + 자켓 일치", p * 100.0);
                return (Some(title), Some(note), Some(TITLE_MODEL_JACKET_SCORE));
            }
        }
    }
    // Open Match는 좌측 큰 제목 우선 + 조기 종료 (리스트 ROI 난타 금지).
    if composer_roi == COMPOSER_ROI3 {
        return read_title_type3(engine, image, screen, composer_roi);
    }
    let read = read_title_progressive(engine, image, screen, composer_roi, /*deep*/ true);
    // 라운드 결과(ROI8)는 패널 폭에서 제목 뒷글자가 잘린다. 자켓이 가리키는 곡의 앞부분과 OCR이 맞으면 그 곡.
    if let Some(rect) = roi8_jacket_rect(composer_roi) {
        if let Some(confirmed) = screen.and_then(|s| truncated_title_by_jacket(engine, s, rect, composer_roi, &read)) {
            return confirmed;
        }
    }
    read
}

/// 모델이 고른 제목을 두 번째 증거로 확인한다. 확인되면 무엇으로 확인했는지.
/// 1. 자켓이 있는 화면: 곡별 V-ARCHIVE 자켓(곡 목록 전곡)이 같은 곡이면 확인(OCR 없음).
///    자켓이 다른 곡을 가리키면 받지 않는다. 곡 목록에 없는 새 곡은 어느 자켓과도 멀어 여기서 정해지지 않는다.
/// 2. 자켓을 못 정하면(가려짐 · 자켓 없는 화면 · 새 곡) 빠른 OCR이 곡 목록에서 같은 곡에 붙어야 한다.
/// 3. OCR이 문턱에 못 미쳐도 모델이 확신하고(TITLE_MODEL_SURE_PROB) 모든 곡 중 그 곡에 가장 가까우면 확인.
///    여기서 확인이 안 되면 2배 · 3배 OCR까지 돌아 수백 ms가 더 든다.
fn model_title_confirmed(
    engine: &Engine,
    image: &RgbaImage,
    screen: Option<&RgbaImage>,
    composer_roi: Rect,
    title: &str,
    p: f32,
) -> Option<&'static str> {
    let base = strip_composer_suffix(engine, title);
    if let Some((screen, rect)) = screen.zip(jacket_rect_for(composer_roi)) {
        match song_jacket_best_at(screen, rect) {
            Some((by_jacket, _)) if by_jacket == base => return Some("자켓 일치"),
            Some(_) => return None,
            None => {}
        }
    }
    let read = read_title_ocr_fast(engine, image);
    if read
        .iter()
        .filter_map(|ocr| engine.catalog.fuzzy_match(ocr))
        .any(|hit| hit.score >= RECORD_MIN_TITLE_SCORE && strip_composer_suffix(engine, &hit.title) == base)
    {
        return Some("OCR 일치");
    }
    let closest = |ocr: &String| {
        engine
            .catalog
            .closest_to(ocr, base)
            .is_some_and(|(score, margin)| score >= TITLE_OCR_CLOSEST_MIN && margin >= TITLE_OCR_CLOSEST_MARGIN)
    };
    (p >= TITLE_MODEL_SURE_PROB && read.iter().any(closest)).then_some("OCR 근접")
}

/// 제목 칸 옆에 자켓이 있는 화면의 자켓 자리 (결과창 머리줄 · 라운드 결과 패널).
fn jacket_rect_for(composer_roi: Rect) -> Option<Rect> {
    if [COMPOSER_ROI2, COMPOSER_ROI4, COMPOSER_ROI5, COMPOSER_ROI6].contains(&composer_roi) {
        Some(roi::ROI2_JACKET)
    } else {
        roi8_jacket_rect(composer_roi)
    }
}

fn roi8_jacket_rect(composer_roi: Rect) -> Option<Rect> {
    let fields = if composer_roi == COMPOSER_ROI8 {
        roi::ROI8_L
    } else if composer_roi == COMPOSER_ROI8_C {
        roi::ROI8_C
    } else {
        return None;
    };
    fields.iter().find(|f| f.name == "jacket").map(|f| f.rect)
}

/// 비교용: 영숫자·한글만 남기고 소문자로.
pub(crate) fn title_key(text: &str) -> String {
    text.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}

/// 잘린(또는 약하게 읽힌) 제목 OCR이 자켓으로 고른 곡 제목의 앞부분인지.
/// 너무 짧은 조각(4글자 미만)은 우연히 맞을 수 있어 받지 않는다.
pub(crate) fn ocr_is_jacket_title_prefix(ocr: &str, jacket_title: &str) -> bool {
    let ocr_key = title_key(ocr);
    ocr_key.chars().count() >= 4 && title_key(jacket_title).starts_with(&ocr_key)
}

/// 잘린 제목 OCR이 자켓으로 고른 곡 제목의 앞부분이면 그 곡으로 정한다 (증거 두 개).
/// OCR이 이미 같은 곡이면 점수만 올린다. 둘이 어긋나면 None (OCR 결과 그대로).
fn truncated_title_by_jacket(
    engine: &Engine,
    screen: &RgbaImage,
    jacket: Rect,
    composer_roi: Rect,
    read: &(Option<String>, Option<String>, Option<f32>),
) -> Option<(Option<String>, Option<String>, Option<f32>)> {
    let (by_jacket, d) = jacket_best_at(screen, jacket)?;
    let note = |what: &str| Some(format!("{what} + 자켓 일치 (차 {d:.1})"));
    if read.0.as_deref() == Some(by_jacket) {
        let score = read.2.unwrap_or(0.0).max(TITLE_MODEL_JACKET_SCORE);
        return Some((read.0.clone(), note(read.1.as_deref().unwrap_or("OCR")), Some(score)));
    }
    let ocr = read.1.as_deref()?;
    if !ocr_is_jacket_title_prefix(ocr, by_jacket) {
        return None;
    }
    let title = disambiguate_duplicate_title(engine, Some(screen), by_jacket.to_string(), composer_roi);
    Some((Some(title), note(&format!("잘린 제목 '{ocr}'")), Some(TITLE_MODEL_JACKET_SCORE)))
}

/// Type3: 좌측 패널 → (부족할 때만) 리스트. OCR 횟수를 최소화한다.
pub(crate) fn read_title_type3(
    engine: &Engine,
    list_crop: &RgbaImage,
    screen: Option<&RgbaImage>,
    composer_roi: Rect,
) -> (Option<String>, Option<String>, Option<f32>) {
    let mut best_hit: Option<(String, crate::catalog::FuzzyHit)> = None;
    let mut raw_fallback: Vec<String> = Vec::new();
    // 빠른 OCR에서 글자(문자·숫자)가 하나라도 나왔는지
    let saw_letters = std::cell::Cell::new(false);

    let mut consider = |ocr: String, best: &mut Option<(String, crate::catalog::FuzzyHit)>| {
        if ocr.trim().is_empty() {
            return;
        }
        if ocr.chars().any(char::is_alphanumeric) {
            saw_letters.set(true);
        }
        raw_fallback.push(ocr.clone());
        let Some(hit) = engine.catalog.fuzzy_match(&ocr) else {
            return;
        };
        let take = match best {
            None => true,
            Some((prev_ocr, prev)) => {
                hit.score > prev.score + 1e-6
                    || ((hit.score - prev.score).abs() <= 1e-6
                        && title_ocr_quality(&ocr) > title_ocr_quality(prev_ocr))
            }
        };
        if take {
            *best = Some((ocr, hit));
        }
    };

    // 1) 좌측 큰 제목 raw → 충분하면 2×/리스트 생략
    if let Some(screen) = screen {
        let left = roi::crop_ref(screen, TITLE_LEFT_ROI3);
        for ocr in read_title_ocr_fast(engine, &left) {
            consider(ocr, &mut best_hit);
        }
        if best_hit.as_ref().map_or(true, |(_, h)| h.score < 0.95) {
            let left2 = upscale_rgba(&left, 2);
            for ocr in read_title_ocr_fast(engine, &left2) {
                consider(ocr, &mut best_hit);
            }
        }
    }

    // 2) 아직 약하면 리스트 raw만 (2×는 최후)
    if best_hit.as_ref().map_or(true, |(_, h)| h.score < 0.95) {
        for ocr in read_title_ocr_fast(engine, list_crop) {
            consider(ocr, &mut best_hit);
        }
    }
    if best_hit.as_ref().map_or(true, |(_, h)| h.score < 0.90) {
        let list2 = upscale_rgba(list_crop, 2);
        for ocr in read_title_ocr_fast(engine, &list2) {
            consider(ocr, &mut best_hit);
        }
    }

    if let Some((ocr, hit)) = best_hit {
        let title = disambiguate_duplicate_title(engine, screen, hit.title, composer_roi);
        return (Some(title), Some(ocr), Some(hit.score));
    }
    let Some(ocr) = pick_better_title_ocr(raw_fallback) else {
        return (None, None, None);
    };
    let title = disambiguate_duplicate_title(engine, screen, ocr.clone(), composer_roi);
    (Some(title), Some(ocr), None)
}

/// Type1/2: 원본 → 2× → (필요 시) 3×·밴드. 고점이면 즉시 중단.
pub(crate) fn read_title_progressive(
    engine: &Engine,
    image: &RgbaImage,
    screen: Option<&RgbaImage>,
    composer_roi: Rect,
    deep: bool,
) -> (Option<String>, Option<String>, Option<f32>) {
    let mut best_hit: Option<(String, crate::catalog::FuzzyHit)> = None;
    let mut raw_fallback: Vec<String> = Vec::new();
    // 빠른 OCR에서 글자(문자·숫자)가 하나라도 나왔는지
    let saw_letters = std::cell::Cell::new(false);

    let mut consider = |ocr: String, best: &mut Option<(String, crate::catalog::FuzzyHit)>| {
        if ocr.trim().is_empty() {
            return;
        }
        if ocr.chars().any(char::is_alphanumeric) {
            saw_letters.set(true);
        }
        raw_fallback.push(ocr.clone());
        let Some(hit) = engine.catalog.fuzzy_match(&ocr) else {
            return;
        };
        let take = match best {
            None => true,
            Some((prev_ocr, prev)) => {
                hit.score > prev.score + 1e-6
                    || ((hit.score - prev.score).abs() <= 1e-6
                        && title_ocr_quality(&ocr) > title_ocr_quality(prev_ocr))
            }
        };
        if take {
            *best = Some((ocr, hit));
        }
    };

    let boost2 = upscale_rgba(image, 2);
    for img in [image, &boost2] {
        for ocr in read_title_ocr_fast(engine, img) {
            consider(ocr, &mut best_hit);
        }
        if best_hit.as_ref().is_some_and(|(_, h)| h.score >= 0.95) {
            break;
        }
    }

    // 3× 변형 OCR은 한 번에 수백 ms가 든다. 이미 카탈로그에 0.85 이상 붙었으면 생략한다 (0.8s 목표).
    // 빠른 OCR이 글자 하나 없이 `·` `_` 같은 부호만 냈으면 제목 칸에 글자가 없는 화면(창 모드로 밀림 등)이라
    // 깊게 읽어도 기록할 제목이 나오지 않는다 → 생략해 거절을 빨리 낸다.
    if deep && saw_letters.get() && best_hit.as_ref().map_or(true, |(_, h)| h.score < 0.85) {
        let boost3 = upscale_rgba(image, 3);
        for ocr in read_title_ocr_variants(engine, &boost3) {
            consider(ocr, &mut best_hit);
        }
    }

    if let Some((ocr, hit)) = best_hit {
        let title = disambiguate_duplicate_title(engine, screen, hit.title, composer_roi);
        return (Some(title), Some(ocr), Some(hit.score));
    }
    let Some(ocr) = pick_better_title_ocr(raw_fallback) else {
        return (None, None, None);
    };
    let title = disambiguate_duplicate_title(engine, screen, ocr.clone(), composer_roi);
    (Some(title), Some(ocr), None)
}

/// 검사용: 제목 칸 한 장에서 앱이 곡 목록과 맞춰 보는 OCR 글자들 (원본 · 2배 · 3배 변형).
#[doc(hidden)]
pub fn title_ocr_candidates(engine: &Engine, image: &RgbaImage) -> Vec<String> {
    let mut out = read_title_ocr_fast(engine, image);
    out.extend(read_title_ocr_fast(engine, &upscale_rgba(image, 2)));
    out.extend(read_title_ocr_variants(engine, &upscale_rgba(image, 3)));
    out.sort();
    out.dedup();
    out
}

/// 빠른 제목 OCR: 한국어 우선 → fuzzy 충분하면 general 생략.
pub(crate) fn read_title_ocr_fast(engine: &Engine, image: &RgbaImage) -> Vec<String> {
    let mut out = Vec::new();
    let korean = engine.korean_text(image);
    if let Some(k) = korean.as_ref() {
        let t = k.trim();
        let hangul = t.chars().filter(|&c| is_hangul(c)).count();
        if (1..=4).contains(&hangul)
            && t.chars().all(|c| is_hangul(c) || c.is_whitespace())
        {
            out.push(t.to_string());
        }
        // 한글 제목이 카탈로그에 충분히 붙으면 영문 모델 스킵
        if hangul > 0
            && engine
                .catalog
                .fuzzy_match(t)
                .is_some_and(|h| h.score >= 0.95)
        {
            if !t.is_empty() && !out.iter().any(|x| x == t) {
                out.push(t.to_string());
            }
            return out;
        }
    }
    let general = engine.general_text(image);
    if let Some(g) = general.as_ref() {
        let t = g.trim();
        if !t.is_empty()
            && hangul_count(t) == 0
            && engine
                .catalog
                .fuzzy_match(t)
                .is_some_and(|h| h.score >= 0.95)
        {
            out.push(t.to_string());
            return out;
        }
    }
    if let Some(s) = merge_title(korean, general) {
        let t = s.trim();
        if !t.is_empty() && !out.iter().any(|x| x == t) {
            out.push(t.to_string());
        }
    }
    out
}

/// 2줄 밴드 포함 (Type1/2 저점일 때만).
pub(crate) fn read_title_ocr_variants(engine: &Engine, image: &RgbaImage) -> Vec<String> {
    let mut out = read_title_ocr_fast(engine, image);
    let Some((top, bot)) = split_title_bands(image) else {
        return out;
    };
    // 밴드는 모델 1종씩만 (한국어 우선, 비면 general)
    let top_s = engine
        .korean_text(&top)
        .or_else(|| engine.general_text(&top))
        .map(|s| s.trim().to_string());
    let bot_s = engine
        .korean_text(&bot)
        .or_else(|| engine.general_text(&bot))
        .map(|s| s.trim().to_string());
    match (top_s, bot_s) {
        (Some(a), Some(b)) if !a.is_empty() && !b.is_empty() => {
            out.push(format!("{a} {b}"));
            out.push(a);
        }
        (Some(a), _) if !a.is_empty() => out.push(a),
        (_, Some(b)) if !b.is_empty() => out.push(b),
        _ => {}
    }
    out
}

pub(crate) fn split_title_bands(image: &RgbaImage) -> Option<(RgbaImage, RgbaImage)> {
    let (w, h) = image.dimensions();
    // 한 줄짜리 짧은 박스는 분리하지 않는다.
    if h < 28 || w < 48 {
        return None;
    }
    let mid = h / 2;
    let overlap = 2_u32.min(mid);
    let top = image::imageops::crop_imm(image, 0, 0, w, mid + overlap).to_image();
    let bot_y = mid.saturating_sub(overlap);
    let bot = image::imageops::crop_imm(image, 0, bot_y, w, h - bot_y).to_image();
    Some((top, bot))
}

pub(crate) fn title_ocr_quality(s: &str) -> usize {
    hangul_count(s) * 20
        + cjk_count(s) * 20
        + usize::from(has_ascii_word(s)) * 8
        + s.chars()
            .filter(|c| c.is_alphanumeric() || is_cjk_ideograph(*c) || is_kana(*c))
            .count()
}

pub(crate) fn pick_better_title_ocr(candidates: Vec<String>) -> Option<String> {
    candidates.into_iter().max_by_key(|s| title_ocr_quality(s))
}

/// 동명곡: 자켓(있는 화면) → 작곡가 OCR 순으로 작곡가를 정해 `Title (Composer)` 붙인다.
pub(crate) fn disambiguate_duplicate_title(
    engine: &Engine,
    screen: Option<&RgbaImage>,
    title: String,
    composer_roi: Rect,
) -> String {
    let base = strip_composer_suffix(engine, &title);
    if !engine.catalog.is_ambiguous_title(base) {
        return title;
    }
    let Some(screen) = screen else {
        return base.to_string();
    };
    // 결과창 작곡가 줄은 배경이 비치는 흐린 회색 글자라 OCR이 자주 틀린다. 동명곡끼리 자켓은 전혀 다르다.
    let Some(composer) = jacket_rect_for(composer_roi)
        .and_then(|rect| composer_by_jacket(engine, screen, base, rect))
        .or_else(|| composer_from_screen(engine, screen, base, composer_roi))
    else {
        return base.to_string();
    };
    engine.catalog.format_ambiguous(base, &composer)
}

/// 동명곡 버전들의 자켓 중 `rect` 자리 자켓과 가장 가까운 곡의 작곡가.
/// 문턱 밖이거나 다른 버전과 충분히 벌어지지 않으면 None.
fn composer_by_jacket(engine: &Engine, screen: &RgbaImage, title: &str, rect: Rect) -> Option<String> {
    let thumb = jacket_thumb(&roi::crop_ref(screen, rect));
    // 즐겨찾기 별이 덮는 왼쪽 위는 뺀다.
    let covered = |x: u32, y: u32| x < JACKET_THUMB / 3 && y < JACKET_THUMB / 3;
    let key = title_key(title);
    let mut ranked: Vec<(String, f64)> = engine
        .catalog
        .ambiguous_versions(title)
        .into_iter()
        .filter_map(|(composer, _)| {
            let song = song_jacket_refs().iter().find(|s| {
                title_key(&s.title) == key && s.composer.trim().eq_ignore_ascii_case(composer.trim())
            })?;
            Some((composer, jacket_diff_except(&thumb, &song.thumb, covered)))
        })
        .collect();
    ranked.sort_by(|a, b| a.1.total_cmp(&b.1));
    match ranked.as_slice() {
        [(composer, d), (_, second), ..]
            if *d <= VERSUS_JACKET_MAX_DIFF && second - d >= VERSUS_JACKET_MARGIN =>
        {
            Some(composer.clone())
        }
        _ => None,
    }
}

pub(crate) fn strip_composer_suffix<'a>(engine: &Engine, title: &'a str) -> &'a str {
    title
        .rsplit_once(" (")
        .and_then(|(base, rest)| rest.ends_with(')').then_some(base.trim()))
        .filter(|base| engine.catalog.is_ambiguous_title(base))
        .unwrap_or(title.trim())
}

pub(crate) fn composer_from_screen(
    engine: &Engine,
    screen: &RgbaImage,
    title: &str,
    composer_roi: Rect,
) -> Option<String> {
    let crop = roi::crop_ref(screen, composer_roi);
    // 한글 작곡가(달의하루 등) + 영문. 제목/BPM 줄이 섞여도 catalog가 후보만 고른다.
    let general = engine.general_text(&crop);
    let korean = engine.korean_text(&crop);
    let text = match (korean, general) {
        (Some(k), Some(g)) if k != g => format!("{k}\n{g}"),
        (Some(k), _) => k,
        (None, Some(g)) => g,
        (None, None) => return None,
    };
    engine.catalog.match_composer(title, &text)
}

pub(crate) fn hangul_prefix_only(text: &str) -> Option<String> {
    let prefix: String = text
        .chars()
        .take_while(|&c| is_hangul(c) || matches!(c, ' ' | '\u{3000}'))
        .collect();
    let trimmed = prefix.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

/// Small 결과가 깨진 기호 투성이면 영문 부제로 쓰지 않는다.
pub(crate) fn looks_clean_latin_subtitle(text: &str) -> bool {
    let ascii_letters = text.chars().filter(|c| c.is_ascii_alphabetic()).count();
    let weird = text
        .chars()
        .filter(|c| {
            !c.is_ascii()
                && !is_hangul(*c)
                && !matches!(*c, '·' | '•' | '’' | '‘' | '“' | '”' | '–' | '—')
        })
        .count();
    ascii_letters >= 6 && weird <= 1
}

pub(crate) fn merge_title(korean: Option<String>, general: Option<String>) -> Option<String> {
    match (korean, general) {
        (Some(k), Some(g)) => {
            let kh = hangul_count(&k);
            let gh = hangul_count(&g);
            let kc = cjk_count(&k);
            let gc = cjk_count(&g);
            // 일본어 한자/가나 제목을 짧은 한글 잡음(`뼈` 등)이 덮지 못하게.
            // 한글이 충분히 있으면(카트라이더… 등) 한국어 쪽을 유지한다.
            if gc >= 2 && gc > kc && kh < 2 {
                return Some(g);
            }
            // 한국어 모델이 한글+영문을 이미 같이 읽었으면 그대로 쓴다.
            if kh > 0 && has_ascii_word(&k) {
                return Some(k);
            }
            // 짧은 한글(느낌/덫)은 정식 제목일 수 있음.
            // general이 한자·가나 제목일 때만 한글 잡음으로 보고 버리고,
            // LeeZu / Kang… 같은 라틴(작곡가 누수)에는 한글을 지킨다.
            if kh > 0 && kh <= 2 && !has_ascii_word(&k) {
                let g_kana = g.chars().filter(|&c| is_kana(c)).count();
                if gc >= 2 && (g_kana > 0 || gc >= kh + 2) {
                    return Some(g);
                }
            }
            if kh > gh {
                // 공성전 + 영문 부제처럼, Small이 깨끗한 라틴일 때만 접두 결합
                if gh == 0 && looks_clean_latin_subtitle(&g) {
                    if let Some(prefix) = hangul_prefix_only(&k) {
                        return Some(format!("{prefix} {}", g.trim()));
                    }
                }
                Some(k)
            } else if gh > 0 || gc > 0 || has_ascii_word(&g) {
                Some(g)
            } else if kh > 0 {
                Some(k)
            } else {
                Some(g)
            }
        }
        (Some(k), None) => Some(k),
        (None, g) => g,
    }
}
