use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicI32, Ordering},
        Mutex,
    },
};

use image::RgbaImage;
use serde::Serialize;
use tauri::{AppHandle, Emitter, EventTarget};
use xcap::{Monitor, Window};

use crate::recognize::{self, Engine, Roi1Values};
use crate::roi::{self, AspectRatio, Method, Prep, Rect, RoiFrame};

mod store;
mod screen;
mod record;
mod analyze;
mod classify;
mod solution;

pub use store::*;
pub use solution::*;
pub use screen::*;
pub use record::*;
pub use analyze::*;
use classify::*;

static BUSY: AtomicBool = AtomicBool::new(false);
static ENGINE: Mutex<Option<Engine>> = Mutex::new(None);
/// -1 = 자동(포커스 창 → 주 모니터), 0+ = Monitor::all() 0-based 인덱스
static CAPTURE_DISPLAY_INDEX: AtomicI32 = AtomicI32::new(-1);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CaptureDisplayInfo {
    /// 1-based 디스플레이 번호
    pub index: u32,
    pub name: String,
    pub primary: bool,
    pub width: u32,
    pub height: u32,
}

pub fn list_capture_displays() -> Result<Vec<CaptureDisplayInfo>, String> {
    let monitors = Monitor::all().map_err(|e| e.to_string())?;
    let mut out = Vec::with_capacity(monitors.len());
    for (i, monitor) in monitors.into_iter().enumerate() {
        let name = monitor
            .friendly_name()
            .or_else(|_| monitor.name())
            .unwrap_or_else(|_| format!("디스플레이 {}", i + 1));
        out.push(CaptureDisplayInfo {
            index: (i + 1) as u32,
            name,
            primary: monitor.is_primary().unwrap_or(false),
            width: monitor.width().unwrap_or(0),
            height: monitor.height().unwrap_or(0),
        });
    }
    Ok(out)
}

/// `display` 0 = 자동, 1+ = 디스플레이 번호
pub fn set_capture_display_index(display: i32) {
    if display <= 0 {
        CAPTURE_DISPLAY_INDEX.store(-1, Ordering::Release);
    } else {
        CAPTURE_DISPLAY_INDEX.store(display - 1, Ordering::Release);
    }
}

pub fn capture_display_index() -> i32 {
    let idx = CAPTURE_DISPLAY_INDEX.load(Ordering::Acquire);
    if idx < 0 {
        0
    } else {
        idx + 1
    }
}

const DEV_DATA_DIR: &str = "DrillMAX-dev-data";
const OCR_MODELS_DIR: &str = "ocr-models";
const MACHINE_DATA_DIR: &str = "machine-data";
const CAPTURE_RESULT_EVENT: &str = "capture-result";
const CAPTURE_NOTICE_EVENT: &str = "capture-notice";

/// 인식에 쓸 곡 목록 파일(`data/api-data/songs.json`)을 정하고, 실행 중인 인식 엔진의 곡 이름도 바로 바꾼다.
/// 파일이 쓸 만하지 않으면 바꾸지 않는다. 반환: 곡 수
pub fn use_song_catalog_file(path: &std::path::Path) -> Result<usize, String> {
    let text = std::fs::read_to_string(path).map_err(|e| format!("{}: {e}", path.display()))?;
    let count = crate::catalog::validate_songs_json(&text)?;
    crate::catalog::set_songs_override(Some(path.to_path_buf()));
    let mut engine = ENGINE.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(engine) = engine.as_mut() {
        engine.reload_catalog()?;
    }
    Ok(count)
}

/// 앱 시작 뒤 인식 엔진을 올리기까지 기다리는 시간
const WARM_UP_DELAY_MS: u64 = 1000;

/// 앱 시작 직후 OCR 엔진을 미리 올려 둔다. 첫 Home/Insert가 모델 로딩을 기다리지 않게.
pub fn warm_up_engine() {
    std::thread::spawn(|| {
        // 앱 창이 먼저 뜨고 나서 모델을 올린다 (시작 직후 PC가 바쁘지 않게).
        // 그 전에 Insert를 누르면 그쪽에서 바로 올리므로 기다림은 같다.
        std::thread::sleep(std::time::Duration::from_millis(WARM_UP_DELAY_MS));
        let mut engine = ENGINE.lock().unwrap_or_else(|e| e.into_inner());
        if engine.is_none() {
            match ocr_models_dir().and_then(|dir| Engine::load(&dir)) {
                Ok(e) => *engine = Some(e),
                Err(e) => eprintln!("[drillmax-ocr] warm-up: {e}"),
            }
        }
    });
}

fn capture_screen_once() -> Result<Outcome, String> {
    let screen = capture_screen()?;
    let mut engine = ENGINE.lock().unwrap_or_else(|e| e.into_inner());
    if engine.is_none() {
        *engine = Some(Engine::load(&ocr_models_dir()?)?);
    }
    process_capture(engine.as_ref().expect("loaded above"), &screen)
}

fn show_notice(app: &AppHandle, message: &str) {
    // 네이티브 팝업(시스템 소리) 대신 프론트 카드 모달로 보낸다.
    let payload = message.to_string();
    if app
        .emit_to(
            EventTarget::webview_window("main"),
            CAPTURE_NOTICE_EVENT,
            &payload,
        )
        .is_err()
    {
        if let Err(e) = app.emit(CAPTURE_NOTICE_EVENT, &payload) {
            eprintln!("[drillmax-roi] notice emit failed: {e}");
        }
    }
}

fn emit_capture_result(app: &AppHandle, values: &Roi1Values) {
    let payload = values.clone();
    if app
        .emit_to(
            EventTarget::webview_window("main"),
            CAPTURE_RESULT_EVENT,
            &payload,
        )
        .is_err()
    {
        if let Err(e) = app.emit(CAPTURE_RESULT_EVENT, &payload) {
            eprintln!("[drillmax-roi] emit failed: {e}");
        }
    }
}

/// 단축키 처리 스레드를 막지 않도록 따로 돌린다. 이전 캡처가 끝나기 전 입력은 버린다.
pub fn spawn_roi1(app: AppHandle) {
    if BUSY.swap(true, Ordering::AcqRel) {
        return;
    }
    std::thread::spawn(move || {
        match capture_screen_once() {
            Ok(Outcome::Recognized(values)) => emit_capture_result(&app, &values),
            Ok(Outcome::NoRecord) => show_notice(&app, NO_RECORD_MESSAGE),
            Ok(Outcome::RandomSelect) => show_notice(&app, RANDOM_MESSAGE),
            Ok(Outcome::Failed) => show_notice(&app, UNRECOGNIZED_WINDOW_MESSAGE),
            Err(e) => {
                eprintln!("[drillmax-roi] {e}");
                show_notice(&app, CAPTURE_FAILED_MESSAGE);
            }
        }
        BUSY.store(false, Ordering::Release);
    });
}


#[cfg(test)]
mod tests;
