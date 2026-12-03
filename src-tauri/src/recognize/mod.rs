use std::path::Path;

use image::{DynamicImage, RgbaImage};
use oar_ocr::core::config::{OrtExecutionProvider, OrtSessionConfig};
use oar_ocr::predictors::TextRecognitionPredictor;
use once_cell::sync::Lazy;
use regex::Regex;
use serde::Serialize;

use crate::catalog::TitleCatalog;
use crate::roi::{self, ComboMark, Method, Rect, RoiFrame};

mod ocr;
mod signals;
mod jacket;
mod title;
mod fields;
mod text;
mod difficulty;
mod combo;
mod versus;

pub use ocr::*;
pub use signals::*;
pub use jacket::*;
pub use title::*;
pub use fields::*;
pub use text::*;
use difficulty::*;
pub use combo::*;
pub use versus::*;

/// 일반(영·일·특수문자). Tiny는 일본어 미지원·복잡 한자·Ø·6버튼에서 자주 실패한다.
pub const SMALL_MODEL: &str = "pp-ocrv6_small_rec.onnx";
pub const SMALL_DICT: &str = "ppocrv6_dict.txt";
/// 한글 전용. 긴 영문 부제와 섞이면 왼쪽만 잘라 돌린다.
pub const KOREAN_MODEL: &str = "korean_pp-ocrv5_mobile_rec.onnx";
pub const KOREAN_DICT: &str = "ppocrv5_korean_dict.txt";

/// 선택 칸 = 바탕색이 나머지 칸 평균과 확연히 다른 칸.
/// score = RGB거리(peer 평균) + max(0, 밝기 차이). 글자색은 쓰지 않는다.
const SELECTED_SCORE_MIN: f64 = 20.0;
const SELECTED_SCORE_MARGIN: f64 = 10.0;
/// MAX COMBO 아이콘이 있으면 밝은 픽셀이 칸의 20% 안팎, 빈 칸은 0%.
const ICON_BRIGHT_LUMA: f64 = 100.0;
const ICON_BRIGHT_RATIO: f64 = 0.05;
/// FREE MATCH 원형 F: 크롭 왼쪽에서 흰 원·어두운 초록 획 비율.
const FREE_MATCH_F_LEFT: f64 = 0.40;
const FREE_MATCH_WHITE_MIN: f64 = 0.10;
const FREE_MATCH_GREEN_MIN: f64 = 0.15;
/// Type 1 왼쪽 패널 작곡가 줄 (동명곡 구분용).
const COMPOSER_ROI1: Rect = Rect::new(84, 300, 300, 50);
/// Type 2 결과창 제목 아래 작곡가 줄.
const COMPOSER_ROI2: Rect = Rect::new(780, 56, 480, 36);
/// Type 3 Open Match: 제목 1~2줄에 따라 작곡가 y가 밀리므로 세로로 넓게.
/// ambiguous일 때만 OCR한다 (`disambiguate_duplicate_title`).
const COMPOSER_ROI3: Rect = Rect::new(60, 302, 380, 40);
/// Type 3 좌측 패널 큰 제목 (리스트 선택 하이라이트 OCR 실패 시 폴백).
/// 작곡가 스트립(y=290) 바로 위. CLEAR PASS 뱃지(더 위)는 피한다.
const TITLE_LEFT_ROI3: Rect = Rect::new(54, 245, 520, 44);
/// Type 4 멀티 결과 헤더 작곡가. ambiguous일 때만 OCR.
const COMPOSER_ROI4: Rect = Rect::new(771, 47, 752, 35);
/// Type6 2인 결과 헤더 작곡가. ambiguous일 때만 OCR.
const COMPOSER_ROI5: Rect = Rect::new(771, 47, 752, 35);
const COMPOSER_ROI6: Rect = Rect::new(771, 47, 555, 35);
/// 라운드 결과(ROI8) 패널 작곡가 줄. 가운데 패널(L·R)과 왼쪽 패널(C).
const COMPOSER_ROI8: Rect = Rect::new(832, 198, 347, 32);
const COMPOSER_ROI8_C: Rect = Rect::new(176, 199, 345, 28);

/// PP-OCRv6 Small(범용) + 한국어 v5(한글) + 행이봇 제목 fuzzy.
/// OCR 세션당 연산 스레드. 측정용으로 `DRILLMAX_OCR_THREADS`로 바꿀 수 있다.
const OCR_THREADS: usize = 2;

fn ocr_threads() -> usize {
    std::env::var("DRILLMAX_OCR_THREADS")
        .ok()
        .and_then(|v| v.parse().ok())
        .filter(|n| (1..=16).contains(n))
        .unwrap_or(OCR_THREADS)
}

pub struct Engine {
    general: TextRecognitionPredictor,
    korean: TextRecognitionPredictor,
    catalog: TitleCatalog,
    /// 동명곡 목록(ambiguous-titles.json)·번들 songs.json이 있는 폴더. 곡 목록을 다시 읽을 때 쓴다.
    catalog_dir: std::path::PathBuf,
    /// ROI3 제목 칸 분류 모델. 파일이 없으면 None (OCR만).
    title_cls: Option<crate::title_cls::TitleClassifier>,
}

impl Engine {
    pub fn load(models: &Path) -> Result<Self, String> {
        // CPU만, 세션당 연산 스레드 2 (Home/Insert 0.8s 목표와 메모리 사이 절충), mem_pattern off.
        let ort = OrtSessionConfig::new()
            .with_execution_providers(vec![OrtExecutionProvider::CPU])
            .with_intra_threads(ocr_threads())
            .with_inter_threads(1)
            .with_parallel_execution(false)
            .with_memory_pattern(false);
        let build = |model: &str, dict: &str| {
            TextRecognitionPredictor::builder()
                .dict_path(models.join(dict))
                .with_ort_config(ort.clone())
                .build(models.join(model))
                .map_err(|e| format!("{model}: {e}"))
        };
        let hang2 = crate::catalog::hang2bot_dir_from_models(models);
        Ok(Self {
            general: build(SMALL_MODEL, SMALL_DICT)?,
            korean: build(KOREAN_MODEL, KOREAN_DICT)?,
            catalog: TitleCatalog::load(&hang2)?,
            catalog_dir: hang2,
            title_cls: crate::title_cls::TitleClassifier::load(models, ocr_threads())?,
        })
    }

    /// 곡 목록(songs.json)을 다시 읽는다. 최신 서열표를 받은 직후 OCR 모델은 그대로 두고 이름만 바꾼다.
    pub fn reload_catalog(&mut self) -> Result<usize, String> {
        self.catalog = TitleCatalog::load(&self.catalog_dir)?;
        Ok(self.catalog.len())
    }

    fn general_text(&self, image: &RgbaImage) -> Option<String> {
        read_text(&self.general, image).map(|t| clean_ocr(&t))
    }

    fn korean_text(&self, image: &RgbaImage) -> Option<String> {
        read_text(&self.korean, image).map(|t| clean_ocr(&t))
    }

    /// 분석/디버그: 제목 fuzzy 결과 (표시 제목, 점수).
    pub fn catalog_fuzzy(&self, query: &str) -> Option<(String, f32)> {
        self.catalog
            .fuzzy_match(query)
            .map(|h| (h.title, h.score))
    }
}

#[derive(Debug, Default, Clone, Serialize)]
pub struct Roi1Values {
    pub button: Option<u8>,
    pub difficulty: Option<&'static str>,
    pub title: Option<String>,
    /// fuzzy 적용 전 OCR 원문.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_ocr: Option<String>,
    /// fuzzy 유사도 0.0~1.0. 매칭 실패면 없음.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_score: Option<f32>,
    /// 정확도 × 100 (`99.86%` → 9986).
    pub rate: Option<u32>,
    pub combo: Option<ComboMark>,
    /// 판정 모드 `NM` / `HD`(하판) / `MX`(맥저). 없으면 NM. 화면에 판정 뱃지가 있는 유형(ROI8)에서만 읽는다.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub judge: Option<&'static str>,
}

impl Roi1Values {
    /// 칸 이름별로 파일명에 넣을 값. 읽지 못한 칸은 `unknown`.
    pub fn label(&self, field: &str) -> String {
        let value = match field {
            "button" => self.button.map(|b| format!("{b}B")),
            "difficulty" => self.difficulty.map(str::to_string),
            "title" => self.title.clone(),
            "rate" => self.rate.map(format_rate),
            "max_combo" => self.combo.map(|c| {
                match c {
                    ComboMark::PerfectPlay => "PP",
                    ComboMark::MaxCombo => "MC",
                    ComboMark::None => "NONE",
                }
                .to_string()
            }),
            _ => None,
        };
        value.unwrap_or_else(|| "unknown".to_string())
    }
}

pub fn format_rate(hundredths: u32) -> String {
    format!("{}.{:02}", hundredths / 100, hundredths % 100)
}

/// 제목 크롭 한 장만 읽을 때(검증·예시용). fuzzy 적용 후 제목.
/// Alone은 전체 화면이 없으면 작곡가를 못 붙인다.
pub fn ocr_title(engine: &Engine, image: &RgbaImage) -> Option<String> {
    read_title(engine, image, None, COMPOSER_ROI1).0
}

/// 분석 탭용: (fuzzy 제목, OCR 원문, score). 화면이 있으면 Open Match 작곡가 ROI.
pub fn read_title_debug(
    engine: &Engine,
    image: &RgbaImage,
    screen: Option<&RgbaImage>,
) -> (Option<String>, Option<String>, Option<f32>) {
    let composer = if screen.is_some() {
        COMPOSER_ROI3
    } else {
        COMPOSER_ROI1
    };
    read_title(engine, image, screen, composer)
}

/// 분석 탭용 rate 파서.
pub fn parse_rate_debug(text: &str) -> Option<u32> {
    parse_rate(text)
}

/// 분석 탭용 버튼 파서 (OCR 텍스트 재사용).
pub fn parse_button_debug(text: &str) -> Option<u8> {
    parse_button(text)
}

/// 버튼 크롭에서 4/5/6/8만 뽑을 때(검증·예시용).
pub fn ocr_button(engine: &Engine, image: &RgbaImage) -> Option<u8> {
    engine.general_text(image).as_deref().and_then(parse_button)
}

/// ROI1과 같은 선택칸(바탕색 대비) 난이도. `labels`는 보통 `NM`/`HD`/`MX`/`SC`.
pub fn ocr_selected_difficulty(
    engine: &Engine,
    image: &RgbaImage,
    labels: &[&'static str],
) -> Option<&'static str> {
    read_difficulty(engine, image, labels)
}

/// Type3 등: 칸 OCR 없이 색 선택 인덱스만.
pub fn selected_difficulty_slot(
    image: &RgbaImage,
    labels: &[&'static str],
) -> Option<&'static str> {
    read_difficulty_slot_only(image, labels)
}

/// 동명곡이면 true. ROI3 작곡가 OCR은 이때만 탄다.
/// 행이봇 곡 목록에 있는 정식 제목인지.
pub fn is_catalog_title(engine: &Engine, title: &str) -> bool {
    engine.catalog.contains_title(title)
}

pub fn is_ambiguous_title(engine: &Engine, title: &str) -> bool {
    engine.catalog.is_ambiguous_title(title)
}

/// 동명곡 후보 (작곡가, BPM 표기). 동명곡이 아니면 빈 목록.
pub fn ambiguous_versions(engine: &Engine, title: &str) -> Vec<(String, Option<String>)> {
    engine.catalog.ambiguous_versions(title)
}

/// 동명곡 제목 + 작곡가 → 앱이 저장하는 제목 표기 (`Title (Composer)` 또는 작곡가별 정식 제목).
pub fn format_ambiguous_title(engine: &Engine, title: &str, composer: &str) -> String {
    engine.catalog.format_ambiguous(title, composer)
}

/// 화면 작곡가 스트립 OCR → 동명곡 후보 중 매칭. ambiguous가 아니면 None.
pub fn match_composer_from_screen(
    engine: &Engine,
    screen: &RgbaImage,
    title: &str,
    composer_roi: Rect,
) -> Option<String> {
    if !engine.catalog.is_ambiguous_title(title) {
        return None;
    }
    composer_from_screen(engine, screen, title, composer_roi)
}

/// Open Match 동명 구분용 작곡가 스트립 (1920×1080).
pub fn composer_roi3() -> Rect {
    COMPOSER_ROI3
}

/// 디버그/실험용 원문 OCR.
pub fn ocr_debug_text(engine: &Engine, image: &RgbaImage) -> Option<String> {
    engine.general_text(image)
}

#[cfg(test)]
mod tests;
