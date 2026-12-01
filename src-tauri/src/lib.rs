pub mod bridge;
pub mod capture;
pub mod catalog;
pub mod recognize;
pub mod title_cls;
pub mod roi;
mod update;

use std::sync::Mutex;

use once_cell::sync::Lazy;
use tauri::Manager;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

static CAPTURE_SHORTCUT: Lazy<Mutex<Option<String>>> = Lazy::new(|| Mutex::new(None));
/// 키 할당 UI로 잠시 끈 단축키. resume 때 다시 건다.
static PAUSED_CAPTURE_SHORTCUT: Lazy<Mutex<Option<String>>> = Lazy::new(|| Mutex::new(None));

fn register_capture_shortcut(app: &tauri::AppHandle, accelerator: &str) -> Result<(), String> {
    let accel = accelerator.trim();
    if accel.is_empty() {
        return Err("단축키가 비어 있습니다.".into());
    }
    let _parsed: Shortcut = accel
        .parse()
        .map_err(|e| format!("단축키 형식이 올바르지 않습니다: {e}"))?;

    let gs = app.global_shortcut();

    if let Ok(mut cur) = CAPTURE_SHORTCUT.lock() {
        if let Some(old) = cur.take() {
            let _ = gs.unregister(old.as_str());
        }
    }
    if let Ok(mut paused) = PAUSED_CAPTURE_SHORTCUT.lock() {
        paused.take();
    }

    gs.on_shortcut(accel, move |app, _shortcut, event| {
        if event.state == ShortcutState::Pressed {
            capture::spawn_roi1(app.clone());
        }
    })
    .map_err(|e| e.to_string())?;

    if let Ok(mut cur) = CAPTURE_SHORTCUT.lock() {
        *cur = Some(accel.to_string());
    }
    Ok(())
}

#[tauri::command]
fn set_capture_shortcut(app: tauri::AppHandle, accelerator: String) -> Result<(), String> {
    register_capture_shortcut(&app, &accelerator)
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

/// HARD JUDGEMENT(하판) 설정. 판정 뱃지가 없는 버서스 결과(ROI9)의 판정을 정한다.
#[tauri::command]
fn set_hard_judgement(on: bool) -> Result<(), String> {
    capture::set_hard_judgement(on);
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

/// 키 할당 UI 동안 캡쳐 글로벌 단축키를 잠시 해제한다.
#[tauri::command]
fn pause_capture_shortcut(app: tauri::AppHandle) -> Result<(), String> {
    let gs = app.global_shortcut();
    let current = CAPTURE_SHORTCUT
        .lock()
        .ok()
        .and_then(|mut cur| cur.take());
    let Some(accel) = current else {
        return Ok(());
    };
    gs.unregister(accel.as_str()).map_err(|e| e.to_string())?;
    if let Ok(mut paused) = PAUSED_CAPTURE_SHORTCUT.lock() {
        *paused = Some(accel);
    }
    Ok(())
}

/// pause 때 꺼 둔 캡쳐 단축키를 다시 켠다.
#[tauri::command]
fn resume_capture_shortcut(app: tauri::AppHandle) -> Result<(), String> {
    let paused = PAUSED_CAPTURE_SHORTCUT
        .lock()
        .ok()
        .and_then(|mut cur| cur.take());
    let Some(accel) = paused else {
        return Ok(());
    };
    register_capture_shortcut(&app, &accel)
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
            use_song_catalog_file,
            set_gear,
            set_hard_judgement,
            pause_capture_shortcut,
            resume_capture_shortcut,
            list_capture_displays,
            set_capture_display,
        ])
        .setup(|app| {
            // 프론트 설정 로드 전 기본값. 이후 set_capture_shortcut으로 덮어쓴다.
            if let Err(e) = register_capture_shortcut(app.handle(), "Insert") {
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
