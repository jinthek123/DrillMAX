//! OCR 모델·곡 데이터 경로(app-data / 설치본 ocr-data)와 개발용 dev-data 경로.

use super::*;

pub(crate) fn find_dev_data(start: &Path) -> Option<PathBuf> {
    start
        .ancestors()
        .map(|dir| dir.join(DEV_DATA_DIR))
        .find(|path| path.is_dir())
}

pub(crate) fn dev_data_dir() -> Result<PathBuf, String> {
    let from_crate = find_dev_data(Path::new(env!("CARGO_MANIFEST_DIR")));
    let from_cwd = std::env::current_dir()
        .ok()
        .and_then(|cwd| find_dev_data(&cwd));
    from_crate
        .or(from_cwd)
        .ok_or_else(|| "DrillMAX-dev-data 폴더를 찾지 못했습니다".to_string())
}

/// 설치본에 함께 들어가는 OCR 모델·곡 목록 (`tauri.conf.json` bundle.resources).
/// 앱 저장소의 `app-data`와 같은 하위 구조라 `hang2bot_dir_from_models`가 그대로 통한다.
pub(crate) const BUNDLED_OCR_DATA_DIR: &str = "ocr-data";
/// 앱 저장소 안의 원본 데이터 (`DrillMAX-app/app-data`: ocr-models · hang2bot-data · songs · jackets)
const APP_DATA_DIR: &str = "app-data";
pub(crate) static RESOURCE_DIR: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();

/// 앱 시작 때 Tauri resource 폴더를 알려 준다. 설치본은 OCR 모델을 여기서 읽는다.
pub fn set_resource_dir(dir: PathBuf) {
    let _ = RESOURCE_DIR.set(dir);
}

/// 개발 PC는 앱 저장소의 `app-data`(원본), 설치본은 resource 폴더의 `ocr-data` 복사본.
pub fn ocr_models_dir() -> Result<PathBuf, String> {
    let source = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join(APP_DATA_DIR)
        .join(OCR_MODELS_DIR);
    if source.is_dir() {
        return Ok(source);
    }
    RESOURCE_DIR
        .get()
        .map(|dir| dir.join(BUNDLED_OCR_DATA_DIR).join(OCR_MODELS_DIR))
        .filter(|dir| dir.is_dir())
        .ok_or_else(|| "OCR 모델 폴더를 찾지 못했습니다 (app-data 또는 설치 폴더의 ocr-data)".to_string())
}

/// 머신 학습/실험용 스크린샷. GitHub에 올리지 않는 로컬 데이터.
pub fn machine_data_dir() -> Result<PathBuf, String> {
    Ok(dev_data_dir()?.join(MACHINE_DATA_DIR))
}

#[cfg(test)]
pub(crate) fn machine_sample(name: &str) -> Option<PathBuf> {
    let root = machine_data_dir().ok()?;
    let direct = root.join(name);
    if direct.is_file() {
        return Some(direct);
    }
    // Type4 골든: machine-data/ROI4/<name>
    let nested = root.join("ROI4").join(name);
    nested.is_file().then_some(nested)
}
