//! 등록(Insert): 읽은 값으로 기록할지 정한다. 네 칸(제목·버튼·난이도·레이트)을 모두 읽어야 기록.

use super::*;

pub const NO_RECORD_MESSAGE: &str = "해당 패턴에 대한 기록이 없습니다";
pub const RANDOM_MESSAGE: &str = "RANDOM 선택 화면은 기록할 수 없습니다";
/// `제목 / 이름` 형식 결과창 (오른쪽에 DJ CLASS 없이 PLAY POINT·CLEAR POINT만). 정규 곡이 아니다.
pub(crate) const ROI3_WEAK_MESSAGE: &str = "Open Match 로비로 보이지만 칸을 다 읽지 못했습니다";
pub const NOT_REGULAR_RESULT_MESSAGE: &str = "정규 곡 결과창이 아닙니다 (제목 / 이름 형식)";
pub const CAPTURE_FAILED_MESSAGE: &str = "캡쳐에 실패했습니다";
/// Freestyle 선택/결과로 보기 어려운 화면(잡음·다른 창 등).
pub const UNRECOGNIZED_WINDOW_MESSAGE: &str = "인식할 수 없는 창입니다";

/// Rate가 0.00%면 플레이 기록이 없는 패턴이므로 저장하지 않는다.
pub(crate) fn has_record(rate_hundredths: Option<u32>) -> bool {
    rate_hundredths != Some(0)
}

/// 엉뚱한 화면·미지원 해상도 등, 기록에 쓸 신호가 부족하면 실패.
/// - 행이봇 제목 매칭 + (버튼|난이도|점수) 중 하나
/// - 또는 버튼+난이도+점수 (제목 OCR만 깨진 결과창)
/// 기록은 틀리면 안 되므로 네 칸(곡 목록 제목·버튼·난이도·레이트)을 모두 읽었을 때만 받는다.
/// 하나라도 못 읽으면(버튼 가림, 창 모드, 다른 화면 등) 기록하지 않는다.
pub(crate) fn recognition_failed(values: &Roi1Values) -> bool {
    let has_button = values.button.is_some();
    let has_diff = values.difficulty.is_some();
    // OCR 쓰레기 글자가 곡 목록에 억지로 붙는 경우(가려진 제목 등)를 막는다.
    let has_catalog_title = values.title_score.is_some_and(|s| s >= recognize::RECORD_MIN_TITLE_SCORE);
    let has_rate = values.rate.is_some();
    !(has_catalog_title && has_button && has_diff && has_rate)
}

#[derive(Debug)]
pub enum Outcome {
    Recognized(Roi1Values),
    NoRecord,
    RandomSelect,
    Failed,
}

pub(crate) fn finalize_values(values: Roi1Values) -> Outcome {
    if values
        .title
        .as_deref()
        .is_some_and(recognize::is_random_title)
    {
        return Outcome::RandomSelect;
    }
    if recognition_failed(&values) {
        return Outcome::Failed;
    }
    if !has_record(values.rate) {
        return Outcome::NoRecord;
    }
    Outcome::Recognized(values)
}

/// 화면 한 장을 ROI 1(Freestyle 선택)으로 읽는다. 디스크에는 쓰지 않는다.
pub fn process_roi1(engine: &Engine, screen: &RgbaImage) -> Result<Outcome, String> {
    let normalized = roi::normalize_screen(screen);
    let screen: &RgbaImage = &normalized;
    let frame = match roi::extract(screen, roi::ROI1) {
        Ok(frame) => frame,
        Err(roi::RoiError::UnsupportedAspect { .. }) => return Ok(Outcome::Failed),
    };
    Ok(finalize_values(recognize::read_roi1(
        engine,
        &frame,
        Some(screen),
    )))
}

/// 화면 한 장을 ROI 2(Freestyle 결과)로 읽는다.
pub fn process_roi2(engine: &Engine, screen: &RgbaImage) -> Result<Outcome, String> {
    let normalized = roi::normalize_screen(screen);
    let screen: &RgbaImage = &normalized;
    let frame = match roi::extract(screen, roi::ROI2) {
        Ok(frame) => frame,
        Err(roi::RoiError::UnsupportedAspect { .. }) => return Ok(Outcome::Failed),
    };
    Ok(finalize_values(recognize::read_roi2(
        engine,
        &frame,
        Some(screen),
    )))
}

/// Insert 등록. 분석(Home)과 같은 화면 판별(Type1~6)을 쓰고, 결과를 등록용 값으로 바꾼다.
pub fn process_capture(engine: &Engine, screen: &RgbaImage) -> Result<Outcome, String> {
    let normalized = roi::normalize_screen(screen);
    let screen: &RgbaImage = &normalized;
    let kind = classify_screen(engine, screen);
    if kind == ScreenKind::FreestyleResult && recognize::is_point_only_result(engine, screen) {
        return Ok(Outcome::Failed);
    }
    let values = if kind == ScreenKind::OpenMatchLobby {
        match analyze_roi3(engine, screen) {
            Ok(fields) => roi3_values(engine, &fields),
            Err(_) => return Ok(Outcome::Failed),
        }
    } else {
        let spec = kind.read_spec();
        let frame = match roi::extract(screen, spec.fields) {
            Ok(frame) => frame,
            Err(roi::RoiError::UnsupportedAspect { .. }) => return Ok(Outcome::Failed),
        };
        (spec.read)(engine, &frame, Some(screen))
    };
    Ok(finalize_values(values))
}

/// Type3(Open Match 로비) 분석 칸을 등록용 값으로 바꾼다.
pub(crate) fn roi3_values(engine: &Engine, fields: &[AnalyzeField]) -> Roi1Values {
    let value = |name: &str| {
        fields
            .iter()
            .find(|f| f.name == name)
            .and_then(|f| f.value.as_deref())
            .filter(|v| !v.is_empty() && *v != "(skipped)")
    };
    let rate = value("rate").and_then(recognize::parse_rate_debug);
    let title = value("title").map(|title| match value("composer") {
        Some(composer) => recognize::format_ambiguous_title(engine, title, composer),
        None => title.to_string(),
    });
    let max_combo = value("max_combo") == Some("yes");
    // 곡 목록에 있는 제목일 때만 점수를 넘긴다 (없으면 recognition_failed에서 거절).
    let title_score = title
        .as_deref()
        .filter(|t| recognize::is_catalog_title(engine, t))
        .and_then(|_| fields.iter().find(|f| f.name == "title").and_then(|f| f.confidence));
    Roi1Values {
        button: value("button").and_then(|b| b.trim_end_matches('B').parse().ok()),
        difficulty: value("difficulty").and_then(|d| {
            roi::DIFFICULTY_LABELS.iter().copied().find(|label| *label == d)
        }),
        title,
        title_ocr: None,
        title_score,
        rate,
        combo: rate.map(|r| roi::combo_mark(r, || max_combo)),
    }
}
