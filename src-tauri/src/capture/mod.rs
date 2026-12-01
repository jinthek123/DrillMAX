use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicI32, AtomicU8, Ordering},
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

/// 사용자의 기어 위치 (앱 설정 GEAR 스위치). 화면만으로는 내 구역이 어느 쪽인지 모를 때가 있다.
/// - L: 2인 결과 ROI6, 라운드 결과 ROI8-L
/// - C: 라운드 결과 ROI8-C (2인 결과·Type4/5는 L과 같게 읽는다)
/// - R: 2인 결과 ROI7, 1인·3인 이상 결과는 Type5 먼저, 라운드 결과 ROI8-R
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Gear {
    Left,
    Center,
    Right,
}

impl Gear {
    /// `L` / `C` / `R` (그 밖은 None)
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "L" => Some(Self::Left),
            "C" => Some(Self::Center),
            "R" => Some(Self::Right),
            _ => None,
        }
    }

    fn to_u8(self) -> u8 {
        match self {
            Self::Left => 0,
            Self::Center => 1,
            Self::Right => 2,
        }
    }

    fn from_u8(v: u8) -> Self {
        match v {
            1 => Self::Center,
            2 => Self::Right,
            _ => Self::Left,
        }
    }
}

/// 앱 설정의 GEAR 스위치가 `set_gear`로 바꾼다. 기본 L.
static GEAR: AtomicU8 = AtomicU8::new(0);

pub fn set_gear(gear: Gear) {
    GEAR.store(gear.to_u8(), Ordering::Relaxed);
}

thread_local! {
    /// 개발자 이미지 분석에서 고른 기어. 그 분석 스레드에서만 앱 설정 대신 쓴다.
    static GEAR_OVERRIDE: std::cell::Cell<Option<Gear>> = const { std::cell::Cell::new(None) };
}

/// 지금 쓸 기어. 개발자 분석 중이면 페이지에서 고른 값.
pub(crate) fn current_gear() -> Gear {
    GEAR_OVERRIDE
        .with(|o| o.get())
        .unwrap_or_else(|| Gear::from_u8(GEAR.load(Ordering::Relaxed)))
}

/// 기어 R (ROI7 · Type5 우선).
pub(crate) fn two_player_right() -> bool {
    current_gear() == Gear::Right
}

/// 개발자 분석: `f`를 도는 동안만 이 스레드에서 설정 값(`slot`)을 바꾼다. 앱 설정은 그대로.
fn with_override<V: Copy, T>(
    slot: &'static std::thread::LocalKey<std::cell::Cell<Option<V>>>,
    value: V,
    f: impl FnOnce() -> T,
) -> T {
    struct Reset<V: 'static>(&'static std::thread::LocalKey<std::cell::Cell<Option<V>>>);
    impl<V: 'static> Drop for Reset<V> {
        fn drop(&mut self) {
            self.0.with(|o| o.set(None));
        }
    }
    slot.with(|o| o.set(Some(value)));
    let _reset = Reset(slot);
    f()
}

/// `f`를 도는 동안만 이 스레드의 기어를 바꾼다 (앱 설정은 그대로).
pub(crate) fn with_gear<T>(gear: Gear, f: impl FnOnce() -> T) -> T {
    with_override(&GEAR_OVERRIDE, gear, f)
}

/// HARD JUDGEMENT(하판) 설정. 판정 모드이며 난이도 HD와 무관하다.
/// 판정 뱃지가 화면에 없는 버서스 결과(ROI9)는 이 값으로 판정을 정한다. ROI1~7은 켜져 있어도 일반 플레이.
static HARD_JUDGEMENT: AtomicBool = AtomicBool::new(false);

pub fn set_hard_judgement(on: bool) {
    HARD_JUDGEMENT.store(on, Ordering::Relaxed);
}

thread_local! {
    /// 개발자 이미지 분석에서 고른 하판 켜기/끄기. 그 분석 스레드에서만 앱 설정 대신 쓴다.
    static HARD_JUDGEMENT_OVERRIDE: std::cell::Cell<Option<bool>> = const { std::cell::Cell::new(None) };
}

/// 지금 쓸 하판 설정. 개발자 분석 중이면 페이지에서 고른 값.
pub(crate) fn current_hard_judgement() -> bool {
    HARD_JUDGEMENT_OVERRIDE
        .with(|o| o.get())
        .unwrap_or_else(|| HARD_JUDGEMENT.load(Ordering::Relaxed))
}

/// `f`를 도는 동안만 이 스레드의 하판 설정을 바꾼다 (앱 설정은 그대로).
pub(crate) fn with_hard_judgement<T>(on: bool, f: impl FnOnce() -> T) -> T {
    with_override(&HARD_JUDGEMENT_OVERRIDE, on, f)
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
            Ok(Outcome::Versus { records, failed }) => {
                for values in &records {
                    emit_capture_result(&app, values);
                }
                if !failed.is_empty() {
                    let rounds = failed.iter().map(|k| format!("{k}라운드")).collect::<Vec<_>>().join(", ");
                    let message = if records.is_empty() {
                        format!("{VERSUS_FAILED_MESSAGE} ({rounds})")
                    } else {
                        format!("버서스 결과에서 {rounds}는 칸을 다 읽지 못해 등록하지 않았습니다")
                    };
                    show_notice(&app, &message);
                } else if records.is_empty() {
                    show_notice(&app, VERSUS_NO_ROUND_MESSAGE);
                }
            }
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
