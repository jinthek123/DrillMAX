pub mod bridge;
pub mod capture;
pub mod catalog;
pub mod recognize;
pub mod title_cls;
pub mod roi;
mod update;

use std::sync::Mutex;

use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// 프론트로 보내는 차트 등록 단축키 이벤트
pub const RECORD_SHORTCUT_EVENT: &str = "record-shortcut";

/// 앱이 거는 글로벌 단축키. 성과 등록(캡쳐)과 차트 등록 시작 · 중지 두 가지.
#[derive(Clone, Copy, PartialEq, Eq)]
enum HotKey {
    Capture,
    Record,
}

/// 단축키 한 칸: 지금 걸린 키, 키 할당 UI로 잠시 끈 키.
struct HotKeySlot {
    current: Mutex<Option<String>>,
    paused: Mutex<Option<String>>,
}

static CAPTURE_SLOT: HotKeySlot = HotKeySlot { current: Mutex::new(None), paused: Mutex::new(None) };
static RECORD_SLOT: HotKeySlot = HotKeySlot { current: Mutex::new(None), paused: Mutex::new(None) };

impl HotKey {
    const ALL: [HotKey; 2] = [HotKey::Capture, HotKey::Record];

    fn slot(self) -> &'static HotKeySlot {
        match self {
            HotKey::Capture => &CAPTURE_SLOT,
            HotKey::Record => &RECORD_SLOT,
        }
    }

    fn name(self) -> &'static str {
        match self {
            HotKey::Capture => "성과 등록",
            HotKey::Record => "차트 등록",
        }
    }

    /// 눌렀을 때: 성과 등록은 화면을 읽고, 차트 등록은 프론트에 알린다.
    fn on_press(self, app: &tauri::AppHandle) {
        match self {
            HotKey::Capture => capture::spawn_roi1(app.clone()),
            HotKey::Record => {
                let _ = app.emit(RECORD_SHORTCUT_EVENT, ());
            }
        }
    }
}

fn take(cell: &Mutex<Option<String>>) -> Option<String> {
    cell.lock().ok().and_then(|mut v| v.take())
}

fn peek(cell: &Mutex<Option<String>>) -> Option<String> {
    cell.lock().ok().and_then(|v| v.clone())
}

fn put(cell: &Mutex<Option<String>>, value: Option<String>) {
    if let Ok(mut v) = cell.lock() {
        *v = value;
    }
}

/// 단축키를 바꾼다. 빈 문자열이면 끈다 (설정 창의 지우기). 다른 단축키와 같은 키는 거절한다.
fn register_hotkey(app: &tauri::AppHandle, key: HotKey, accelerator: &str) -> Result<(), String> {
    let accel = accelerator.trim();
    let gs = app.global_shortcut();
    let slot = key.slot();
    if let Some(old) = take(&slot.current) {
        let _ = gs.unregister(old.as_str());
    }
    put(&slot.paused, None);
    if accel.is_empty() {
        return Ok(());
    }
    let _parsed: Shortcut = accel
        .parse()
        .map_err(|e| format!("단축키 형식이 올바르지 않습니다: {e}"))?;
    for other in HotKey::ALL.into_iter().filter(|&k| k != key) {
        let used = peek(&other.slot().current).or_else(|| peek(&other.slot().paused));
        if used.is_some_and(|u| u.eq_ignore_ascii_case(accel)) {
            return Err(format!("{} 단축키와 같은 키는 쓸 수 없습니다.", other.name()));
        }
    }
    gs.on_shortcut(accel, move |app, _shortcut, event| {
        if event.state == ShortcutState::Pressed {
            key.on_press(app);
        }
    })
    .map_err(|e| e.to_string())?;
    put(&slot.current, Some(accel.to_string()));
    Ok(())
}

#[tauri::command]
fn set_capture_shortcut(app: tauri::AppHandle, accelerator: String) -> Result<(), String> {
    register_hotkey(&app, HotKey::Capture, &accelerator)
}

#[tauri::command]
fn set_record_shortcut(app: tauri::AppHandle, accelerator: String) -> Result<(), String> {
    register_hotkey(&app, HotKey::Record, &accelerator)
}

#[tauri::command]
fn list_capture_displays() -> Result<Vec<capture::CaptureDisplayInfo>, String> {
    capture::list_capture_displays()
}

/// `display` 0 = 자동, 1+ = 디스플레이 번호
#[tauri::command]
fn set_capture_display(display: i32) -> Result<(), String> {
    capture::set_capture_display_index(display);
    Ok(())
}

/// 기어 위치 `L` / `C` / `R` (앱 설정 GEAR 스위치).
#[tauri::command]
fn set_gear(gear: String) -> Result<(), String> {
    let gear = capture::Gear::parse(&gear).ok_or_else(|| format!("알 수 없는 기어: {gear}"))?;
    capture::set_gear(gear);
    Ok(())
}

/// 인식용 곡 목록을 `data/api-data/songs.json`(최신 서열표)으로 바꾼다. 반환: 곡 수
#[tauri::command]
fn use_song_catalog_file(path: String) -> Result<usize, String> {
    capture::use_song_catalog_file(std::path::Path::new(&path))
}

/// 키 할당 UI 동안 성과 등록 · 차트 등록 단축키를 잠시 해제한다.
#[tauri::command]
fn pause_capture_shortcut(app: tauri::AppHandle) -> Result<(), String> {
    let gs = app.global_shortcut();
    for key in HotKey::ALL {
        if let Some(accel) = take(&key.slot().current) {
            let _ = gs.unregister(accel.as_str());
            put(&key.slot().paused, Some(accel));
        }
    }
    Ok(())
}

/// pause 때 꺼 둔 단축키를 다시 켠다.
#[tauri::command]
fn resume_capture_shortcut(app: tauri::AppHandle) -> Result<(), String> {
    for key in HotKey::ALL {
        if let Some(accel) = take(&key.slot().paused) {
            register_hotkey(&app, key, &accel)?;
        }
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_focus();
                let _ = w.unminimize();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            update::install_app_update,
            set_capture_shortcut,
            set_record_shortcut,
            use_song_catalog_file,
            set_gear,
            pause_capture_shortcut,
            resume_capture_shortcut,
            list_capture_displays,
            set_capture_display,
        ])
        .setup(|app| {
            // 프론트 설정 로드 전 기본값. 이후 set_capture_shortcut으로 덮어쓴다.
            if let Err(e) = register_hotkey(app.handle(), HotKey::Capture, "Insert") {
                eprintln!("[drillmax-roi] Insert shortcut unavailable: {e}");
            }

            let resource_dir = app
                .path()
                .resource_dir()
                .unwrap_or_else(|_| std::env::current_dir().unwrap_or_default());

            capture::set_resource_dir(resource_dir);
            capture::warm_up_engine();

            // 로컬 서버: V-ARCHIVE API 중계 + 개발자 페이지 (클라이언트 프로그램은 쓰지 않는다)
            tauri::async_runtime::spawn(async move {
                if let Err(e) = bridge::start_bridge(5174).await {
                    eprintln!("[drillmax-bridge] {e}");
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running DrillMAX");
}
