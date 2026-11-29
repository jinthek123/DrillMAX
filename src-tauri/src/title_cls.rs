//! 제목 칸 분류 모델 (ROI1~6 통합).
//!
//! 제목은 모든 화면에서 같은 폰트·거의 같은 글자 크기라 모델 하나로 읽는다.
//! 학습 도구·데이터는 정리했고 모델 파일(app-data/ocr-models/title_cls.onnx)만 남겼다. 작은 CNN.
//! 입력은 1920×1080 기준으로 자른 제목 칸이고, 출력은 곡 제목별 확률이다.
//! 라벨 파일에 `canvas`가 없으면 예전 ROI3 전용 모델처럼 칸을 그대로 늘려 넣는다.
//! 확률이 낮으면(새 곡, 가려진 화면) 호출한 쪽이 기존 OCR로 넘어간다.

use std::path::Path;
use std::sync::Mutex;

use image::imageops::{self, FilterType};
use image::RgbaImage;
use ort::session::Session;
use ort::value::Tensor;

pub const MODEL_FILE: &str = "title_cls.onnx";
pub const LABELS_FILE: &str = "title_cls_labels.json";

pub struct TitleClassifier {
    session: Mutex<Session>,
    labels: Vec<String>,
    width: u32,
    height: u32,
    /// (너비, 높이). 있으면 통합 모델 (모든 화면 제목 칸).
    canvas: Option<(u32, u32)>,
}

/// train_title_all.py `letterbox`와 같다: 넘치면 세로 가운데·왼쪽만 남기고,
/// 캔버스 왼쪽·세로 가운데에 붙이며 나머지는 크롭 평균색으로 채운다.
fn letterbox(crop: &RgbaImage, cw: u32, ch: u32) -> RgbaImage {
    let (w, h) = crop.dimensions();
    let top = h.saturating_sub(ch) / 2;
    let (w, h) = (w.min(cw), h.min(ch));
    let view = imageops::crop_imm(crop, 0, top, w, h).to_image();
    let mut sum = [0u64; 3];
    for p in view.pixels() {
        for c in 0..3 {
            sum[c] += p[c] as u64;
        }
    }
    let n = (w as u64 * h as u64).max(1);
    let mean = image::Rgba([(sum[0] / n) as u8, (sum[1] / n) as u8, (sum[2] / n) as u8, 255]);
    let mut out = RgbaImage::from_pixel(cw, ch, mean);
    imageops::replace(&mut out, &view, 0, ((ch - h) / 2) as i64);
    out
}

impl TitleClassifier {
    /// 모델 파일이 없으면 `Ok(None)` (분류 없이 OCR만 쓴다).
    pub fn load(models: &Path, threads: usize) -> Result<Option<Self>, String> {
        let model = models.join(MODEL_FILE);
        let labels = models.join(LABELS_FILE);
        if !model.is_file() || !labels.is_file() {
            return Ok(None);
        }
        let meta: serde_json::Value = serde_json::from_str(
            std::fs::read_to_string(&labels).map_err(|e| e.to_string())?.trim_start_matches('\u{feff}'),
        )
        .map_err(|e| e.to_string())?;
        let input = meta["input"].as_array().ok_or("title_cls_labels.json: input")?;
        let height = input.first().and_then(|v| v.as_u64()).ok_or("input h")? as u32;
        let width = input.get(1).and_then(|v| v.as_u64()).ok_or("input w")? as u32;
        // 통합 모델: 1080p 기준 크롭을 이 캔버스(높이, 너비)에 왼쪽 정렬로 붙인 뒤 줄인다.
        let canvas = meta["canvas"].as_array().and_then(|c| {
            Some((c.get(1)?.as_u64()? as u32, c.first()?.as_u64()? as u32))
        });
        let labels: Vec<String> = meta["labels"]
            .as_array()
            .ok_or("title_cls_labels.json: labels")?
            .iter()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect();
        // OCR 엔진(oar-ocr)과 같은 ONNX Runtime 환경을 같이 쓴다.
        let env = oar_ocr::core::inference::initialize_ort_environment().map_err(|e| e.to_string())?;
        let session = Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_intra_threads(threads)
            .map_err(|e| e.to_string())?
            .commit_from_file(&model)
            .map_err(|e| format!("{MODEL_FILE}: {e}"))?;
        Ok(Some(Self { session: Mutex::new(session), labels, width, height, canvas }))
    }

    /// 제목 칸 이미지(1920×1080 기준 크롭) → (제목, 확률). 학습과 같게 RGB 0~1, `[1,3,H,W]`.
    pub fn classify(&self, crop: &RgbaImage) -> Option<(&str, f32)> {
        let boxed;
        let src = match self.canvas {
            Some((cw, ch)) => {
                boxed = letterbox(crop, cw, ch);
                &boxed
            }
            None => crop,
        };
        let small = imageops::resize(src, self.width, self.height, FilterType::Triangle);
        let (w, h) = (self.width as usize, self.height as usize);
        let mut data = vec![0f32; 3 * w * h];
        for (x, y, p) in small.enumerate_pixels() {
            let i = y as usize * w + x as usize;
            for c in 0..3 {
                data[c * w * h + i] = p[c] as f32 / 255.0;
            }
        }
        let input = Tensor::from_array(([1usize, 3, h, w], data)).ok()?;
        let mut session = self.session.lock().ok()?;
        let outputs = session.run(ort::inputs!["x" => input]).ok()?;
        let (_, probs) = outputs["prob"].try_extract_tensor::<f32>().ok()?;
        let (best, &p) = probs.iter().enumerate().max_by(|a, b| a.1.total_cmp(b.1))?;
        Some((self.labels.get(best)?.as_str(), p))
    }
}
