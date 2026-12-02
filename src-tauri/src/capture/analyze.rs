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
    if let Some(judgement) = values.judgement {
        fields.push(analyze_field(
            "judgement",
            Some(judgement.to_string()),
            Some(1.0),
            Some("판정 뱃지 색 (빨강 HARD · 보라 MAX · 없음 NORMAL)".into()),
        ));
    }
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

/// 버서스 최종 결과(ROI9): 라운드 줄마다 제목·BPM·버튼·난이도·자켓·두 사람 점수.
/// 내 점수(`rate_N`)는 GEAR L·C면 왼쪽, R이면 오른쪽 칸이고 상대 점수는 `rate_N_opp`.
/// 내 점수가 `-`(치지 않은 라운드)면 그 줄은 성과가 없다 (`result_N` = 없음, 다른 칸이 비어도 실패로 치지 않는다).
/// 기록할지는 Insert와 같은 `versus_round`로 정한다. 돌려주는 두 번째 값: 다 읽었으면 None, 아니면 실패 문구.
pub(crate) fn analyze_roi9(
    engine: &Engine,
    screen: &RgbaImage,
    layout: roi::Roi9Layout,
) -> (Vec<AnalyzeField>, Option<String>) {
    let right = current_gear() == Gear::Right;
    let side = if right { "오른쪽 (GEAR R)" } else { "왼쪽 (GEAR L·C)" };
    let other_side = if right { "왼쪽" } else { "오른쪽" };
    let mut fields = Vec::new();
    let mut missing: Vec<String> = Vec::new();
    let mut with_rect = |mut f: AnalyzeField, rect: Rect| {
        f.rect = Some(rect);
        fields.push(f);
    };
    // 티어: DIAMOND I · MASTER · GRAND MASTER면 하드 판정 매치. 못 읽으면 판정을 정할 수 없다.
    let (tier, tier_cards) = recognize::read_versus_tier(engine, screen, layout);
    let hard = tier.map(recognize::VersusTier::plays_hard_judgement);
    let hard_source = match tier {
        Some(t) => format!("티어 {} → {} 매치", t.label(), if t.plays_hard_judgement() { "하판" } else { "노말" }),
        None => "티어 못 읽음 → 판정 못 정함".to_string(),
    };
    for (i, card) in tier_cards.iter().enumerate() {
        let numeral = match card.numeral {
            Some(0) => "단계 없음".to_string(),
            Some(d) => format!("단계 {d}"),
            None => "글자 못 찾음".to_string(),
        };
        let ocr = if card.shared {
            "다른 카드와 글자 모양이 같아 OCR 생략".to_string()
        } else {
            format!("OCR {}", card.ocr.as_deref().unwrap_or("없음"))
        };
        with_rect(
            analyze_field(
                &format!("tier_{}", i + 1),
                card.tier.map(|t| t.label()),
                present_conf(card.tier.is_some()),
                Some(format!("{hard_source} · 글자 모양 {numeral} · {ocr}")),
            ),
            layout.tier_rect(i),
        );
    }
    for n in 0..roi::ROI9_ROWS {
        let rect = roi::roi9_row(layout, n);
        let row = recognize::read_versus_row(engine, screen, layout, n, recognize::VersusRead::Report);
        let k = n + 1;
        if !row.present {
            with_rect(
                analyze_field(&format!("round_{k}"), None, None, Some("ROUND 띠 없음 → 이 줄 건너뜀".into())),
                rect.header,
            );
            continue;
        }
        with_rect(
            analyze_field(&format!("round_{k}"), row.header_text.clone(), Some(1.0), Some("ROUND 띠".into())),
            rect.header,
        );
        with_rect(
            analyze_field(
                &format!("title_{k}"),
                row.title.clone(),
                row.title_score.or_else(|| row.title.as_ref().map(|_| 0.5)),
                row.title_ocr.clone(),
            ),
            rect.title,
        );
        let jacket_note = match row.jacket {
            Some((_, c, d, second)) if row.jacket_used => {
                format!("제목 확인에 씀 · 작곡가 {c} (차 {d:.1} · 다른 곡 {second:.1})")
            }
            Some((_, c, d, second))
                if d <= recognize::VERSUS_JACKET_MAX_DIFF && second - d >= recognize::VERSUS_JACKET_MARGIN =>
            {
                format!("가장 가까운 곡 · 작곡가 {c} (차 {d:.1} · 다른 곡 {second:.1}) · 제목과 다름")
            }
            Some((_, c, d, second)) => format!(
                "문턱 밖 · 작곡가 {c} (차 {d:.1} · 다른 곡 {second:.1}, 문턱 {} · 간격 {})",
                recognize::VERSUS_JACKET_MAX_DIFF,
                recognize::VERSUS_JACKET_MARGIN
            ),
            None => "곡별 자켓 없음".into(),
        };
        with_rect(
            analyze_field(
                &format!("jacket_{k}"),
                row.jacket.map(|(t, _, _, _)| t.to_string()),
                row.jacket_used.then_some(1.0),
                Some(jacket_note),
            ),
            rect.jacket,
        );
        if let Some(note) = &row.composer_note {
            with_rect(
                analyze_field(
                    &format!("composer_{k}"),
                    row.title.clone(),
                    present_conf(!note.contains("보류") && !note.contains("못 정함")),
                    Some(note.clone()),
                ),
                rect.title,
            );
        }
        with_rect(
            analyze_field(
                &format!("bpm_{k}"),
                if row.bpm_checked { row.bpm.clone() } else { Some("(skipped)".into()) },
                if row.bpm_checked { present_conf(row.bpm.is_some()) } else { Some(1.0) },
                Some(match (&row.bpm, &row.bpm_ocr) {
                    _ if !row.bpm_checked => "동명곡이 아님 → BPM OCR 생략".into(),
                    (Some(_), ocr) => format!("형식 맞음 · OCR {}", ocr.as_deref().unwrap_or("")),
                    (None, Some(ocr)) => format!("정수 BPM / 정수~정수 BPM 형식 아님 · OCR {ocr}"),
                    (None, None) => "OCR 결과 없음".into(),
                }),
            ),
            rect.bpm,
        );
        with_rect(
            analyze_field(
                &format!("button_{k}"),
                row.button.map(|b| format!("{b}B")),
                present_conf(row.button.is_some()),
                row.button_ocr.clone(),
            ),
            rect.button,
        );
        with_rect(
            analyze_field(
                &format!("difficulty_{k}"),
                row.difficulty.map(str::to_string),
                present_conf(row.difficulty.is_some()),
                None,
            ),
            rect.difficulty,
        );
        let (mine, mine_rect, other, other_rect) = if right {
            (&row.rate_r, rect.rate_r, &row.rate_l, rect.rate_l)
        } else {
            (&row.rate_l, rect.rate_l, &row.rate_r, rect.rate_r)
        };
        let score_field = |name: String, score: &recognize::VersusScore, who: String| match score {
            recognize::VersusScore::Score { score, rate } => analyze_field(
                &name,
                Some(format!("{} ({score})", recognize::format_rate(*rate))),
                Some(1.0),
                Some(who),
            ),
            recognize::VersusScore::Unplayed => {
                analyze_field(&name, Some("-".into()), Some(1.0), Some(format!("{who} · 치지 않은 라운드")))
            }
            recognize::VersusScore::Unread(text) => analyze_field(
                &name,
                None,
                None,
                Some(format!("{who} · 못 읽음{}", text.as_deref().map(|t| format!(" (OCR {t})")).unwrap_or_default())),
            ),
        };
        with_rect(score_field(format!("rate_{k}"), mine, format!("내 기록 · {side}")), mine_rect);
        with_rect(score_field(format!("rate_{k}_opp"), other, format!("상대 · {other_side}")), other_rect);

        // 판정: 화면에 판정 뱃지가 없어 티어 + 라운드로 정한다 (`versus_round_judgement`).
        let judgement = hard.map(|hard| recognize::versus_round_judgement(hard, k));
        let why = format!(
            "{hard_source} · {}",
            if k == roi::ROI9_ROWS { "마지막 라운드".to_string() } else { format!("{k}라운드") },
        );
        with_rect(
            analyze_field(
                &format!("judgement_{k}"),
                judgement.map(str::to_string),
                present_conf(judgement.is_some()),
                Some(format!("화면에 판정 뱃지 없음 → {why}")),
            ),
            rect.header,
        );
        // 성과: 내 점수가 있어야 있다. `-`면 이 줄은 성과 없음 (제목 등을 못 읽어도 실패가 아니다).
        let result = match mine {
            recognize::VersusScore::Score { .. } => {
                analyze_field(&format!("result_{k}"), Some("있음".into()), Some(1.0), Some("내 점수 있음".into()))
            }
            recognize::VersusScore::Unplayed => analyze_field(
                &format!("result_{k}"),
                Some("없음".into()),
                Some(1.0),
                Some("내 점수 없음 (-) → 성과 없음".into()),
            ),
            recognize::VersusScore::Unread(_) => {
                analyze_field(&format!("result_{k}"), None, None, Some("내 점수를 못 읽음".into()))
            }
        };
        with_rect(result, mine_rect);
        if let VersusRound::Failed(lost) = versus_round(&row, right, k, hard) {
            missing.push(format!("{k}줄 {}", lost.join("·")));
        }
    }
    let failed = (!missing.is_empty()).then(|| format!("못 읽은 칸: {}", missing.join(", ")));
    (fields, failed)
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
        // 자켓처럼 칸 목록에 없는 자리는 만들 때 넣어 둔 위치를 그대로 쓴다.
        if field.rect.is_none() {
            field.rect = roi::field_rect_for_type(&report.screen_type, &field.name);
        }
    }
}

/// 제목을 자켓으로 확인하는 화면이면 자켓 칸도 보고서에 넣는다 (개발자 페이지에서 읽은 자리를 박스로 그린다).
/// 라운드 결과(Type8)는 늘 자켓을 보고, 결과창 머리줄 자켓은 제목 확인에 썼을 때만 넣는다.
fn jacket_field(screen_type: &str, screen: &RgbaImage, values: &Roi1Values) -> Option<AnalyzeField> {
    let round = screen_type.starts_with("type8");
    let rect = if round {
        roi::field_rect_for_type(screen_type, "jacket")?
    } else if matches!(screen_type, "type2" | "type4" | "type5" | "type6" | "type7") {
        roi::ROI2_JACKET
    } else {
        return None;
    };
    let used = values.title_ocr.as_deref().is_some_and(|n| n.contains("자켓"));
    if !round && !used {
        return None;
    }
    let best = recognize::jacket_best_at(screen, rect);
    let mut field = analyze_field(
        "jacket",
        Some(best.map_or_else(|| "일치 없음".to_string(), |(t, _)| t.to_string())),
        used.then_some(1.0),
        Some(match best {
            Some((_, d)) if used => format!("제목 확인에 씀 (차 {d:.1})"),
            Some((_, d)) => format!("가장 가까운 곡 (차 {d:.1}) · 제목 확인에는 안 씀"),
            None => format!("문턱 {} 안에 곡 없음", recognize::HEADER_JACKET_MAX_DIFF),
        }),
    );
    field.rect = Some(rect);
    Some(field)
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
    if let ScreenKind::VersusResult(layout) = kind {
        let (fields, failed) = analyze_roi9(engine, screen, layout);
        return report(failed.is_none(), failed, layout.screen_type(), fields);
    }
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
    let mut fields = values_to_fields(&values);
    fields.extend(jacket_field(spec.screen_type, screen, &values));
    report(!weak, weak.then(|| spec.weak_message.into()), spec.screen_type, fields)
}
