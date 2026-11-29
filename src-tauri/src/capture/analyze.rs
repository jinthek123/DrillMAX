//! 분석(Home): 화면 한 장을 읽어 칸별 값·신뢰도 보고서를 만든다.

use super::*;

/// 임시 이미지 분석 탭용. 등록 큐에 넣지 않고 결과·신뢰도만 보낸다.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeField {
    pub name: String,
    pub value: Option<String>,
    /// 0.0~1.0. 제목은 fuzzy 점수, 나머지는 인식 성공 시 1.
    pub confidence: Option<f32>,
    pub note: Option<String>,
    /// 이 칸을 읽은 위치 (1920×1080 기준). 이미지 분석 탭에서 화면 위에 박스로 그린다.
    pub rect: Option<Rect>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeReport {
    pub ok: bool,
    pub message: Option<String>,
    /// `type1` ~ `type6` | `unknown`
    pub screen_type: String,
    pub width: u32,
    pub height: u32,
    pub captured_at: String,
    pub fields: Vec<AnalyzeField>,
}

pub(crate) fn analyze_field(
    name: &str,
    value: Option<String>,
    confidence: Option<f32>,
    note: Option<String>,
) -> AnalyzeField {
    AnalyzeField {
        name: name.to_string(),
        value,
        confidence,
        note,
        rect: None,
    }
}

pub(crate) fn present_conf(ok: bool) -> Option<f32> {
    ok.then_some(1.0)
}

pub(crate) fn values_to_fields(values: &Roi1Values) -> Vec<AnalyzeField> {
    let mut fields = Vec::new();
    fields.push(analyze_field(
        "button",
        values.button.map(|b| format!("{b}B")),
        present_conf(values.button.is_some()),
        None,
    ));
    fields.push(analyze_field(
        "difficulty",
        values.difficulty.map(str::to_string),
        present_conf(values.difficulty.is_some()),
        None,
    ));
    fields.push(analyze_field(
        "title",
        values.title.clone(),
        values.title_score.or_else(|| values.title.as_ref().map(|_| 0.5)),
        values.title_ocr.clone(),
    ));
    fields.push(analyze_field(
        "rate",
        values.rate.map(recognize::format_rate),
        present_conf(values.rate.is_some()),
        None,
    ));
    fields.push(analyze_field(
        "combo",
        values.combo.map(|c| match c {
            roi::ComboMark::PerfectPlay => "PP".to_string(),
            roi::ComboMark::MaxCombo => "MC".to_string(),
            roi::ComboMark::None => "NONE".to_string(),
        }),
        present_conf(values.combo.is_some()),
        None,
    ));
    fields
}

pub(crate) fn analyze_roi3(engine: &Engine, screen: &RgbaImage) -> Result<Vec<AnalyzeField>, String> {
    let frame = roi::extract(screen, roi::ROI3).map_err(|e| e.to_string())?;
    let mut fields = Vec::new();
    let mut title_for_composer: Option<String> = None;

    for crop in &frame.crops {
        match crop.field.name {
            "free_match" => {
                let hit = recognize::has_free_match_f(&crop.raw);
                fields.push(analyze_field(
                    "free_match",
                    Some(if hit { "yes" } else { "no" }.into()),
                    present_conf(hit),
                    Some("원형 F 색·밝기 Presence".into()),
                ));
            }
            "button" => {
                let raw = recognize::ocr_debug_text(engine, &crop.raw);
                let btn = raw.as_deref().and_then(recognize::parse_button_debug);
                fields.push(analyze_field(
                    "button",
                    btn.map(|b| format!("{b}B")),
                    present_conf(btn.is_some()),
                    raw,
                ));
            }
            "title" => {
                // 두 줄로 접히는 긴 제목은 OCR 대신 자켓으로 정한다.
                if let Some(title) = recognize::two_line_title_by_jacket(screen) {
                    title_for_composer = Some(title.to_string());
                    fields.push(analyze_field(
                        "title",
                        Some(title.to_string()),
                        Some(1.0),
                        Some("두 줄 제목 → 자켓 매칭".into()),
                    ));
                    continue;
                }
                // 학습한 제목 분류 모델이 확신하면 OCR을 건너뛴다.
                if let Some((title, p)) = recognize::roi3_title_by_model(engine, screen)
                    .filter(|(_, p)| *p >= recognize::TITLE_MODEL_MIN_PROB)
                {
                    title_for_composer = Some(title.clone());
                    fields.push(analyze_field(
                        "title",
                        Some(title),
                        Some(p),
                        Some(format!("제목 분류 모델 {:.1}%", p * 100.0)),
                    ));
                    continue;
                }
                let (title, ocr, score) =
                    recognize::read_title_debug(engine, &crop.raw, Some(screen));
                title_for_composer = title.clone();
                fields.push(analyze_field(
                    "title",
                    title,
                    score.or_else(|| ocr.as_ref().map(|_| 0.5)),
                    ocr,
                ));
            }
            "composer" => {
                let ambiguous = title_for_composer
                    .as_deref()
                    .is_some_and(|t| recognize::is_ambiguous_title(engine, t));
                if !ambiguous {
                    fields.push(analyze_field(
                        "composer",
                        Some("(skipped)".into()),
                        Some(1.0),
                        Some("ambiguous 아님 → OCR 생략".into()),
                    ));
                } else {
                    let matched = title_for_composer.as_deref().and_then(|t| {
                        recognize::match_composer_from_screen(
                            engine,
                            screen,
                            t,
                            recognize::composer_roi3(),
                        )
                    });
                    fields.push(analyze_field(
                        "composer",
                        matched.clone(),
                        present_conf(matched.is_some()),
                        Some("ambiguous → 작곡가 OCR".into()),
                    ));
                }
            }
            "difficulty" => {
                // Type3 SelectedSlot: 색 선택만 (칸 OCR 생략)
                let diff = recognize::selected_difficulty_slot(&crop.raw, roi::DIFFICULTY_LABELS);
                fields.push(analyze_field(
                    "difficulty",
                    diff.map(str::to_string),
                    present_conf(diff.is_some()),
                    Some("SelectedSlot 색 대비".into()),
                ));
            }
            "rate" => {
                // prepared 우선, 실패할 때만 raw
                let prep = crop.prepared.to_rgba8();
                let text_prep = recognize::ocr_debug_text(engine, &prep);
                let mut rate = text_prep.as_deref().and_then(recognize::parse_rate_debug);
                let mut note = text_prep.clone();
                if rate.is_none() {
                    let text_raw = recognize::ocr_debug_text(engine, &crop.raw);
                    rate = text_raw.as_deref().and_then(recognize::parse_rate_debug);
                    note = match (note, text_raw) {
                        (Some(p), Some(r)) => Some(format!("prep={p} | raw={r}")),
                        (None, r) => r,
                        (p, None) => p,
                    };
                }
                fields.push(analyze_field(
                    "rate",
                    rate.map(recognize::format_rate),
                    present_conf(rate.is_some()),
                    note,
                ));
            }
            "max_combo" => {
                let hit = recognize::has_max_combo_presence(engine, &crop.raw);
                fields.push(analyze_field(
                    "max_combo",
                    Some(if hit { "yes" } else { "no" }.into()),
                    // 뱃지가 없다는 것도 판정 결과다 (없음 = 신뢰도 0 이 아니다).
                    Some(1.0),
                    Some("MAX COMBO 뱃지 Presence".into()),
                ));
            }
            other => {
                fields.push(analyze_field(
                    other,
                    recognize::ocr_debug_text(engine, &crop.raw),
                    None,
                    None,
                ));
            }
        }
    }
    Ok(fields)
}

pub(crate) fn analyze_report(
    ok: bool,
    message: Option<String>,
    screen_type: impl Into<String>,
    width: u32,
    height: u32,
    captured_at: String,
    fields: Vec<AnalyzeField>,
) -> AnalyzeReport {
    AnalyzeReport {
        ok,
        message,
        screen_type: screen_type.into(),
        width,
        height,
        captured_at,
        fields,
    }
}

/// 미리보기 크기 (1920×1080의 1/3). 장당 수십 KB라 세션 기록에 여러 장 두어도 가볍다.
/// 칸마다 읽은 위치를 붙인다 (개발자 페이지에서 화면 위에 박스로 그린다).
fn decorate_report(report: &mut AnalyzeReport) {
    for field in &mut report.fields {
        field.rect = roi::field_rect_for_type(&report.screen_type, &field.name);
    }
}

pub(crate) fn base64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (chunk[0] as u32) << 16
            | (*chunk.get(1).unwrap_or(&0) as u32) << 8
            | *chunk.get(2).unwrap_or(&0) as u32;
        out.push(TABLE[(n >> 18) as usize & 63] as char);
        out.push(TABLE[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { TABLE[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[n as usize & 63] as char } else { '=' });
    }
    out
}

pub fn process_analyze(engine: &Engine, screen: &RgbaImage) -> AnalyzeReport {
    let (width, height) = screen.dimensions();
    let captured_at = chrono::Local::now().to_rfc3339();
    if roi::detect_aspect(width, height).is_none() {
        return analyze_report(
            false,
            Some(format!("미지원 해상도 {width}×{height} (16:9만)")),
            "unknown",
            width,
            height,
            captured_at,
            Vec::new(),
        );
    }
    // 인식은 1920×1080 기준 크기에서 한다. 보고하는 width/height는 원래 화면 크기.
    let normalized = roi::normalize_screen(screen);
    let screen: &RgbaImage = &normalized;

    let report = |ok: bool, message: Option<String>, screen_type: &str, fields: Vec<AnalyzeField>| {
        let mut r = analyze_report(ok, message, screen_type, width, height, captured_at.clone(), fields);
        decorate_report(&mut r);
        r
    };

    let kind = classify_screen(engine, screen);
    if kind == ScreenKind::OpenMatchLobby {
        return match analyze_roi3(engine, screen) {
            // 등록(Insert)과 같은 기준: 네 칸을 모두 읽어야 성공.
            Ok(fields) => {
                let weak = recognition_failed(&roi3_values(engine, &fields));
                report(!weak, weak.then(|| ROI3_WEAK_MESSAGE.into()), "type3", fields)
            }
            Err(e) => report(false, Some(e), "type3", Vec::new()),
        };
    }
    let spec = kind.read_spec();
    // ROI2: `제목 / 이름` 형식(오른쪽 PLAY POINT·CLEAR POINT만, DJ CLASS 없음)은 정규 결과창이 아니다.
    if kind == ScreenKind::FreestyleResult && recognize::is_point_only_result(engine, screen) {
        return report(false, Some(NOT_REGULAR_RESULT_MESSAGE.into()), spec.screen_type, Vec::new());
    }
    let frame = match roi::extract(screen, spec.fields) {
        Ok(f) => f,
        // 선택창 경로는 화면 유형을 확정하지 못한 상태라 `unknown`으로 알린다.
        Err(e) => {
            let screen_type = if kind == ScreenKind::FreestyleSelect { "unknown" } else { spec.screen_type };
            return report(false, Some(e.to_string()), screen_type, Vec::new());
        }
    };
    let values = (spec.read)(engine, &frame, Some(screen));
    if kind == ScreenKind::FreestyleResult && values.title.as_deref().is_some_and(recognize::is_random_title) {
        return report(false, Some(RANDOM_MESSAGE.into()), spec.screen_type, values_to_fields(&values));
    }
    let weak = recognition_failed(&values);
    report(!weak, weak.then(|| spec.weak_message.into()), spec.screen_type, values_to_fields(&values))
}
