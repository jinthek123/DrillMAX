//! 개발자용 이미지 분석: `DrillMAX-dev-data/IMAGE-SOLUTION/index.html`을 앱의 로컬 브리지
//! (`http://localhost:5174/dev/`)에서 열고, 올린 스크린샷을 앱과 같은 경로(process_analyze)로 분석한다.
//! 개발 데이터 폴더(DrillMAX-dev-data)가 있는 PC에서만 열린다 (배포 앱 사용자에겐 없음).

use super::*;

/// 개발자 페이지가 있는 폴더.
pub const SOLUTION_DIR: &str = "IMAGE-SOLUTION";
/// 페이지에 보여 줄 화면 크기 (1920×1080을 줄인 JPEG)
const PAGE_IMAGE_WIDTH: u32 = 1280;
const PAGE_IMAGE_HEIGHT: u32 = 720;
const PAGE_IMAGE_QUALITY: u8 = 85;

pub fn analyze_solution_dir() -> Result<PathBuf, String> {
    Ok(dev_data_dir()?.join(SOLUTION_DIR))
}

/// 개발자 페이지(index.html) 내용. 개발 데이터 폴더가 없으면 Err.
pub fn analyze_solution_page() -> Result<String, String> {
    let path = analyze_solution_dir()?.join("index.html");
    fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DevAnalyzeResult {
    pub report: AnalyzeReport,
    /// 분석에 걸린 시간 (이미지 읽기 제외, Home/Insert 0.8s 목표와 같은 구간)
    pub seconds: f32,
    /// 1280×720 JPEG data URL (칸 박스 배경)
    pub image: String,
}

/// 올린 이미지 한 장을 앱과 똑같이 분석한다. 인식 엔진은 Home/Insert와 같은 것을 쓴다.
/// `gear`: 페이지에서 고른 기어 (화면만으로 L/C/R을 알 수 없을 때가 있다).
/// `hard_judgement`: 페이지의 하판 켜기/끄기 (판정 뱃지가 없는 화면에서 판정을 정한다).
pub fn analyze_image_bytes(bytes: &[u8], gear: Gear, hard_judgement: bool) -> Result<DevAnalyzeResult, String> {
    machine_data_dir()?; // 개발 PC에서만
    let img = image::load_from_memory(bytes)
        .map_err(|e| format!("이미지를 읽지 못했습니다: {e}"))?
        .to_rgba8();
    let screen = roi::normalize_screen(&img).into_owned();
    let mut engine = ENGINE.lock().unwrap_or_else(|e| e.into_inner());
    if engine.is_none() {
        *engine = Some(Engine::load(&ocr_models_dir()?)?);
    }
    let t = std::time::Instant::now();
    let report = with_gear(gear, || {
        with_hard_judgement(hard_judgement, || process_analyze(engine.as_ref().expect("loaded above"), &screen))
    });
    let seconds = t.elapsed().as_secs_f32();
    drop(engine);
    let small = image::imageops::resize(
        &screen,
        PAGE_IMAGE_WIDTH,
        PAGE_IMAGE_HEIGHT,
        image::imageops::FilterType::Triangle,
    );
    let rgb = image::DynamicImage::ImageRgba8(small).to_rgb8();
    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, PAGE_IMAGE_QUALITY)
        .encode_image(&rgb)
        .map_err(|e| e.to_string())?;
    Ok(DevAnalyzeResult {
        report,
        seconds,
        image: format!("data:image/jpeg;base64,{}", base64_encode(&jpeg)),
    })
}
