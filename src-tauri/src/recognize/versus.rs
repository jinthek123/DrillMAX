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

/// 버서스 결과(ROI9)인지, 어느 배치인지.
/// - RESULT: 위쪽 `RESULT` 글자(가는 빨간 글자, 꽉 찬 빨간 띠 없음)와 줄 1 `ROUND 1` 띠 색이 함께 있으면 OCR 없이 정한다.
/// - 라운드 사이: 줄 1 띠 색을 보고 `ROUND` 글자를 OCR해 확인한다.
pub fn versus_result_layout(engine: &Engine, screen: &RgbaImage) -> Option<roi::Roi9Layout> {
    let band = |layout: roi::Roi9Layout| {
        round_band_red_ratio(screen, roi::roi9_row(layout, 0).header) >= ROUND_BAND_RED_MIN
    };
    if band(roi::Roi9Layout::Result) && has_result_title(screen) {
        return Some(roi::Roi9Layout::Result);
    }
    let between = roi::roi9_row(roi::Roi9Layout::Between, 0).header;
    (band(roi::Roi9Layout::Between) && header_contains(engine, screen, between, "ROUND"))
        .then_some(roi::Roi9Layout::Between)
}

/// `RESULT` 글자 칸: 가는 빨간 글자가 칸 폭 대부분에 걸쳐 있고, 한 줄을 꽉 채운 빨간 띠는 없다.
/// (라운드 사이 화면은 같은 자리에 `ROUND 1` 띠가 꽉 차 있다.) 샘플: RESULT 빨강 12~13%, 열 77%, 꽉 찬 줄 0.
fn has_result_title(screen: &RgbaImage) -> bool {
    let crop = roi::crop_ref(screen, roi::ROI9_RESULT_TITLE);
    let (w, h) = crop.dimensions();
    if w == 0 || h == 0 {
        return false;
    }
    // 빨간 픽셀을 한 번만 판정해 줄·열 합을 함께 센다
    let mut col_has_red = vec![false; w as usize];
    let mut total = 0_u32;
    let mut solid_rows = 0_u32;
    for y in 0..h {
        let mut n = 0_u32;
        for x in 0..w {
            let p = crop.get_pixel(x, y);
            let (r, g, b) = (p[0] as i16, p[1] as i16, p[2] as i16);
            if r >= 190 && g <= 120 && b <= 120 && r - g >= 90 {
                n += 1;
                col_has_red[x as usize] = true;
            }
        }
        total += n;
        if n * 2 >= w {
            solid_rows += 1;
        }
    }
    let cols = col_has_red.iter().filter(|&&c| c).count() as u32;
    let ratio = total as f64 / (w * h) as f64;
    solid_rows == 0 && ratio >= 0.06 && cols * 10 >= w * 6
}

/// 버서스 결과(ROI9) `round`번째 라운드(1부터)의 판정. 화면에 판정 뱃지가 없어 매치 티어로 정한다.
/// 마지막 라운드(FINAL ROUND, 3줄)는 한 단계 높다:
/// 노말 매치 → 1·2라운드 NM, 마지막 HD(하판). 하판 매치(DIAMOND I · MASTER · GRAND MASTER)
/// → 1·2라운드 HD(하판), 마지막 MX(맥저).
pub fn versus_round_judgement(hard_match: bool, round: u32) -> &'static str {
    match (hard_match, round == roi::ROI9_ROWS) {
        (false, false) => "NM",
        (false, true) | (true, false) => "HD",
        (true, true) => "MX",
    }
}

/// 버서스 티어. IRON · BRONZE · SILVER · GOLD · PLATINUM · DIAMOND는 1~4(로마 숫자 I~IV, I이 가장 높다),
/// 그 위로 MASTER · GRAND MASTER.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct VersusTier {
    /// `IRON` … `DIAMOND`, `MASTER`, `GRAND MASTER`
    pub name: &'static str,
    /// 1~4. MASTER · GRAND MASTER는 0.
    pub division: u8,
}

impl VersusTier {
    /// DIAMOND I · MASTER · GRAND MASTER 매치는 하드 판정(하판)으로 친다.
    pub fn plays_hard_judgement(self) -> bool {
        matches!(self.name, "MASTER" | "GRAND MASTER") || (self.name == "DIAMOND" && self.division == 1)
    }

    pub fn label(self) -> String {
        const ROMAN: [&str; 5] = ["", "I", "II", "III", "IV"];
        if self.division == 0 {
            self.name.to_string()
        } else {
            format!("{} {}", self.name, ROMAN[self.division as usize])
        }
    }
}

/// 티어 이름 (공백 없이). 단계(I~IV)가 있는 이름과 없는 이름.
const TIER_NAMES: [(&str, &str, bool); 8] = [
    ("GRANDMASTER", "GRAND MASTER", false),
    ("MASTER", "MASTER", false),
    ("DIAMOND", "DIAMOND", true),
    ("PLATINUM", "PLATINUM", true),
    ("SILVER", "SILVER", true),
    ("BRONZE", "BRONZE", true),
    ("IRON", "IRON", true),
    ("GOLD", "GOLD", true),
];

/// 두 글자열의 편집 거리.
fn edit_distance(a: &str, b: &str) -> usize {
    let b: Vec<char> = b.chars().collect();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    for (i, ca) in a.chars().enumerate() {
        let mut cur = vec![i + 1; b.len() + 1];
        for (j, &cb) in b.iter().enumerate() {
            cur[j + 1] = (prev[j] + usize::from(ca != cb)).min(prev[j + 1] + 1).min(cur[j] + 1);
        }
        prev = cur;
    }
    prev[b.len()]
}

/// OCR 글자에서 티어 이름만 고른다. 이름 길이의 1/5까지 글자가 틀려도 받고, 가장 가까운 이름이 하나일 때만.
/// (단계 숫자는 OCR이 아니라 글자 모양으로 센다: `tier_numeral`)
fn tier_name_from_ocr(text: &str) -> Option<(&'static str, bool)> {
    let compact: String = text.to_ascii_uppercase().chars().filter(char::is_ascii_alphabetic).collect();
    let mut best: Option<(usize, &'static str, bool)> = None;
    let mut tie = false;
    for (key, name, divided) in TIER_NAMES {
        // 끝에 붙은 로마 숫자(I·V)는 떼고 비교한다
        let head: String = if divided {
            compact.trim_end_matches(['I', 'V', 'L']).to_string()
        } else {
            compact.clone()
        };
        let d = edit_distance(&head, key);
        if d > key.len() / 5 {
            continue;
        }
        match best {
            Some((bd, ..)) if d > bd => {}
            Some((bd, ..)) if d == bd => tie = true,
            _ => {
                best = Some((d, name, divided));
                tie = false;
            }
        }
    }
    best.filter(|_| !tie).map(|(_, name, divided)| (name, divided))
}

/// 티어 칸의 흰 글자 (밝고 색이 거의 없는 픽셀). 카드 그림을 지우고 글자만 남긴다.
fn tier_mask(crop: &RgbaImage) -> Vec<bool> {
    crop.pixels()
        .map(|p| {
            let (lo, hi) = (p[0].min(p[1]).min(p[2]), p[0].max(p[1]).max(p[2]));
            lo >= 200 && hi - lo <= 45
        })
        .collect()
}

/// 흰 글자만 검은색으로 그린 OCR용 이미지.
fn mask_image(mask: &[bool], w: u32, h: u32) -> RgbaImage {
    RgbaImage::from_fn(w, h, |x, y| {
        let v = if mask[(y * w + x) as usize] { 0 } else { 255 };
        image::Rgba([v, v, v, 255])
    })
}

/// 글자 모양으로 센 로마 숫자: 마지막 단어(가장 오른쪽의 넓은 틈 뒤)가 가는 획 1~3개면 I~III,
/// 가는 획 + 넓은 획(V)이면 IV, 넓은 글자가 섞이면 단계 없음(Some(0)). 글자를 못 찾으면 None.
/// 1080p에서 글자 높이 28, 획 폭 6, 단어 사이 10 이상, 글자 사이 3~9였다.
fn tier_numeral(mask: &[bool], w: u32, h: u32) -> Option<u8> {
    let rows: Vec<u32> = (0..h).filter(|&y| (0..w).filter(|&x| mask[(y * w + x) as usize]).count() >= 3).collect();
    let text_h = rows.last()? - rows.first()? + 1;
    if text_h < 10 {
        return None;
    }
    let min_col = (text_h / 4).max(2);
    let on: Vec<bool> = (0..w)
        .map(|x| (0..h).filter(|&y| mask[(y * w + x) as usize]).count() as u32 >= min_col)
        .collect();
    let mut runs: Vec<(u32, u32)> = Vec::new();
    let mut start = None;
    for (x, &v) in on.iter().chain(std::iter::once(&false)).enumerate() {
        match (v, start) {
            (true, None) => start = Some(x as u32),
            (false, Some(s)) => {
                runs.push((s, x as u32 - s));
                start = None;
            }
            _ => {}
        }
    }
    if runs.len() < 2 {
        return None;
    }
    let word_gap = (text_h as f64 * 0.35).round() as u32;
    let last_word = (1..runs.len())
        .rev()
        .find(|&i| runs[i].0 - (runs[i - 1].0 + runs[i - 1].1) >= word_gap)?;
    let narrow = |width: u32| width as f64 <= text_h as f64 * 0.3;
    let widths: Vec<u32> = runs[last_word..].iter().map(|r| r.1).collect();
    Some(match widths.as_slice() {
        [a] if narrow(*a) => 1,
        [a, b] if narrow(*a) && narrow(*b) => 2,
        [a, b, c] if narrow(*a) && narrow(*b) && narrow(*c) => 3,
        [a, b] if narrow(*a) && !narrow(*b) && *b <= text_h => 4,
        _ => 0,
    })
}

/// 티어 카드 한 장을 읽은 결과 (개발자 분석 보고에도 쓴다).
#[derive(Debug, Clone, Default)]
pub struct TierCard {
    pub tier: Option<VersusTier>,
    pub ocr: Option<String>,
    /// 글자 모양으로 센 단계 (0 = 단계 없는 이름)
    pub numeral: Option<u8>,
    /// 다른 카드와 글자 모양이 같아서 OCR을 건너뛰었는지
    pub shared: bool,
}

/// 티어 = OCR로 고른 이름 + 글자 모양으로 센 단계. 둘이 맞아야 한다 (단계 있는 이름인데 단계가 없으면 None).
fn tier_from(name: Option<(&'static str, bool)>, numeral: Option<u8>) -> Option<VersusTier> {
    let (name, divided) = name?;
    match (divided, numeral?) {
        (true, d @ 1..=4) => Some(VersusTier { name, division: d }),
        (false, 0) => Some(VersusTier { name, division: 0 }),
        _ => None,
    }
}

/// 버서스 최종 결과의 매치 판정: 하판 매치는 티어가 DIAMOND I · MASTER · GRAND MASTER로 읽혔을 때만.
/// 그 밖의 티어이거나 티어를 못 읽으면 노말 매치로 본다 (티어를 못 읽어 결과 전체를 버리지 않게).
/// 반환: (하판 매치인지, 읽은 티어, 카드별 읽은 내용)
pub fn versus_hard_match(
    engine: &Engine,
    screen: &RgbaImage,
    layout: roi::Roi9Layout,
) -> (bool, Option<VersusTier>, [TierCard; 2]) {
    let (tier, cards) = read_versus_tier(engine, screen, layout);
    (tier.is_some_and(VersusTier::plays_hard_judgement), tier, cards)
}

/// 두 카드의 티어(`tier_1` · `tier_2`)를 읽는다. 버서스는 두 사람 티어가 같으므로
/// - 두 카드 흰 글자 모양이 거의 같으면 한 장만 OCR한다 (비용 절반).
/// - 둘 다 읽히면 같아야 하고, 한 장이 가려져 못 읽히면 읽힌 쪽을 쓴다. 서로 다르면 None.
pub fn read_versus_tier(engine: &Engine, screen: &RgbaImage, layout: roi::Roi9Layout) -> (Option<VersusTier>, [TierCard; 2]) {
    let crops = [0, 1].map(|card| roi::crop_ref(screen, layout.tier_rect(card)));
    let masks = crops.each_ref().map(|c| tier_mask(c));
    let sizes = crops.each_ref().map(|c| c.dimensions());
    let mut cards: [TierCard; 2] = Default::default();
    for i in 0..2 {
        cards[i].numeral = tier_numeral(&masks[i], sizes[i].0, sizes[i].1);
    }
    let read_name = |i: usize| {
        let (w, h) = sizes[i];
        let image = mask_image(&masks[i], w, h);
        first_at_scales(&image, &[1, 2], |img| engine.general_text(img))
    };
    // 글자 모양이 같은지: 흰 글자 픽셀 중 겹치는 비율
    let same_shape = sizes[0] == sizes[1] && {
        let (both, any) = masks[0].iter().zip(&masks[1]).fold((0_u32, 0_u32), |(b, a), (&p, &q)| {
            (b + u32::from(p && q), a + u32::from(p || q))
        });
        any > 0 && both * 100 >= any * 85
    };
    cards[0].ocr = read_name(0);
    let name0 = cards[0].ocr.as_deref().and_then(tier_name_from_ocr);
    cards[0].tier = tier_from(name0, cards[0].numeral);
    if same_shape && cards[0].tier.is_some() {
        cards[1].shared = true;
        cards[1].tier = tier_from(name0, cards[1].numeral);
    } else {
        cards[1].ocr = read_name(1);
        cards[1].tier = tier_from(cards[1].ocr.as_deref().and_then(tier_name_from_ocr), cards[1].numeral);
    }
    let tier = match (cards[0].tier, cards[1].tier) {
        (Some(a), Some(b)) => (a == b).then_some(a),
        (one, None) | (None, one) => one,
    };
    (tier, cards)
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
