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
/// 버서스 결과(ROI9)인데 내 점수가 있는 라운드가 하나도 없다.
pub const VERSUS_NO_ROUND_MESSAGE: &str = "버서스 결과에서 내 기록이 있는 라운드가 없습니다";
/// 버서스 결과(ROI9)인데 내 기록이 있는 라운드를 하나도 다 읽지 못했다.
pub const VERSUS_FAILED_MESSAGE: &str = "버서스 결과 화면이지만 라운드를 읽지 못했습니다";

/// 게임 화면(버튼은 읽힘)인데 제목 글자가 곡 목록 어느 곡에도 붙지 않을 때. 보통 앱 곡 목록에 없는 새 곡이다.
pub fn unknown_title_message(ocr: &str) -> String {
    format!("곡 목록에서 '{ocr}'을(를) 찾지 못해 등록하지 않았습니다. 새 곡이면 '최신 서열표 상수 불러오기'로 곡 목록을 받은 뒤 다시 캡쳐해 주세요")
}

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
    !missing_fields(values).is_empty()
}

/// 기록에 꼭 필요한 네 칸 중 못 읽은 칸 이름.
pub(crate) fn missing_fields(values: &Roi1Values) -> Vec<&'static str> {
    let mut missing = Vec::new();
    // OCR 쓰레기 글자가 곡 목록에 억지로 붙는 경우(가려진 제목 등)를 막는다.
    if !values.title_score.is_some_and(|s| s >= recognize::RECORD_MIN_TITLE_SCORE) {
        missing.push("제목");
    }
    if values.button.is_none() {
        missing.push("버튼");
    }
    if values.difficulty.is_none() {
        missing.push("난이도");
    }
    if values.rate.is_none() {
        missing.push("레이트");
    }
    missing
}

#[derive(Debug)]
pub enum Outcome {
    Recognized(Roi1Values),
    /// 버서스 결과(ROI9): 내 점수가 있는 라운드마다 한 건. `failed`는 내 점수는 있는데 칸을 다 못 읽은 라운드 번호.
    Versus { records: Vec<Roi1Values>, failed: Vec<u32> },
    NoRecord,
    RandomSelect,
    /// 제목만 곡 목록에서 못 찾음 (새 곡일 수 있음). 제목 OCR 원문.
    UnknownTitle(String),
    Failed,
}

/// 버튼은 읽혔고(게임 화면) 제목 글자도 읽혔는데 곡 목록에 붙지 않았으면 그 글자.
/// 제목을 못 찾으면 뒤 칸은 읽지 않으므로 난이도·레이트는 보지 않는다.
fn unknown_title(values: &Roi1Values) -> Option<String> {
    if values.button.is_none() || values.title_score.is_some_and(|s| s >= recognize::RECORD_MIN_TITLE_SCORE) {
        return None;
    }
    let ocr = values.title_ocr.as_deref()?.trim();
    (ocr.chars().filter(|c| c.is_alphanumeric()).count() >= 3).then(|| ocr.to_string())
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
        return unknown_title(&values).map_or(Outcome::Failed, Outcome::UnknownTitle);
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
    process_capture_kind(engine, screen).1
}

/// `process_capture`와 같고, 판별한 화면 유형도 돌려준다 (회귀 샘플 폴더용). 화면 비율이 안 맞으면 유형 없음.
pub(crate) fn process_capture_kind(engine: &Engine, screen: &RgbaImage) -> (Option<ScreenKind>, Result<Outcome, String>) {
    let normalized = roi::normalize_screen(screen);
    let screen: &RgbaImage = &normalized;
    let kind = classify_screen(engine, screen);
    let outcome = (|| {
        if kind == ScreenKind::FreestyleResult && recognize::is_point_only_result(engine, screen) {
            return Ok(Outcome::Failed);
        }
        if let ScreenKind::VersusResult(layout) = kind {
            return Ok(versus_outcome(engine, screen, layout));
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
    })();
    (Some(kind), outcome)
}

/// 버서스 결과(ROI9) 등록: 내 점수(GEAR L·C 왼쪽, R 오른쪽)가 있는 라운드마다 기록 한 건.
/// - 내 점수가 `-`(치지 않음)인 라운드는 성과 없음 → 건너뛴다.
/// - 기록은 틀리면 안 되므로 네 칸(곡 목록 제목·버튼·난이도·레이트)을 다 읽은 라운드만 넣는다.
/// - 판정은 화면에 뱃지가 없어 내 티어(DIAMOND I · MASTER · GRAND MASTER면 하판 매치) + 라운드로 정한다.
///   그 밖의 티어이거나 티어를 못 읽으면 노말 매치로 본다 (티어를 못 읽어 결과 전체를 버리지 않게).
/// - 화면에 MAX COMBO 표시가 없어 콤보는 점수로만 정한다 (1,000,000이면 PP, 아니면 없음).
fn versus_outcome(engine: &Engine, screen: &RgbaImage, layout: roi::Roi9Layout) -> Outcome {
    let right = current_gear() == Gear::Right;
    let (hard, _, _) = recognize::versus_hard_match(engine, screen, layout);
    let mut records = Vec::new();
    let mut failed = Vec::new();
    for n in 0..roi::ROI9_ROWS {
        let row = recognize::read_versus_row(engine, screen, layout, n, recognize::VersusRead::Insert { right });
        match versus_round(&row, right, n + 1, hard) {
            VersusRound::Skip => {}
            VersusRound::Failed(_) => failed.push(n + 1),
            VersusRound::Record(values) => records.push(values),
        }
    }
    Outcome::Versus { records, failed }
}

/// 버서스 결과 한 라운드를 기록으로 쓸지. Insert 등록과 개발자 분석이 같은 판단을 쓴다.
pub(crate) enum VersusRound {
    /// 띠 없음 · 내 점수 `-`(치지 않음) · 레이트 0 → 성과 없음
    Skip,
    /// 내 점수는 있는데(또는 못 읽었는데) 기록에 필요한 칸을 다 못 읽음. 못 읽은 칸 이름.
    Failed(Vec<&'static str>),
    Record(Roi1Values),
}

/// `round`는 1부터. `right`: GEAR R이면 내 점수가 오른쪽.
/// `hard`: 하드 판정 매치인지 (티어가 DIAMOND I · MASTER · GRAND MASTER일 때만 true, 못 읽으면 false).
pub(crate) fn versus_round(row: &recognize::VersusRow, right: bool, round: u32, hard: bool) -> VersusRound {
    if !row.present {
        return VersusRound::Skip;
    }
    let rate = match if right { &row.rate_r } else { &row.rate_l } {
        recognize::VersusScore::Score { rate, .. } => Some(*rate),
        recognize::VersusScore::Unplayed => return VersusRound::Skip,
        recognize::VersusScore::Unread(_) => None,
    };
    let values = Roi1Values {
        button: row.button,
        difficulty: row.difficulty,
        title: row.title.clone(),
        title_ocr: row.title_ocr.clone(),
        title_score: row.title_score,
        rate,
        // 화면에 MAX COMBO 표시가 없어 점수로만 정한다 (1,000,000이면 PP)
        combo: rate.map(|r| roi::combo_mark(r, || false)),
        judge: Some(recognize::versus_round_judgement(hard, round)),
    };
    let missing = missing_fields(&values);
    if !missing.is_empty() {
        VersusRound::Failed(missing)
    } else if !has_record(values.rate) {
        VersusRound::Skip
    } else {
        VersusRound::Record(values)
    }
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
        // 곡 목록에서 못 찾은 제목은 OCR 원문을 남겨 '새 곡' 안내에 쓴다.
        title_ocr: title_score
            .is_none()
            .then(|| fields.iter().find(|f| f.name == "title").and_then(|f| f.note.clone()))
            .flatten(),
        title,
        title_score,
        rate,
        combo: rate.map(|r| roi::combo_mark(r, || max_combo)),
        judge: None,
    }
}
