//! 화면 캡처(모니터 선택)와 디버그용 ROI 크롭 저장.

use super::*;

/// 설정 디스플레이 또는 자동(포커스 창 → 주 모니터).
pub(crate) fn target_monitor() -> Result<Monitor, String> {
    let selected = CAPTURE_DISPLAY_INDEX.load(Ordering::Acquire);
    if selected >= 0 {
        let monitors = Monitor::all().map_err(|e| e.to_string())?;
        let idx = selected as usize;
        return monitors.into_iter().nth(idx).ok_or_else(|| {
            format!(
                "디스플레이 {}번을 찾지 못했습니다. 캡쳐 옵션에서 다시 선택해 주세요.",
                idx + 1
            )
        });
    }

    let focused = Window::all()
        .ok()
        .and_then(|windows| windows.into_iter().find(|w| w.is_focused().unwrap_or(false)))
        .and_then(|window| window.current_monitor().ok());
    if let Some(monitor) = focused {
        return Ok(monitor);
    }
    Monitor::all()
        .map_err(|e| e.to_string())?
        .into_iter()
        .find(|m| m.is_primary().unwrap_or(false))
        .ok_or_else(|| "모니터를 찾지 못했습니다".to_string())
}

pub fn capture_screen() -> Result<RgbaImage, String> {
    target_monitor()?.capture_image().map_err(|e| e.to_string())
}

#[derive(Serialize)]
pub(crate) struct FieldReport<'a> {
    name: &'a str,
    pixels: Rect,
    prep: Prep,
    method: Method,
    raw: String,
    prepared: String,
}

#[derive(Serialize)]
pub(crate) struct FrameReport<'a> {
    screen: &'a str,
    width: u32,
    height: u32,
    aspect: AspectRatio,
    fields: Vec<FieldReport<'a>>,
}

/// 자른 이미지와 각 필드의 좌표·전처리·인식 방식을 `dir`에 남긴다. 전체 화면은 저장하지 않는다.
pub fn write_frame(dir: &Path, screen: &str, frame: &RoiFrame) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let mut fields = Vec::with_capacity(frame.crops.len());
    for crop in &frame.crops {
        let name = crop.field.name;
        let raw = format!("{name}.png");
        let prepared = format!("{name}.prep.png");
        crop.raw.save(dir.join(&raw)).map_err(|e| e.to_string())?;
        crop.prepared.save(dir.join(&prepared)).map_err(|e| e.to_string())?;
        fields.push(FieldReport {
            name,
            pixels: crop.pixels,
            prep: crop.field.prep,
            method: crop.field.method,
            raw,
            prepared,
        });
    }
    let report = FrameReport {
        screen,
        width: frame.width,
        height: frame.height,
        aspect: frame.aspect,
        fields,
    };
    let json = serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?;
    fs::write(dir.join("roi.json"), json).map_err(|e| e.to_string())
}
