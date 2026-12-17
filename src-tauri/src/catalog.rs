//! 행이봇 곡 제목 목록으로 OCR 결과를 보정한다.

use std::{
    collections::{BTreeMap, BTreeSet},
    fs,
    path::{Path, PathBuf},
};

use serde::Deserialize;

/// 이 비율 이상이면 목록의 정식 제목으로 교체한다 (0.0~1.0).
pub const FUZZY_MIN_SCORE: f32 = 0.78;
/// 자모 부분 정렬 폴백: 최소 길이(자모), 최소 점수, 2등과의 최소 차이.
const PARTIAL_MIN_LEN: usize = 6;
const PARTIAL_MIN_SCORE: f32 = 0.68;
const PARTIAL_MIN_MARGIN: f32 = 0.10;
/// 제목 ⊂ OCR(흘러가는 긴 제목이 겹쳐 읽힘)은 칸을 넘치는 긴 제목에서만 생긴다. 짧은 제목은 이 길로 붙이지 않는다
/// (`Code:limette` 안의 `limette`를 `Tell Me`로 보던 것: 곡 목록에 없는 새 곡이 짧은 곡으로 기록됨).
const PARTIAL_CONTAINED_MIN_LEN: usize = 12;
/// 문장부호·공백을 뺀 글자가 정확히 같을 때(`SAVE` ↔ `S.A.V.E`).
const FOLDED_EXACT_SCORE: f32 = 0.95;
/// OCR이 앞부분만 읽고 특수문자 뒤를 놓친 경우(`ALTER/` ↔ `ALTER/ƏgØ`).
const FOLDED_PREFIX_SCORE: f32 = 0.85;
const FOLDED_PREFIX_MIN_LEN: usize = 5;
/// 작곡가 OCR ↔ 후보 매칭 최소 유사도 (`natus`↔`Nauts` ≈ 0.6).
const COMPOSER_MIN_SCORE: f32 = 0.60;
const AMBIGUOUS_FILE: &str = "ambiguous-titles.json";

/// 제목별 확장 매칭용 사전계산 (로드 시 1회).
#[derive(Debug, Clone, Default)]
struct TitleExt {
    /// `(Hidden Retreat)` 등 괄호 부제 제거 본제
    paren: Option<(String, String)>,
    /// `접두 - 본제`의 본제
    dashed: Option<(String, String)>,
    /// `Title ~… Remix~` 틸드 꼬리 제거 본제
    tilde: Option<(String, String)>,
    /// `-Massive True Mix-` 등 믹스 꼬리 제거 본제들
    mix: Vec<(String, String)>,
}

#[derive(Debug, Clone)]
pub struct TitleCatalog {
    /// 표시용 원문 제목
    titles: Vec<String>,
    /// 비교용 정규화 문자열 (titles와 1:1)
    norms: Vec<String>,
    /// 공백 제거 정규화 (voldenuit ↔ v o l d e n u i t)
    compacts: Vec<String>,
    /// 확장 매칭 캐시 (titles와 1:1)
    exts: Vec<TitleExt>,
    /// 부분 정렬 폴백용 자모 시퀀스 (titles와 1:1)
    jamos: Vec<Vec<char>>,
    /// 동명곡: 정규화 제목 → (표시 제목, 작곡가 목록)
    ambiguous: BTreeMap<String, AmbiguousTitle>,
}

#[derive(Debug, Clone)]
struct AmbiguousTitle {
    title: String,
    composers: Vec<String>,
    /// `composers`와 같은 길이. 대소문자만 다른 동명곡은 정식 표기가 작곡가마다 다르다.
    exact_titles: Vec<String>,
    /// 선택. `composers`와 같은 길이의 BPM 표기 (`188 BPM`, `160~230 BPM`). 작곡가가 안 보이는 화면(ROI9)에서 쓴다.
    bpms: Vec<String>,
}

/// 전체 곡 목록 (`songs/songs.json`, V-ARCHIVE 곡 DB). 인식할 곡 이름은 이것만 쓴다.
pub const SONGS_FILE: &str = "songs.json";
/// V-ARCHIVE에 아직 없는 신곡 (번들 `songs` 폴더). 곡 목록에 같은 제목이 없을 때만 인식 후보에 더한다.
pub const UPCOMING_FILE: &str = "upcoming.json";

/// '최신 서열표 상수 불러오기'로 받은 곡 목록 (`data/api-data/songs.json`). 있으면 앱에 든 songs.json 대신 쓴다.
/// 경로는 프론트가 데이터 폴더 기준으로 알려 준다.
static SONGS_OVERRIDE: std::sync::Mutex<Option<PathBuf>> = std::sync::Mutex::new(None);

pub fn set_songs_override(path: Option<PathBuf>) {
    *SONGS_OVERRIDE.lock().unwrap_or_else(|e| e.into_inner()) = path;
}

pub fn songs_override_path() -> Option<PathBuf> {
    SONGS_OVERRIDE.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

/// 받은 곡 목록 JSON이 쓸 만한지 확인하고 곡 수를 돌려준다.
pub fn validate_songs_json(text: &str) -> Result<usize, String> {
    let rows: Vec<SongsEntry> = serde_json::from_str(text.trim_start_matches('\u{feff}'))
        .map_err(|e| format!("곡 목록 형식이 아닙니다: {e}"))?;
    let n = rows
        .iter()
        .filter(|r| r.name.as_deref().is_some_and(|t| !t.trim().is_empty()))
        .count();
    // 잘린 응답으로 곡 목록을 덮어쓰지 않게 (지금 800곡 이상)
    if n < 500 {
        return Err(format!("곡 수가 너무 적습니다 ({n}곡)"));
    }
    Ok(n)
}

#[derive(Deserialize)]
struct SongsEntry {
    name: Option<String>,
    #[serde(default)]
    composer: Option<String>,
}

#[derive(Deserialize)]
struct AmbiguousFile {
    titles: Vec<AmbiguousEntry>,
}

/// 동명곡 BPM 한 묶음. 작곡가는 BPM을 어느 곡에 붙일지 찾는 데만 쓴다 (작곡가 · 정식 제목의 기준은 songs.json).
#[derive(Deserialize)]
struct AmbiguousEntry {
    title: String,
    composers: Vec<String>,
    /// composers와 1:1 BPM (`188` 또는 `160~230`, 뒤 `BPM`은 있어도 없어도 된다).
    #[serde(default)]
    bpms: Vec<String>,
}

impl TitleCatalog {
    pub fn load(hang2bot_dir: &Path) -> Result<Self, String> {
        let mut unique = BTreeSet::new();
        // 곡 이름은 V-ARCHIVE 곡 목록(songs.json)에서만. 받은 최신 목록이 있으면 그것을 쓴다.
        let bundled = songs_dir_from_hang2bot(hang2bot_dir).join(SONGS_FILE);
        let songs_path = songs_override_path()
            .filter(|p| p.is_file())
            .unwrap_or(bundled);
        let text = fs::read_to_string(&songs_path)
            .map_err(|e| format!("{}: {e}", songs_path.display()))?;
        let rows: Vec<SongsEntry> = serde_json::from_str(text.trim_start_matches('\u{feff}'))
            .map_err(|e| format!("{}: {e}", songs_path.display()))?;
        // 동명곡 후보 (제목, 작곡가)도 songs.json 순서 그대로 모은다
        let mut songs: Vec<(String, String)> = Vec::with_capacity(rows.len());
        let mut rows = rows;
        rows.extend(load_upcoming_songs(&songs_dir_from_hang2bot(hang2bot_dir), &rows));
        for row in rows {
            if let Some(name) = row.name {
                let t = name.trim();
                if !t.is_empty() {
                    unique.insert(t.to_string());
                    let composer = row.composer.as_deref().unwrap_or("").trim().to_string();
                    songs.push((t.to_string(), composer));
                }
            }
        }
        if unique.is_empty() {
            return Err(format!("곡 목록이 비었습니다 ({})", songs_path.display()));
        }
        let titles: Vec<String> = unique.into_iter().collect();
        let norms: Vec<String> = titles.iter().map(|t| normalize_title(t)).collect();
        let compacts: Vec<String> = norms.iter().map(|n| compact_title(n)).collect();
        let exts: Vec<TitleExt> = norms.iter().map(|n| build_title_ext(n)).collect();
        let jamos: Vec<Vec<char>> = titles.iter().map(|t| jamo_fold(t)).collect();
        let ambiguous = build_ambiguous(&songs, &load_ambiguous_bpms(hang2bot_dir)?);
        Ok(Self {
            titles,
            norms,
            compacts,
            exts,
            jamos,
            ambiguous,
        })
    }

    pub fn len(&self) -> usize {
        self.titles.len()
    }

    /// 정식 제목 그대로인지 (동명곡 ` (작곡가)` 표기는 떼고 본다). OCR 쓰레기 글자를 기록하지 않기 위한 확인.
    pub fn contains_title(&self, title: &str) -> bool {
        let t = title.trim();
        if self.titles.iter().any(|x| x == t) {
            return true;
        }
        t.rsplit_once(" (")
            .is_some_and(|(base, _)| self.is_ambiguous_title(base) && self.titles.iter().any(|x| x == base))
    }

    pub fn is_ambiguous_title(&self, title: &str) -> bool {
        self.ambiguous.contains_key(&normalize_title(title))
    }

    /// 작곡가 OCR 문자열을 동명곡 후보 중 정식 표기로 고른다.
    pub fn match_composer(&self, title: &str, composer_ocr: &str) -> Option<String> {
        let entry = self.ambiguous.get(&normalize_title(title))?;
        pick_composer(&entry.composers, composer_ocr)
    }

    /// 동명곡 후보: (작곡가, BPM 표기). BPM은 ambiguous-titles.json에 `bpms`가 있을 때만.
    pub fn ambiguous_versions(&self, title: &str) -> Vec<(String, Option<String>)> {
        let Some(entry) = self.ambiguous.get(&normalize_title(title)) else {
            return Vec::new();
        };
        entry
            .composers
            .iter()
            .enumerate()
            .map(|(i, c)| (c.clone(), entry.bpms.get(i).cloned()))
            .collect()
    }

    /// 동명 확정 후 표시 제목. exactTitles가 갈리면 작곡가별 정식 표기만, 같으면 `Title (Composer)`.
    pub fn format_ambiguous(&self, title: &str, composer: &str) -> String {
        let Some(entry) = self.ambiguous.get(&normalize_title(title)) else {
            return format!("{title} ({composer})");
        };
        let idx = entry
            .composers
            .iter()
            .position(|c| normalize_title(c) == normalize_title(composer));
        if let Some(i) = idx {
            if entry.exact_titles.len() == entry.composers.len() {
                let exact = &entry.exact_titles[i];
                let all_same = entry.exact_titles.iter().all(|t| t == exact);
                if all_same {
                    return format!("{exact} ({composer})");
                }
                return exact.clone();
            }
        }
        format!("{} ({composer})", entry.title)
    }

    /// OCR 문자열과 가장 비슷한 정식 제목. 점수 미달이면 None.
    pub fn fuzzy_match(&self, query: &str) -> Option<FuzzyHit> {
        let q = normalize_title(query);
        if q.is_empty() {
            return None;
        }
        // `Right Back (Makou)` → 목록의 Right Back 과 비교 (작곡가 태그는 원문에서 보존)
        let tagged = self.composer_tag_from_query(query);
        let q_base = tagged
            .as_ref()
            .map(|(base, _)| normalize_title(base))
            .unwrap_or_else(|| q.clone());
        // OCR이 `덫 LeeZu` / `느낌\nKang…`처럼 작곡가를 붙이면 한글 본제만 남긴다.
        let q_stripped = strip_trailing_latin_artist(&q_base);
        let q_core = tilde_remix_core(&q_stripped).unwrap_or_else(|| q_stripped.clone());
        let q_cmp = q_core.as_str();
        let q_compact = compact_title(q_cmp);

        // 0) 초단문 한글 제목(덫/느낌) 정확 일치 → 즉시 확정
        if let Some((i, score)) = self.exact_short_hangul_hit(q_cmp) {
            let title = self.titles[i].clone();
            return Some(FuzzyHit {
                title,
                score,
                ocr: query.to_string(),
            });
        }

        // 1) 기본 유사도 + 값싼 exact prefix + 틸드 리믹스 본제.
        let mut best = 0.0_f32;
        let mut best_idxs: Vec<usize> = Vec::new();
        let mut prefix_hits: Vec<(usize, f32)> = Vec::new();
        let mut tilde_hits: Vec<(usize, f32)> = Vec::new();
        for (i, norm) in self.norms.iter().enumerate() {
            let score = spaced_or_compact_similarity(q_cmp, norm, &q_compact, &self.compacts[i]);
            let prefix = catalog_prefix_similarity(&q_compact, &self.compacts[i]);
            if prefix >= FUZZY_MIN_SCORE && prefix_hits.len() < 2 {
                prefix_hits.push((i, prefix));
            }
            if let Some((rn, rc)) = &self.exts[i].tilde {
                let s = core_pair_similarity(q_cmp, &q_compact, rn, rc);
                if s >= FUZZY_MIN_SCORE && tilde_hits.len() < 2 {
                    tilde_hits.push((i, s));
                }
            }
            update_best(score, i, &mut best, &mut best_idxs);
        }
        apply_unique_extension(&prefix_hits, &mut best, &mut best_idxs);
        apply_unique_extension(&tilde_hits, &mut best, &mut best_idxs);

        // 2) 점수가 낮을 때만 괄호/접두/믹스 확장 (사전계산 캐시, 타입당 최대 2히트로 유일성 판정)
        if best < 0.98 {
            let mut dashed_hits: Vec<(usize, f32)> = Vec::new();
            let mut paren_hits: Vec<(usize, f32)> = Vec::new();
            let mut mix_hits: Vec<(usize, f32)> = Vec::new();
            for (i, ext) in self.exts.iter().enumerate() {
                if let Some((rn, rc)) = &ext.dashed {
                    let s = core_pair_similarity(q_cmp, &q_compact, rn, rc);
                    if s >= FUZZY_MIN_SCORE && dashed_hits.len() < 2 {
                        dashed_hits.push((i, s));
                    }
                }
                if let Some((rn, rc)) = &ext.paren {
                    let s = core_pair_similarity(q_cmp, &q_compact, rn, rc);
                    if s >= FUZZY_MIN_SCORE && paren_hits.len() < 2 {
                        paren_hits.push((i, s));
                    }
                }
                if !ext.mix.is_empty() {
                    let mut mix_best = 0.0_f32;
                    for (rn, rc) in &ext.mix {
                        mix_best = mix_best.max(core_pair_similarity(q_cmp, &q_compact, rn, rc));
                        mix_best = mix_best.max(catalog_prefix_similarity(&q_compact, rc));
                    }
                    if mix_best >= FUZZY_MIN_SCORE && mix_hits.len() < 2 {
                        mix_hits.push((i, mix_best));
                    }
                }
            }
            apply_unique_extension(&dashed_hits, &mut best, &mut best_idxs);
            apply_unique_extension(&paren_hits, &mut best, &mut best_idxs);
            apply_unique_extension(&mix_hits, &mut best, &mut best_idxs);
        }

        // 3) 영문 앵커 폴백
        if best < FUZZY_MIN_SCORE {
            if let Some((i, score)) = self.anchor_match(q_cmp) {
                best = score;
                best_idxs = vec![i];
            }
        }
        // 4) 문장부호를 뺀 글자 비교: 점·슬래시가 빠지거나(`SAVE`) 특수문자 뒤가 잘린(`ALTER/`) 짧은 제목.
        let mut partial = false;
        if best < FUZZY_MIN_SCORE {
            if let Some((i, score)) = self.folded_match(query) {
                best = score;
                best_idxs = vec![i];
                partial = true;
            }
        }
        // 5) 자모 부분 정렬 폴백: 흐르는 긴 제목이 두 번 겹쳐 읽히거나(`…Remix 글로수급보스…`),
        //    앞부분만 읽힌 경우(`추격섬멸전icK`). 1등이 2등보다 확실히 높을 때만 받는다.
        if !partial && best < FUZZY_MIN_SCORE {
            if let Some((i, score)) = self.partial_jamo_match(query) {
                best = score;
                best_idxs = vec![i];
                partial = true;
            }
        }
        if (!partial && best < FUZZY_MIN_SCORE) || best_idxs.is_empty() {
            return None;
        }
        // Burn It Down / Burn it Down처럼 정규화 점수가 같으면 OCR 대소문자에 더 가까운 쪽.
        let best_i = pick_case_closest(query, &best_idxs, &self.titles);
        let mut title = self.titles[best_i].clone();
        if let Some((base, tag)) = tagged {
            if normalize_title(&title) == normalize_title(&base) {
                title = self.format_ambiguous(&base, &tag);
            }
        }
        Some(FuzzyHit {
            title,
            score: best,
            ocr: query.to_string(),
        })
    }

    /// 문장부호·공백을 뺀 글자로 비교한다. 같은 글자인 제목이 하나뿐이면 받고,
    /// 아니면 그 글자로 시작하는 제목이 하나뿐이고 OCR이 제목의 절반 이상을 덮을 때 받는다.
    fn folded_match(&self, query: &str) -> Option<(usize, f32)> {
        let q = jamo_fold(query);
        if q.len() < 4 {
            return None;
        }
        let exact: Vec<usize> = (0..self.jamos.len()).filter(|&i| self.jamos[i] == q).collect();
        if let [i] = exact[..] {
            return Some((i, FOLDED_EXACT_SCORE));
        }
        if !exact.is_empty() || q.len() < FOLDED_PREFIX_MIN_LEN {
            return None;
        }
        let starts: Vec<usize> = (0..self.jamos.len())
            .filter(|&i| self.jamos[i].starts_with(&q))
            .take(2)
            .collect();
        match starts[..] {
            [i] if q.len() * 2 >= self.jamos[i].len() => Some((i, FOLDED_PREFIX_SCORE)),
            _ => None,
        }
    }

    /// 자모 단위 부분 정렬. 제목이 OCR 안에 들어 있거나(겹쳐 읽힘), OCR이 제목 안에 들어 있으면(잘림)
    /// 그 정렬의 편집 거리로 점수를 낸다. 한글은 자모로 풀어 `늑/득`, `작/장` 같은 한 획 차이를 작게 본다.
    fn partial_jamo_match(&self, query: &str) -> Option<(usize, f32)> {
        let q = jamo_fold(query);
        if q.len() < PARTIAL_MIN_LEN {
            return None;
        }
        let (mut best, mut second, mut best_i) = (0.0_f32, 0.0_f32, None);
        for (i, t) in self.jamos.iter().enumerate() {
            if t.is_empty() {
                continue;
            }
            let mut score = 0.0_f32;
            // 제목 ⊂ OCR: 겹쳐 읽힌 긴 문자열 안에서 제목을 찾는다. 너무 짧은 제목(`L`, `A.I`)은 제외.
            if t.len() >= PARTIAL_CONTAINED_MIN_LEN
                && t.len() as f32 >= 0.35 * q.len() as f32
                && q.len() as f32 >= 0.6 * t.len() as f32
            {
                score = score.max(1.0 - semi_global_distance(t, &q) as f32 / t.len() as f32);
            }
            // OCR ⊂ 제목: 앞부분만 읽힌 경우(칸 끝에서 잘림). 잘림은 뒤에서만 생기므로 제목 앞부분과 맞춰 본다
            // (제목 한가운데 글자와 비슷하다고 그 곡으로 보지 않는다: `Mastar` → `!!New Game Start!!`).
            if t.len() >= q.len() && q.len() as f32 >= 0.3 * t.len() as f32 {
                let head = &t[..t.len().min(q.len() + 2)];
                score = score.max(1.0 - semi_global_distance(&q, head) as f32 / q.len() as f32);
            }
            if score > best {
                second = best;
                best = score;
                best_i = Some(i);
            } else if score > second {
                second = score;
            }
        }
        let i = best_i?;
        (best >= PARTIAL_MIN_SCORE && best - second >= PARTIAL_MIN_MARGIN).then_some((i, best))
    }

    fn composer_tag_from_query(&self, query: &str) -> Option<(String, String)> {
        let trimmed = query.trim();
        let (base, inner) = trimmed.rsplit_once(" (")?;
        if !inner.ends_with(')') {
            return None;
        }
        let composer = inner[..inner.len() - 1].trim();
        if composer.is_empty() {
            return None;
        }
        let base = base.trim();
        let entry = self.ambiguous.get(&normalize_title(base))?;
        let tag = pick_composer(&entry.composers, composer)?;
        Some((entry.title.clone(), tag))
    }

    /// `덫` / `느낌`처럼 초단문 한글이 목록에 그대로 있으면 1.0으로 확정.
    /// 다만 `염라` vs `염라 ~Original Ver.~`처럼 본제 충돌이면 일반 fuzzy로 넘긴다.
    fn exact_short_hangul_hit(&self, q_norm: &str) -> Option<(usize, f32)> {
        let q = q_norm.trim();
        let chars: Vec<char> = q.chars().collect();
        if chars.is_empty() || chars.len() > 4 {
            return None;
        }
        if !chars.iter().all(|&c| is_hangul_syllable(c)) {
            return None;
        }
        let mut exact: Vec<usize> = Vec::new();
        let mut tilde: Vec<usize> = Vec::new();
        for (i, norm) in self.norms.iter().enumerate() {
            if norm == q {
                exact.push(i);
            }
            if self.exts[i]
                .tilde
                .as_ref()
                .is_some_and(|(core, _)| core == q)
            {
                tilde.push(i);
            }
        }
        if exact.len() == 1 && tilde.is_empty() {
            return Some((exact[0], 1.0));
        }
        // `부여성`처럼 본제 단독 항목은 없고 틸드 곡만 유일
        if exact.is_empty() && tilde.len() == 1 {
            return Some((tilde[0], 1.0));
        }
        None
    }

    /// 긴 영문 꼬리(≥10자)가 목록 제목에 포함되면 그 후보 중 유사도 최고를 고른다.
    /// OCR이 `e Main theme ~CHUCK Remix~`처럼 앞에 잡문자를 붙여도 단어 접미사로 잡는다.
    fn anchor_match(&self, q_norm: &str) -> Option<(usize, f32)> {
        let mut best: Option<(usize, f32, usize)> = None; // (idx, score, anchor_len)
        for anchor in ascii_anchor_candidates(q_norm) {
            for (i, norm) in self.norms.iter().enumerate() {
                if !norm.contains(anchor) {
                    continue;
                }
                let q_c = compact_title(q_norm);
                let score =
                    spaced_or_compact_similarity(q_norm, norm, &q_c, &self.compacts[i]).max(0.82);
                let better = match best {
                    None => true,
                    Some((_, s, alen)) => {
                        anchor.len() > alen || (anchor.len() == alen && score > s)
                    }
                };
                if better {
                    best = Some((i, score, anchor.len()));
                }
            }
        }
        best.map(|(i, s, _)| (i, s))
    }
}

fn ascii_anchor_candidates(text: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let mut seen = BTreeSet::new();
    for region in ascii_regions(text) {
        for suffix in word_suffixes(region) {
            if suffix.len() < 10 {
                continue;
            }
            if seen.insert(suffix) {
                out.push(suffix);
            }
        }
    }
    // 긴 앵커부터 매칭 시도
    out.sort_by_key(|s| std::cmp::Reverse(s.len()));
    out
}

fn ascii_regions(text: &str) -> Vec<&str> {
    let mut regions = Vec::new();
    let bytes = text.as_bytes();
    let mut i = 0_usize;
    while i < bytes.len() {
        if is_anchor_byte(bytes[i]) {
            let start = i;
            i += 1;
            while i < bytes.len() && is_anchor_byte(bytes[i]) {
                i += 1;
            }
            if let Some(slice) = text.get(start..i) {
                let trimmed = slice.trim_matches(|c: char| !c.is_ascii_alphanumeric() && c != '~');
                if trimmed.len() >= 10 {
                    regions.push(trimmed);
                }
            }
        } else {
            // UTF-8 비ASCII는 문자 단위로 건너뛴다
            let ch = text[i..].chars().next().map(|c| c.len_utf8()).unwrap_or(1);
            i += ch;
        }
    }
    regions
}

fn is_anchor_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric()
        || matches!(
            b,
            b'~' | b' ' | b'-' | b':' | b',' | b'.' | b'/' | b'(' | b')' | b'&' | b'+' | b'|'
                | b'_'
        )
}

/// `e main theme ~chuck remix~` → 전체 + `main theme ~chuck remix~` …
fn word_suffixes(region: &str) -> Vec<&str> {
    let mut out = vec![region];
    for (i, _) in region.char_indices() {
        if i == 0 {
            continue;
        }
        let prev = region[..i].chars().last();
        if prev != Some(' ') && prev != Some('~') && prev != Some('-') && prev != Some('_') {
            continue;
        }
        let rest = region[i..].trim_start_matches(|c: char| {
            c == ' ' || c == '~' || c == '-' || c == '_' || c == '|' || c == ','
        });
        if rest.starts_with(|c: char| c.is_ascii_alphanumeric()) && rest.len() >= 10 {
            out.push(rest);
        }
    }
    out
}

#[derive(Debug, Clone)]
pub struct FuzzyHit {
    pub title: String,
    pub score: f32,
    pub ocr: String,
}

/// 비교용 정규화: 소문자·공백 축약·자주 헷갈리는 기호 통일.
pub fn normalize_title(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev_space = false;
    for c in s.chars() {
        let c = match c {
            '∅' | 'ø' | 'Ø' => 'ø',
            '｜' | '|' => '|',
            '：' => ':',
            '？' => '?',
            '；' => ';',
            '～' => '~',
            '　' => ' ',
            // Hell'o / Hell’o / Hell`o OCR 변형
            '\u{2018}' | '\u{2019}' | '\u{2032}' | '`' => '\'',
            c => c,
        };
        let c = if c.is_uppercase() {
            c.to_lowercase().next().unwrap_or(c)
        } else {
            c
        };
        if c.is_whitespace() {
            if !prev_space && !out.is_empty() {
                out.push(' ');
                prev_space = true;
            }
            continue;
        }
        prev_space = false;
        out.push(c);
    }
    collapse_plus_runs(out.trim())
}

fn collapse_plus_runs(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut plus = 0_usize;
    for c in text.chars() {
        if c == '+' {
            plus += 1;
            continue;
        }
        if plus > 0 {
            out.push_str(if plus >= 2 { "++" } else { "+" });
            plus = 0;
        }
        out.push(c);
    }
    if plus > 0 {
        out.push_str(if plus >= 2 { "++" } else { "+" });
    }
    out
}

/// `ambiguous-titles.json`의 BPM: 정규화 제목 → [(작곡가 소문자, `188 BPM`)].
/// 동명곡 목록 · 작곡가 · 정식 제목은 songs.json이 기준이고, 이 파일에서는 BPM만 쓴다
/// (V-ARCHIVE songs.json에 BPM이 없어서. 작곡가가 안 보이는 화면(ROI9)에서 동명곡을 가른다).
fn load_ambiguous_bpms(
    hang2bot_dir: &Path,
) -> Result<BTreeMap<String, Vec<(String, String)>>, String> {
    let path = hang2bot_dir.join(AMBIGUOUS_FILE);
    if !path.is_file() {
        return Ok(BTreeMap::new());
    }
    let text = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let file: AmbiguousFile =
        serde_json::from_str(&text).map_err(|e| format!("{}: {e}", path.display()))?;
    let mut out: BTreeMap<String, Vec<(String, String)>> = BTreeMap::new();
    for entry in file.titles {
        let title = entry.title.trim();
        if title.is_empty() || entry.bpms.len() != entry.composers.len() {
            continue;
        }
        let list = out.entry(normalize_title(title)).or_default();
        for (composer, bpm) in entry.composers.iter().zip(entry.bpms.iter()) {
            // `188` · `188 BPM` · `160~230` → `188 BPM` / `160~230 BPM` (화면 BPM 읽기와 같은 표기)
            let core: String = bpm.chars().filter(|c| c.is_ascii_digit() || *c == '~').collect();
            if !core.is_empty() {
                list.push((composer.trim().to_lowercase(), format!("{core} BPM")));
            }
        }
    }
    Ok(out)
}

/// songs.json에서 동명곡(정규화 제목이 같은 곡이 2개 이상)을 모은다.
/// 작곡가 · 정식 제목(대소문자까지)은 songs.json 그대로, BPM은 작곡가로 찾아 붙인다 (모든 곡에 있을 때만).
fn build_ambiguous(
    songs: &[(String, String)],
    bpms: &BTreeMap<String, Vec<(String, String)>>,
) -> BTreeMap<String, AmbiguousTitle> {
    let mut groups: BTreeMap<String, Vec<&(String, String)>> = BTreeMap::new();
    for song in songs {
        groups.entry(normalize_title(&song.0)).or_default().push(song);
    }
    let mut out = BTreeMap::new();
    for (key, members) in groups {
        if members.len() < 2 || members.iter().any(|(_, c)| c.is_empty()) {
            continue;
        }
        let composers: Vec<String> = members.iter().map(|(_, c)| c.clone()).collect();
        let exact_titles: Vec<String> = members.iter().map(|(t, _)| t.clone()).collect();
        let known = bpms.get(&key);
        let found: Vec<String> = composers
            .iter()
            .filter_map(|c| {
                let lower = c.to_lowercase();
                known?.iter().find(|(k, _)| *k == lower).map(|(_, b)| b.clone())
            })
            .collect();
        let bpms = if found.len() == composers.len() { found } else { Vec::new() };
        out.insert(
            key,
            AmbiguousTitle {
                title: exact_titles[0].clone(),
                composers,
                exact_titles,
                bpms,
            },
        );
    }
    out
}

/// OCR/입력 문자열에서 가장 가까운 정식 작곡가명을 고른다.
pub fn pick_composer(composers: &[String], raw: &str) -> Option<String> {
    let cleaned = clean_composer_ocr(raw);
    if cleaned.is_empty() {
        return None;
    }
    let q = normalize_title(&cleaned);
    let q_compact = compact_title(&q);
    let mut best: Option<(usize, f32)> = None;
    for (i, composer) in composers.iter().enumerate() {
        let c = normalize_title(composer);
        let c_compact = compact_title(&c);
        let mut score = spaced_or_compact_similarity(&q, &c, &q_compact, &c_compact);
        // OCR에 BPM 등이 섞여도 이름 포함이면 가산
        if !c_compact.is_empty() && q_compact.contains(&c_compact) {
            score = score.max(0.95);
        }
        if best.is_none_or(|(_, s)| score > s) {
            best = Some((i, score));
        }
    }
    let (i, score) = best?;
    (score >= COMPOSER_MIN_SCORE).then(|| composers[i].clone())
}

fn clean_composer_ocr(raw: &str) -> String {
    let mut out = String::new();
    for line in raw.lines() {
        let t = line.trim();
        if t.is_empty() {
            continue;
        }
        let upper = t.to_ascii_uppercase();
        if upper.starts_with("BPM") {
            continue;
        }
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(t);
    }
    if out.is_empty() {
        raw.trim().to_string()
    } else {
        out
    }
}

fn length_plausible(a: usize, b: usize) -> bool {
    let (lo, hi) = if a < b { (a, b) } else { (b, a) };
    if lo == 0 {
        return false;
    }
    hi <= lo.saturating_mul(2).saturating_add(4)
}

/// 공백 무시 비교용 (글자 사이 띄어쓰기·콜론 주변 공백 차이 흡수)
pub fn compact_title(s: &str) -> String {
    s.chars().filter(|c| !c.is_whitespace()).collect()
}

/// Hell'o ↔ Hello 처럼 아포스트로피 유무만 다른 OCR을 흡수한다.
fn compact_title_no_apos(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace() && *c != '\'')
        .collect()
}

fn compact_title_il_fold(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace())
        .map(|c| match c {
            'I' | 'l' | '|' | '1' => 'i',
            other => other,
        })
        .collect()
}

fn spaced_or_compact_similarity(q: &str, norm: &str, q_compact: &str, n_compact: &str) -> f32 {
    let mut best = 0.0_f32;
    if length_plausible(q.len(), norm.len()) {
        best = best.max(similarity(q, norm));
    }
    if !q_compact.is_empty()
        && !n_compact.is_empty()
        && length_plausible(q_compact.len(), n_compact.len())
    {
        best = best.max(similarity(q_compact, n_compact));
    }
    let q_na = compact_title_no_apos(q);
    let n_na = compact_title_no_apos(norm);
    if !q_na.is_empty()
        && !n_na.is_empty()
        && length_plausible(q_na.len(), n_na.len())
    {
        best = best.max(similarity(&q_na, &n_na));
    }
    // Illuminati: OCR `I`/`l`/`|` 혼동
    let q_il = compact_title_il_fold(q);
    let n_il = compact_title_il_fold(norm);
    if !q_il.is_empty()
        && !n_il.is_empty()
        && length_plausible(q_il.len(), n_il.len())
    {
        best = best.max(similarity(&q_il, &n_il));
    }
    // RE;DIEIN ↔ REDIEIN 등 구두점 유무
    let q_al = compact_title_alnum(q);
    let n_al = compact_title_alnum(norm);
    if q_al.len() >= 5
        && n_al.len() >= 5
        && length_plausible(q_al.len(), n_al.len())
    {
        best = best.max(similarity(&q_al, &n_al));
    }
    best
}

fn compact_title_alnum(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

fn update_best(score: f32, i: usize, best: &mut f32, best_idxs: &mut Vec<usize>) {
    if score > *best + 1e-6 {
        *best = score;
        best_idxs.clear();
        best_idxs.push(i);
    } else if (score - *best).abs() <= 1e-6 {
        best_idxs.push(i);
    }
}

fn apply_unique_extension(hits: &[(usize, f32)], best: &mut f32, best_idxs: &mut Vec<usize>) {
    if hits.len() != 1 {
        return;
    }
    let (i, score) = hits[0];
    if score > *best + 1e-6 {
        *best = score;
        best_idxs.clear();
        best_idxs.push(i);
    } else if (score - *best).abs() <= 1e-6 && !best_idxs.contains(&i) {
        best_idxs.push(i);
    }
}

fn core_pair_similarity(q: &str, q_compact: &str, core_norm: &str, core_compact: &str) -> f32 {
    let mut best = 0.0_f32;
    if length_plausible(q.len(), core_norm.len()) {
        best = best.max(similarity(q, core_norm));
    }
    if !q_compact.is_empty()
        && !core_compact.is_empty()
        && length_plausible(q_compact.len(), core_compact.len())
    {
        best = best.max(similarity(q_compact, core_compact));
    }
    best
}

fn build_title_ext(norm: &str) -> TitleExt {
    let mut ext = TitleExt::default();

    if let Some((prefix, rest)) = norm.rsplit_once(" - ") {
        let rest = rest.trim();
        if !prefix.trim().is_empty() && rest.chars().count() >= 8 {
            ext.dashed = Some((rest.to_string(), compact_title(rest)));
        }
    }

    if let Some((core, rest)) = norm.rsplit_once(" (") {
        if rest.ends_with(')') {
            let core = core.trim();
            if core.chars().count() >= 8 {
                ext.paren = Some((core.to_string(), compact_title(core)));
            }
        }
    }

    // `The Raindrop Flower ~jam-jam Remix~`
    if let Some(core) = tilde_remix_core(norm) {
        ext.tilde = Some((core.clone(), compact_title(&core)));
    }

    for core in mix_tail_cores(norm) {
        if core.chars().count() < 8 {
            continue;
        }
        // 믹스 꼬리 벗긴 뒤에도 괄호 부제가 있으면 본제만 추가
        if let Some((inner, rest)) = core.rsplit_once(" (") {
            if rest.ends_with(')') {
                let inner = inner.trim();
                if inner.chars().count() >= 8 {
                    ext.mix
                        .push((inner.to_string(), compact_title(inner)));
                }
            }
        }
        ext.mix.push((core.clone(), compact_title(&core)));
    }
    ext
}

/// `Title ~Parang Remix~` / `Title~jam-jam Remix~` → 본제만.
fn tilde_remix_core(norm: &str) -> Option<String> {
    let pos = norm.find('~')?;
    let core = norm[..pos].trim();
    let core_len = core.chars().count();
    // 영문은 오탐 방지로 8자+, 한글 본제(부여성 등)는 2자부터 허용
    let hangul = core.chars().filter(|&c| is_hangul_syllable(c)).count();
    let min_len = if hangul >= 2 { 2 } else { 8 };
    if core_len < min_len {
        return None;
    }
    let rest = norm[pos..].trim();
    if !looks_like_remix_tail(rest) {
        return None;
    }
    Some(core.to_string())
}

fn is_hangul_syllable(c: char) -> bool {
    matches!(c, '\u{AC00}'..='\u{D7A3}')
}

/// `덫 LeeZu` / `느낌 Kang…`처럼 **1~2글자** 한글 제목 뒤에 작곡가가 붙은 경우만 본제 추출.
/// (`운명의 Destiny` 같은 한글+영문 정식 제목은 건드리지 않는다.)
fn strip_trailing_latin_artist(q: &str) -> String {
    let trimmed = q.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let mut hangul = String::new();
    let mut seen_space = false;
    for c in trimmed.chars() {
        if is_hangul_syllable(c) {
            if seen_space {
                // 한글 단어가 둘 이상이면 정식 한글 제목으로 보고 스트립 안 함
                return trimmed.to_string();
            }
            hangul.push(c);
            if hangul.chars().count() > 2 {
                return trimmed.to_string();
            }
            continue;
        }
        if hangul.is_empty() {
            return trimmed.to_string();
        }
        if c.is_whitespace() {
            seen_space = true;
            continue;
        }
        if seen_space && c.is_ascii_alphabetic() {
            return hangul;
        }
        return trimmed.to_string();
    }
    trimmed.to_string()
}

fn looks_like_remix_tail(rest: &str) -> bool {
    let t = rest.trim();
    if t.is_empty() {
        return false;
    }
    let lower = t.to_ascii_lowercase();
    (t.starts_with('~') || t.starts_with('-'))
        && (lower.contains("remix")
            || lower.contains("mix")
            || lower.contains("edit")
            || lower.contains("ver")
            || t.matches('~').count() >= 2)
}

fn trim_compact_punct(s: &str) -> String {
    s.chars()
        .skip_while(|c| !c.is_alphanumeric())
        .collect::<String>()
        .trim_end_matches(|c: char| !c.is_alphanumeric())
        .to_string()
}

/// `Tekken Tag Tournament Piano Intro -Massive…` ← OCR `Tekken Tag Tournament`
fn catalog_prefix_similarity(q_compact: &str, n_compact: &str) -> f32 {
    let q = trim_compact_punct(q_compact);
    let n = trim_compact_punct(n_compact);
    let q_len = q.chars().count();
    if q_len < 10 || n.is_empty() {
        return 0.0;
    }
    let n_len = n.chars().count().max(1);
    let coverage = q_len as f32 / n_len as f32;
    if n.starts_with(&q) {
        let rest: String = n.chars().skip(q_len).collect();
        // OCR이 본제만 읽고 목록은 `~… Remix~` 꼬리인 경우 접두 감점 완화
        if looks_like_remix_tail(rest.trim_start()) {
            return 0.99;
        }
        return (0.90 + 0.10 * coverage).min(0.99);
    }
    // OCR 1~2글자 깨짐: 같은 길이 접두 창과 비교
    if n_len >= q_len {
        let window: String = n.chars().take(q_len).collect();
        let s = similarity(&q, &window);
        if s >= 0.90 {
            return (0.88 + 0.11 * s * coverage.max(0.35)).min(0.99);
        }
    }
    0.0
}

/// `…Piano Intro -Massive True Mix-` 같은 꼬리를 벗긴 본제와 비교.
fn mix_tail_cores(norm: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut cur = norm.to_string();
    loop {
        let trimmed = cur.trim().to_string();
        let Some(pos) = trimmed.rfind(" -") else {
            break;
        };
        let tail = trimmed[pos + 2..].trim().to_ascii_lowercase();
        if !(trimmed[pos + 2..].trim().ends_with('-')
            || tail.contains("mix")
            || tail.contains("edit")
            || tail.contains("ver")
            || tail.contains("remix"))
        {
            break;
        }
        cur = trimmed[..pos].trim().to_string();
        if cur.is_empty() {
            break;
        }
        out.push(cur.clone());
    }
    out
}

/// 정규화 점수가 같은 후보 중 OCR 원문 대소문자에 더 가까운 인덱스를 고른다.
fn pick_case_closest(query: &str, idxs: &[usize], titles: &[String]) -> usize {
    if idxs.len() == 1 {
        return idxs[0];
    }
    let q = query.trim();
    let mut best_i = idxs[0];
    let mut best_score = -1.0_f32;
    for &i in idxs {
        let title = &titles[i];
        if title == q {
            return i;
        }
        let score = case_similarity(q, title);
        if score > best_score {
            best_score = score;
            best_i = i;
        }
    }
    best_i
}

fn case_similarity(a: &str, b: &str) -> f32 {
    let aa: Vec<char> = a.chars().collect();
    let bb: Vec<char> = b.chars().collect();
    if aa.is_empty() || bb.is_empty() {
        return 0.0;
    }
    // 길이가 다르면 소문자 정렬 유사도로 폴백
    if aa.len() != bb.len() {
        return similarity(&normalize_title(a), &normalize_title(b)) * 0.5;
    }
    let mut same = 0_usize;
    for (ca, cb) in aa.iter().zip(bb.iter()) {
        if ca == cb {
            same += 1;
        }
    }
    same as f32 / aa.len() as f32
}

/// 비교용 자모 시퀀스: 한글 음절은 초·중·종성으로 풀고, 영숫자는 소문자로,
/// OCR에서 자주 섞이는 `l/I/1/|`→`i`, `0`→`o`로 접는다. 공백·문장부호는 버린다.
fn jamo_fold(s: &str) -> Vec<char> {
    const CHO: [char; 19] = [
        'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ',
        'ㅌ', 'ㅍ', 'ㅎ',
    ];
    const JUNG: [char; 21] = [
        'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ',
        'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
    ];
    const JONG: [char; 28] = [
        '\0', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ',
        'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
    ];
    let mut out = Vec::with_capacity(s.len());
    for c in s.chars().flat_map(char::to_lowercase) {
        if ('\u{AC00}'..='\u{D7A3}').contains(&c) {
            let k = c as u32 - 0xAC00;
            out.push(CHO[(k / 588) as usize]);
            out.push(JUNG[((k % 588) / 28) as usize]);
            if k % 28 != 0 {
                out.push(JONG[(k % 28) as usize]);
            }
        } else if c.is_alphanumeric() {
            out.push(match c {
                'l' | 'i' | '1' | '|' => 'i',
                '0' => 'o',
                other => other,
            });
        }
    }
    out
}

/// `needle` 전체를 `hay`의 어느 구간에 맞출 때의 최소 편집 거리 (앞뒤 남는 부분은 공짜).
fn semi_global_distance(needle: &[char], hay: &[char]) -> usize {
    let m = hay.len();
    let mut prev = vec![0_usize; m + 1];
    let mut cur = vec![0_usize; m + 1];
    for (i, &a) in needle.iter().enumerate() {
        cur[0] = i + 1;
        for j in 1..=m {
            let cost = usize::from(a != hay[j - 1]);
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev.into_iter().min().unwrap_or(needle.len())
}

/// 1 - levenshtein/max_len
pub fn similarity(a: &str, b: &str) -> f32 {
    if a == b {
        return 1.0;
    }
    if a.is_empty() || b.is_empty() {
        return 0.0;
    }
    let aa: Vec<char> = a.chars().collect();
    let bb: Vec<char> = b.chars().collect();
    let dist = levenshtein(&aa, &bb);
    let max_len = aa.len().max(bb.len()) as f32;
    1.0 - (dist as f32 / max_len)
}

fn levenshtein(a: &[char], b: &[char]) -> usize {
    let n = a.len();
    let m = b.len();
    if n == 0 {
        return m;
    }
    if m == 0 {
        return n;
    }
    let mut prev: Vec<usize> = (0..=m).collect();
    let mut cur = vec![0_usize; m + 1];
    for i in 1..=n {
        cur[0] = i;
        for j in 1..=m {
            let cost = if a[i - 1] == b[j - 1] { 0 } else { 1 };
            cur[j] = (prev[j] + 1)
                .min(cur[j - 1] + 1)
                .min(prev[j - 1] + cost);
        }
        std::mem::swap(&mut prev, &mut cur);
    }
    prev[m]
}

#[derive(Deserialize)]
struct UpcomingFile {
    songs: Vec<SongsEntry>,
}

/// 번들 `songs/upcoming.json`의 신곡 중 `known`(V-ARCHIVE 곡 목록)에 같은 제목이 없는 곡.
/// 파일이 없거나 읽지 못하면 빈 목록 (신곡이 없을 뿐 인식은 그대로).
fn load_upcoming_songs(songs_dir: &Path, known: &[SongsEntry]) -> Vec<SongsEntry> {
    let Ok(text) = fs::read_to_string(songs_dir.join(UPCOMING_FILE)) else {
        return Vec::new();
    };
    let Ok(file) = serde_json::from_str::<UpcomingFile>(text.trim_start_matches('\u{feff}')) else {
        return Vec::new();
    };
    let key = |name: &str| normalize_title(name.trim());
    let known: BTreeSet<String> = known.iter().filter_map(|r| r.name.as_deref()).map(key).collect();
    file.songs
        .into_iter()
        .filter(|row| row.name.as_deref().is_some_and(|n| !n.trim().is_empty() && !known.contains(&key(n))))
        .collect()
}

/// `.../hang2bot-data` 옆의 `songs` 폴더 (개발: app-data/songs, 번들: ocr-data/songs).
pub fn songs_dir_from_hang2bot(hang2bot_dir: &Path) -> PathBuf {
    hang2bot_dir
        .parent()
        .map(|d| d.join("songs"))
        .unwrap_or_else(|| PathBuf::from("songs"))
}

pub fn hang2bot_dir_from_models(models: &Path) -> PathBuf {
    // .../app-data/ocr-models → .../app-data/hang2bot-data (설치본: ocr-data/ocr-models → ocr-data/hang2bot-data)
    models
        .parent()
        .map(|d| d.join("hang2bot-data"))
        .unwrap_or_else(|| PathBuf::from("hang2bot-data"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn similarity_catches_one_kanji_typo() {
        let a = normalize_title("小緋絨(kohiodoshi)");
        let b = normalize_title("小緋縅(kohiodoshi)");
        assert!(similarity(&a, &b) >= FUZZY_MIN_SCORE, "{}", similarity(&a, &b));
    }

    #[test]
    fn datamosh_plus_normalizes() {
        assert_eq!(normalize_title("DATAMOSH++"), normalize_title("datamosh++"));
    }

    #[test]
    fn gregorius_pipe_stays() {
        assert!(normalize_title("Gregorius | Symphony").contains('|'));
    }

    #[test]
    fn upcoming_songs_join_the_catalog() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        assert!(cat.contains_title("INTO THE CHAOS"));
        let hit = cat.fuzzy_match("Sync-Holic (feat. VOYOON)").expect("sync-holic");
        assert_eq!(hit.title, "Sync-Holic (feat. VOYOON)");
    }

    #[test]
    fn loads_hang2bot_and_matches() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        assert!(cat.len() > 500);
        let hit = cat
            .fuzzy_match("小緋絨(kohiodoshi)")
            .expect("kohiodoshi");
        assert_eq!(hit.title, "小緋縅(kohiodoshi)");
        let hit = cat.fuzzy_match("DATAMOSH+++++++").expect("datamosh");
        assert_eq!(hit.title, "DATAMOSH++");
        let hit = cat
            .fuzzy_match("Showdown (LeeZu)")
            .expect("showdown");
        assert_eq!(hit.title, "Showdown (LeeZu)");
        let hit = cat
            .fuzzy_match("Right Back (TANUKI)")
            .expect("right back");
        assert_eq!(hit.title, "Right Back (TANUKI)");
        let hit = cat.fuzzy_match("Alone (Nauts)").expect("alone");
        assert_eq!(hit.title, "Alone (Nauts)");
        assert!(cat.fuzzy_match("zzzz-not-a-song-xxxxx").is_none());
        let hit = cat
            .fuzzy_match("카트라이더 E|,∃引|||三,|E Main theme ~CHUCK Remix~")
            .expect("kartrider anchor");
        assert!(hit.title.contains("카트라이더"));
        assert!(hit.title.contains("CHUCK Remix"));
        let hit = cat
            .fuzzy_match("E_,∃引___三,_E Main theme ~CHUCK Remix~")
            .expect("kartrider garbage ocr");
        assert!(hit.title.contains("CHUCK Remix"));
        let hit = cat.fuzzy_match("voldenuit").expect("voldenuit spaces");
        assert_eq!(hit.title, "v o l d e n u i t");
        let hit = cat
            .fuzzy_match("광명의 루:루라바다")
            .expect("gwangmyeong spaces");
        assert_eq!(hit.title, "광명의 루 : 루 라바다");
        let hit = cat
            .fuzzy_match("추격섬멸전~Wicked Frontie")
            .expect("wicked truncated");
        assert!(hit.title.contains("추격") && hit.title.contains("Wicked"));
        let hit = cat
            .fuzzy_match("本~Wicked Frontier Remix")
            .expect("wicked hangul-as-kanji");
        assert!(hit.title.contains("Wicked Frontier Remix"));
        let hit = cat.fuzzy_match("脳天直撃").expect("nouten");
        assert_eq!(hit.title, "脳天直撃");
    }

    #[test]
    fn partial_jamo_match_recovers_doubled_and_cut_titles() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../app-data/hang2bot-data");
        let Ok(catalog) = TitleCatalog::load(&dir) else {
            eprintln!("skip: hang2bot-data 없음");
            return;
        };
        // machine-data에서 실제로 읽힌 OCR 원문 → 정답
        let cases = [
            ("샘로으 보스~RVNB∆EKRemix 글로수급보스RVNBAEKREIX~", "섈로우 킵 보스 ~RVNBAEK Remix~"),
            ("시장의노(feat Ol a 시책의모a(ieat oA", "시작의 노래 (feat. YOUHA)"),
            ("추경 선명전 ~Wicked ErontierRemiv~ 수석심일선wickedFToitier Reimix~", "추격 섬멸전 ~Wicked Frontier Remix~"),
            ("카E라olt Masbun~Cosmograpb Remix 기트totasiiap~cosiogapiReimx", "카트라이더 Mashup ~Cosmograph Remix~"),
            ("카트라olt Masbun~Dure 1oo%Remix 기트to나asiapare toooReimx~", "카트라이더 Mashup ~Pure 100% Remix~"),
            ("칼튜랑입던크레이지아케이두번", "카트라이더, 크레이지아케이드, 버블파이터 Main theme ~CHUCK Remix~"),
            ("추격섬멸전icK", "추격 섬멸전 ~Wicked Frontier Remix~"),
            ("EALINGNIOVE", "FALLING IN LOVE"),
        ];
        for (ocr, want) in cases {
            let hit = catalog.fuzzy_match(ocr).unwrap_or_else(|| panic!("no match for {ocr}"));
            assert_eq!(hit.title, want, "{ocr}");
        }
        // 문장부호가 빠지거나 특수문자 뒤가 잘린 짧은 제목.
        for (ocr, want) in [("SAVE", "S.A.V.E"), ("ALTER/", "ALTER/ƏgØ")] {
            let hit = catalog.fuzzy_match(ocr).unwrap_or_else(|| panic!("no match for {ocr}"));
            assert_eq!(hit.title, want, "{ocr}");
        }
        // 선곡·결과 화면 잡음은 제목으로 받지 않는다.
        for junk in ["그그미그", "\u{201c}그텔미그미", "그분미그", "00000000000000000000000 그그미그"] {
            assert!(catalog.fuzzy_match(junk).is_none(), "{junk} should not match");
        }
    }

    #[test]
    fn compact_title_strips_spaces() {
        assert_eq!(compact_title("v o l d e n u i t"), "voldenuit");
        assert_eq!(
            compact_title(&normalize_title("광명의 루 : 루 라바다")),
            compact_title(&normalize_title("광명의 루:루라바다"))
        );
    }

    #[test]
    fn ambiguous_titles_match_composer_ocr() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        assert!(cat.is_ambiguous_title("Alone"));
        assert!(!cat.is_ambiguous_title("DATAMOSH++"));
        assert_eq!(
            cat.match_composer("Alone", "Marshmello\nBPM 142").as_deref(),
            Some("Marshmello")
        );
        assert_eq!(
            cat.match_composer("Alone", "natus").as_deref(),
            Some("Nauts")
        );
        assert_eq!(
            cat.match_composer("Showdown", "LeeZu").as_deref(),
            Some("LeeZu")
        );
        assert_eq!(
            cat.match_composer("STOP", "3rd Coast").as_deref(),
            Some("3rd Coast")
        );
    }

    #[test]
    fn hello_apostrophe_variants_score_high() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        for q in ["Hell'o", "Hell’o", "Hello", "HELL'O"] {
            let hit = cat.fuzzy_match(q).unwrap_or_else(|| panic!("{q}"));
            assert_eq!(hit.title, "Hell'o", "{q} → {}", hit.title);
            assert!(
                hit.score >= 0.95,
                "{q} score {} too low",
                hit.score
            );
        }
    }

    #[test]
    fn burn_it_down_case_tiebreak() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        assert!(cat.is_ambiguous_title("Burn It Down"));
        assert!(cat.is_ambiguous_title("Burn it Down"));
        let pure = cat.fuzzy_match("Burn It Down").expect("pure casing");
        assert_eq!(pure.title, "Burn It Down");
        let remi = cat.fuzzy_match("Burn it Down").expect("remi casing");
        assert_eq!(remi.title, "Burn it Down");
        assert_eq!(
            cat.format_ambiguous("Burn It Down", "Pure 100%"),
            "Burn It Down"
        );
        assert_eq!(
            cat.format_ambiguous("Burn it Down", "P'sycho-Remi"),
            "Burn it Down"
        );
    }

    #[test]
    fn nb_rangers_destiny_matches_without_prefix() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        let hit = cat
            .fuzzy_match("운명의 Destiny")
            .expect("운명의 Destiny");
        assert_eq!(hit.title, "NB RANGERS - 운명의 Destiny");
        assert!(
            hit.score >= 0.95,
            "expected high suffix score, got {}",
            hit.score
        );
    }

    #[test]
    fn dashed_suffix_skipped_when_prefix_collides() {
        // 본제는 같고 접두만 다르면 suffix 가산을 쓰지 않는다.
        let titles = [
            "Alpha - Shared Body",
            "Beta - Shared Body",
            "Unrelated Song",
        ];
        let norms: Vec<String> = titles.iter().map(|t| normalize_title(t)).collect();
        let q = normalize_title("Shared Body");
        let q_compact = compact_title(&q);
        let mut dashed_hits = Vec::new();
        for (i, norm) in norms.iter().enumerate() {
            let ext = build_title_ext(norm);
            let Some((rn, rc)) = &ext.dashed else {
                continue;
            };
            let d = core_pair_similarity(&q, &q_compact, rn, rc);
            if d >= FUZZY_MIN_SCORE {
                dashed_hits.push((i, d));
            }
        }
        assert_eq!(dashed_hits.len(), 2, "both prefixes should hit");
        // 유일하지 않으므로 fuzzy_match 경로에서는 가산 안 함 → 여기선 충돌만 확인
    }

    #[test]
    fn tilde_remix_cores_match_short_ocr() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        let rain = cat
            .fuzzy_match("the raindrop flower")
            .expect("raindrop");
        assert_eq!(rain.title, "The Raindrop Flower ~jam-jam Remix~");
        assert!(
            rain.score >= 0.98,
            "raindrop score {}",
            rain.score
        );
        let azure = cat
            .fuzzy_match("the tune of the azure light")
            .expect("azure");
        assert_eq!(azure.title, "The Tune of the Azure Light ~Parang Remix~");
        assert!(
            azure.score >= 0.98,
            "azure score {}",
            azure.score
        );
        let buyeo = cat.fuzzy_match("부여성").expect("부여성 core");
        assert_eq!(buyeo.title, "부여성 ~Blosso Remix~");
        assert!(buyeo.score >= 0.98, "부여성 score {}", buyeo.score);
        let blossom = cat
            .fuzzy_match("부여성 ~Blossom Remix~")
            .expect("blossom typo");
        assert_eq!(blossom.title, "부여성 ~Blosso Remix~");
        assert!(
            blossom.score >= 0.98,
            "blossom score {}",
            blossom.score
        );
    }

    #[test]
    fn short_hangul_titles_survive_artist_leak() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        for (q, want) in [
            ("느낌", "느낌"),
            ("덫", "덫"),
            ("느낌 Kang Eun Soo", "느낌"),
            ("덫\nLeeZu", "덫"),
            ("덫 LeeZu", "덫"),
        ] {
            let hit = cat.fuzzy_match(q).unwrap_or_else(|| panic!("miss {q}"));
            assert_eq!(hit.title, want, "{q} → {}", hit.title);
            assert!(
                hit.score >= 0.98,
                "{q} score {}",
                hit.score
            );
        }
    }

    #[test]
    fn tekken_and_yodeling_match_short_ocr() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../app-data/hang2bot-data");
        let cat = TitleCatalog::load(&dir).expect("hang2bot");
        let tekken = cat
            .fuzzy_match("Tekken Tag Tournament")
            .expect("tekken");
        assert!(
            tekken.title.contains("Tekken Tag Tournament"),
            "{}",
            tekken.title
        );
        assert!(
            tekken.score >= 0.90,
            "tekken score {}",
            tekken.score
        );
        let yodel = cat
            .fuzzy_match("Yodeling in meadow hill")
            .expect("yodel");
        assert_eq!(yodel.title, "Yodeling in meadow hill (Hidden Retreat)");
        assert!(
            yodel.score >= 0.95,
            "yodel score {}",
            yodel.score
        );
        // 2줄 OCR이 앞부분만 읽은 경우
        let tekken_short = cat.fuzzy_match("TEKKEN TAG TOURNAMENT").expect("tekken caps");
        assert!(
            tekken_short.score >= 0.90,
            "tekken caps score {}",
            tekken_short.score
        );
    }
}
