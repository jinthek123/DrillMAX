//! 버서스 최종 결과(`RESULT`, ROI9): 라운드 3줄을 각각 읽는다.

use super::*;

/// `ROUND N` 빨간 띠 문턱: 칸 픽셀 중 이 비율 이상이 띠 빨강이어야 한다.
/// 라운드 결과(ROI8) 띠 0.9, RESULT 화면(ROI9) 줄 1 0.81~0.85, 다른 화면은 0.05 이하였다.
pub(crate) const ROUND_BAND_RED_MIN: f64 = 0.6;
/// 가려진 자켓(위쪽만)이 곡 자켓과 이 이하로 가깝고, 2위(다른 곡)와 `VERSUS_JACKET_MARGIN` 이상 벌어져야
/// 자켓으로 인정한다. 결과 화면 30장 남짓에서 맞는 곡 5~11, 2위 33 이상이었다.
pub const VERSUS_JACKET_MAX_DIFF: f64 = 20.0;
pub const VERSUS_JACKET_MARGIN: f64 = 10.0;

/// 칸 픽셀 중 `ROUND N` 띠 빨강 비율.
pub(crate) fn round_band_red_ratio(screen: &RgbaImage, rect: Rect) -> f64 {
    let crop = roi::crop_ref(screen, rect);
    let total = (crop.width() * crop.height()).max(1);
    let red = crop
        .pixels()
        .filter(|p| {
            let (r, g, b) = (p[0] as i16, p[1] as i16, p[2] as i16);
            r >= 170 && g <= 100 && b <= 120 && r - g >= 90
        })
        .count();
    red as f64 / total as f64
}

/// 버서스 결과(ROI9)인지, 어느 배치인지. 줄 1 `ROUND 1` 띠 색을 먼저 보고, 맞을 때만 `ROUND` 글자를 OCR한다.
/// RESULT(경기 끝) → 라운드 사이 화면 순으로 본다.
pub fn versus_result_layout(engine: &Engine, screen: &RgbaImage) -> Option<roi::Roi9Layout> {
    [roi::Roi9Layout::Result, roi::Roi9Layout::Between].into_iter().find(|&layout| {
        let rect = roi::roi9_row(layout, 0).header;
        round_band_red_ratio(screen, rect) >= ROUND_BAND_RED_MIN && header_contains(engine, screen, rect, "ROUND")
    })
}

/// 버서스 결과(ROI9) `round`번째 라운드(1부터)의 판정. 화면에 판정 뱃지가 없어 하판 설정으로 정한다.
/// 마지막 라운드(FINAL ROUND, 3줄)는 한 단계 높다:
/// 하판 꺼짐 → 1·2라운드 NORMAL, 마지막 HARD(하판). 하판 켜짐 → 1·2라운드 HARD(하판), 마지막 MAX(맥저).
pub fn versus_round_judgement(hard_judgement: bool, round: u32) -> &'static str {
    match (hard_judgement, round == roi::ROI9_ROWS) {
        (false, false) => "NORMAL",
        (false, true) | (true, false) => "HARD",
        (true, true) => "MAX",
    }
}

/// 한 사람의 점수 칸.
#[derive(Debug, Clone)]
pub enum VersusScore {
    /// 점수 (`976297`)와 정확도 × 100 (`9762`).
    Score { score: u32, rate: u32 },
    /// `-` (치지 않은 라운드).
    Unplayed,
    /// 못 읽음. OCR 원문.
    Unread(Option<String>),
}

impl Default for VersusScore {
    fn default() -> Self {
        Self::Unread(None)
    }
}

/// 한 줄을 얼마나 읽을지.
#[derive(Debug, Clone, Copy)]
pub enum VersusRead {
    /// Insert 등록: 내 점수(`right`면 오른쪽)를 먼저 읽고, 점수가 없는 줄은 나머지를 읽지 않는다.
    Insert { right: bool },
    /// 개발자 분석: 띠 글자·두 사람 점수까지 모두 읽는다.
    Report,
}

/// ROI9 한 줄을 읽은 값. `header_text`·`*_ocr`·작곡가 설명 등은 개발자 분석 보고에만 쓴다.
#[derive(Debug, Clone, Default)]
pub struct VersusRow {
    /// 이 줄에 `ROUND N` 띠가 있는지. 없으면 나머지는 비어 있다.
    pub present: bool,
    pub header_text: Option<String>,
    pub title: Option<String>,
    pub title_ocr: Option<String>,
    pub title_score: Option<f32>,
    /// 가장 가까운 곡 자켓 (제목, 작곡가, 거리, 2위 거리).
    pub jacket: Option<(&'static str, &'static str, f64, f64)>,
    /// 자켓이 제목을 정하거나 확인하는 데 쓰였는지.
    pub jacket_used: bool,
    /// 동명곡이면 작곡가를 어떻게 정했는지 (자켓 · BPM).
    pub composer_note: Option<String>,
    /// `188 BPM` 또는 `160~230 BPM`. 이 형식으로 읽힐 때만 값이 있다.
    pub bpm: Option<String>,
    /// BPM 칸 OCR 원문 (시도한 것들).
    pub bpm_ocr: Option<String>,
    /// BPM 칸을 읽었는지. 동명곡일 때만 읽는다 (작곡가 구분용, 그 외에는 OCR을 아낀다).
    pub bpm_checked: bool,
    pub button: Option<u8>,
    pub button_ocr: Option<String>,
    pub difficulty: Option<&'static str>,
    pub rate_l: VersusScore,
    pub rate_r: VersusScore,
}

/// ROI9 `n`번째 줄(0부터)을 읽는다. 화면은 1920×1080 정규화된 것.
pub fn read_versus_row(
    engine: &Engine,
    screen: &RgbaImage,
    layout: roi::Roi9Layout,
    n: u32,
    mode: VersusRead,
) -> VersusRow {
    let row = roi::roi9_row(layout, n);
    let mut out = VersusRow::default();
    if round_band_red_ratio(screen, row.header) < ROUND_BAND_RED_MIN {
        return out;
    }
    out.present = true;
    match mode {
        VersusRead::Insert { right } => {
            // 내 점수가 없으면(치지 않음·못 읽음) 이 줄은 기록하지 않으므로 나머지 OCR을 건너뛴다.
            let mine = read_versus_score(engine, screen, if right { row.rate_r } else { row.rate_l });
            let played = matches!(mine, VersusScore::Score { .. });
            if right {
                out.rate_r = mine;
            } else {
                out.rate_l = mine;
            }
            if !played {
                return out;
            }
        }
        VersusRead::Report => {
            out.header_text = engine.general_text(&roi::crop_ref(screen, row.header));
            out.rate_l = read_versus_score(engine, screen, row.rate_l);
            out.rate_r = read_versus_score(engine, screen, row.rate_r);
        }
    }

    // 제목: 흰 띠 위 검은 글자. 작곡가 줄이 없으므로 동명곡은 아래에서 자켓·BPM으로 정한다.
    let (title, ocr, score) = read_title(engine, &roi::crop_ref(screen, row.title), None, row.bpm);
    (out.title, out.title_ocr, out.title_score) = (title, ocr, score);

    let ranked = jacket_rank_top_at(screen, row.jacket, row.jacket_side);
    // 2위는 다른 제목 곡 중 가장 가까운 것 (동명곡 다른 버전은 아래에서 따로 본다).
    out.jacket = ranked.first().map(|&(best, d)| {
        let best_key = title_key(&best.title);
        let second = ranked
            .iter()
            .find(|(s, _)| title_key(&s.title) != best_key)
            .map_or(f64::INFINITY, |&(_, d2)| d2);
        (best.title.as_str(), best.composer.as_str(), d, second)
    });
    let jacket_ok = out
        .jacket
        .filter(|&(_, _, d, second)| d <= VERSUS_JACKET_MAX_DIFF && second - d >= VERSUS_JACKET_MARGIN)
        .map(|(t, _, d, _)| (t, d));
    if let Some((by_jacket, d)) = jacket_ok {
        let same = out.title.as_deref().is_some_and(|t| title_key(t) == title_key(by_jacket));
        if same {
            // 증거 두 개 (OCR + 자켓)
            out.jacket_used = true;
            out.title_score = Some(out.title_score.unwrap_or(0.0).max(TITLE_MODEL_JACKET_SCORE));
            out.title_ocr = Some(format!("{} + 자켓 일치 (차 {d:.1})", out.title_ocr.as_deref().unwrap_or("OCR")));
        } else if !out.title_score.is_some_and(|s| s >= RECORD_MIN_TITLE_SCORE)
            && out.title_ocr.as_deref().is_some_and(|ocr| ocr_is_jacket_title_prefix(ocr, by_jacket))
        {
            // OCR이 약할 때: OCR 글자가 자켓 곡 제목의 앞부분이면 그 곡
            out.jacket_used = true;
            out.title = Some(by_jacket.to_string());
            out.title_score = Some(TITLE_MODEL_JACKET_SCORE);
            out.title_ocr = Some(format!("OCR '{}' + 자켓 일치 (차 {d:.1})", out.title_ocr.as_deref().unwrap_or("")));
        }
    }

    // 동명곡: 화면에 작곡가가 없으니 자켓(곡마다 다름)과 BPM으로 작곡가를 정한다.
    if let Some(base) = out.title.clone().filter(|t| is_ambiguous_title(engine, t)) {
        // BPM은 동명곡 작곡가 구분에만 쓰므로 이때만 읽는다.
        (out.bpm, out.bpm_ocr) = read_bpm(engine, &roi::crop_ref(screen, row.bpm));
        out.bpm_checked = true;
        let (composer, note) = pick_ambiguous_composer(engine, &base, &ranked, out.bpm.as_deref());
        out.composer_note = Some(note);
        if let Some(composer) = composer {
            out.title = Some(format_ambiguous_title(engine, &base, &composer));
        } else {
            // 작곡가를 못 정하면 기록할 수 없다 (동명곡을 잘못 기록하지 않게).
            out.title_score = Some(out.title_score.unwrap_or(0.0).min(RECORD_MIN_TITLE_SCORE - 0.01));
        }
    }

    // 버튼: 원본 → 3배 (원본에서 읽히면 확대하지 않는다)
    out.button = first_at_scales(&roi::crop_ref(screen, row.button), &[1, 3], |image| {
        out.button_ocr = engine.general_text(image);
        out.button_ocr.as_deref().and_then(parse_button)
    });
    out.difficulty = read_difficulty_badge(engine, &roi::crop_ref(screen, row.difficulty));
    out
}

/// 점수 칸: 큰 흰 숫자 6~7자리, 치지 않은 라운드는 `-`.
fn read_versus_score(engine: &Engine, screen: &RgbaImage, rect: Rect) -> VersusScore {
    let crop = roi::crop_ref(screen, rect);
    let text = engine.general_text(&crop);
    let digits: String = text.as_deref().unwrap_or("").chars().filter(char::is_ascii_digit).collect();
    if (4..=7).contains(&digits.len()) {
        if let (Ok(score), Some(rate)) = (digits.parse::<u32>(), parse_score_digits(&digits)) {
            if score <= 1_000_000 {
                return VersusScore::Score { score, rate };
            }
        }
    }
    if digits.is_empty() && text.as_deref().map_or(true, |t| t.trim().is_empty() || t.contains('-') || t.contains('—')) {
        // 숫자 없는 칸: 밝은 숫자 픽셀이 거의 없으면 `-` (치지 않음).
        let bright = crop.pixels().filter(|p| p[0] > 200 && p[1] > 200 && p[2] > 200).count();
        if (bright as f64) < 0.03 * (crop.width() * crop.height()) as f64 {
            return VersusScore::Unplayed;
        }
    }
    VersusScore::Unread(text)
}

/// BPM 칸은 늘 `정수 BPM` 또는 `정수~정수 BPM`이다. 흰 글자가 자켓 위에 있어 원본 → 2배 → 3배 → 반전 3배 순으로
/// 읽고, 이 형식에 맞는 첫 결과만 받는다 (`1ARAPM`처럼 깨진 글자는 버린다). 뒤 단계는 앞이 실패했을 때만 만든다.
/// (값, OCR 원문들)
fn read_bpm(engine: &Engine, crop: &RgbaImage) -> (Option<String>, Option<String>) {
    let mut seen = Vec::new();
    let bpm = {
        let mut try_read = |image: &RgbaImage| {
            let text = engine.general_text(image)?;
            let bpm = parse_bpm(&text);
            seen.push(text);
            bpm
        };
        first_at_scales(crop, &[1, 2, 3], &mut try_read).or_else(|| {
            let mut inverted = image::imageops::grayscale(crop);
            image::imageops::invert(&mut inverted);
            try_read(&upscale_rgba(&DynamicImage::ImageLuma8(inverted).to_rgba8(), 3))
        })
    };
    (bpm, (!seen.is_empty()).then(|| seen.join(" | ")))
}

/// `188BPM` · `188 BPM` · `160~230BPM` → `188 BPM` / `160~230 BPM`. 숫자 뒤는 `BPM`(OCR이 흔히 깨는 `BPN`·`8PM` 포함)만.
pub(crate) fn parse_bpm(text: &str) -> Option<String> {
    static BPM: Lazy<Regex> = Lazy::new(|| {
        Regex::new(r"^(\d{2,3})(?:[~∼〜\-](\d{2,3}))?(?:BPM|BPN|8PM|BRM|BP|PM)$").unwrap()
    });
    let compact: String = text.to_ascii_uppercase().chars().filter(|c| !c.is_whitespace()).collect();
    let caps = BPM.captures(&compact)?;
    let low: u32 = caps[1].parse().ok()?;
    let ok = |v: u32| (20..=999).contains(&v);
    match caps.get(2) {
        None => ok(low).then(|| format!("{low} BPM")),
        Some(high) => {
            let high: u32 = high.as_str().parse().ok()?;
            (ok(low) && ok(high) && low < high).then(|| format!("{low}~{high} BPM"))
        }
    }
}

/// 동명곡 작곡가: 자켓과 BPM 둘 다 보고, 어긋나면 정하지 않는다. (작곡가, 설명)
/// - 자켓: 그 제목 버전들 중 가장 가까운 것이 문턱 안이고 다른 버전과 `VERSUS_JACKET_MARGIN` 이상 벌어질 때.
/// - BPM: ambiguous-titles.json `bpms`에서 읽은 BPM과 같은 버전이 하나뿐일 때.
fn pick_ambiguous_composer(
    engine: &Engine,
    base: &str,
    ranked: &[(&'static SongJacket, f64)],
    bpm: Option<&str>,
) -> (Option<String>, String) {
    let versions = ambiguous_versions(engine, base);
    let same_composer = |a: &str, b: &str| a.trim().eq_ignore_ascii_case(b.trim());
    let base_key = title_key(base);

    // 자켓: 버전별 거리 (곡별 자켓은 songs.json 작곡가 표기)
    let mut by_version: Vec<(&str, f64)> = versions
        .iter()
        .filter_map(|(c, _)| {
            ranked
                .iter()
                .find(|(s, _)| title_key(&s.title) == base_key && same_composer(&s.composer, c))
                .map(|&(_, d)| (c.as_str(), d))
        })
        .collect();
    by_version.sort_by(|a, b| a.1.total_cmp(&b.1));
    let jacket_pick = match by_version.as_slice() {
        [(c, d), rest @ ..]
            if *d <= VERSUS_JACKET_MAX_DIFF
                && rest.first().map_or(true, |(_, d2)| d2 - d >= VERSUS_JACKET_MARGIN) =>
        {
            Some(*c)
        }
        _ => None,
    };
    let jacket_text = if by_version.is_empty() {
        "자켓 없음".to_string()
    } else {
        by_version.iter().map(|(c, d)| format!("{c} {d:.1}")).collect::<Vec<_>>().join(" · ")
    };

    // BPM
    let has_bpm_data = !versions.is_empty() && versions.iter().all(|(_, b)| b.is_some());
    let bpm_matches: Vec<&str> = match bpm {
        Some(read) if has_bpm_data => versions
            .iter()
            .filter(|(_, b)| b.as_deref() == Some(read))
            .map(|(c, _)| c.as_str())
            .collect(),
        _ => Vec::new(),
    };
    let bpm_pick = (bpm_matches.len() == 1).then(|| bpm_matches[0]);
    let bpm_text = match (bpm, has_bpm_data) {
        (_, false) => "BPM 자료 없음".to_string(),
        (None, true) => "BPM 못 읽음".to_string(),
        (Some(b), true) => match bpm_pick {
            Some(c) => format!("BPM {b} → {c}"),
            None => format!("BPM {b} → 맞는 버전 {}개", bpm_matches.len()),
        },
    };

    let note = |what: &str| format!("동명곡 {what} (자켓 {jacket_text} · {bpm_text})");
    match (jacket_pick, bpm_pick) {
        (Some(j), Some(b)) if same_composer(j, b) => {
            (Some(j.to_string()), note(&format!("→ {j} (자켓·BPM 일치)")))
        }
        (Some(j), Some(b)) => (None, note(&format!("판단 보류: 자켓 {j} ≠ BPM {b}"))),
        // BPM을 읽었고 자료도 있는데 자켓 버전 BPM과 다르면 보류
        (Some(j), None) if bpm.is_some() && has_bpm_data => {
            (None, note(&format!("판단 보류: 자켓 {j}인데 BPM이 그 버전과 다름")))
        }
        (Some(j), None) => (Some(j.to_string()), note(&format!("→ {j} (자켓)"))),
        (None, Some(b)) => (Some(b.to_string()), note(&format!("→ {b} (BPM)"))),
        (None, None) => (None, note("작곡가 못 정함")),
    }
}
