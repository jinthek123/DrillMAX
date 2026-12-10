//! 회귀 샘플 모으기: Insert로 캡쳐한 원본 화면을 `DrillMAX-dev-data/machine-data/captures/<유형>/`에 남긴다.
//! DrillMAX-dev-data 폴더가 있는 개발 PC에서만 저장한다 (배포 앱 사용자 PC에는 없어 아무것도 쓰지 않는다).
//! 파일 이름에 앱이 읽은 값(제목·버튼·난이도·레이트·콤보)과 결과(실패 등)를 넣어 정답표 초안으로 쓴다.
//! 저장은 별도 스레드에서 해 캡쳐 응답 시간(0.8s)에 영향을 주지 않는다.

use super::*;

const CAPTURES_DIR: &str = "captures";

/// 샘플 폴더 이름 (`type1`~`type9`, 라운드 결과는 `type8-l/c/r`).
pub(crate) fn sample_type_label(kind: ScreenKind) -> String {
    match kind {
        ScreenKind::FreestyleSelect => "type1".into(),
        ScreenKind::FreestyleResult => "type2".into(),
        ScreenKind::OpenMatchLobby => "type3".into(),
        ScreenKind::FreeMatchLeft => "type4".into(),
        ScreenKind::FreeMatchRight => "type5".into(),
        ScreenKind::FreeMatchTwoPlayer => kind.read_spec().screen_type.into(),
        ScreenKind::RoundResult(gear) => format!(
            "type8-{}",
            match gear {
                Gear::Left => "l",
                Gear::Center => "c",
                Gear::Right => "r",
            }
        ),
        ScreenKind::VersusResult(_) => "type9".into(),
    }
}

/// 파일 이름에 쓸 수 없는 글자를 `_`로 (TITLE-CROPED와 같은 규칙).
fn file_safe(text: &str) -> String {
    text.chars()
        .map(|c| if matches!(c, ':' | '/' | '\\' | '?' | '*' | '"' | '<' | '>' | '|') || c.is_control() { '_' } else { c })
        .collect::<String>()
        .trim()
        .chars()
        .take(80)
        .collect()
}

fn values_label(values: &Roi1Values) -> String {
    ["title", "button", "difficulty", "rate", "max_combo"]
        .iter()
        .map(|f| values.label(f))
        .collect::<Vec<_>>()
        .join("_")
}

fn outcome_label(outcome: &Outcome) -> String {
    match outcome {
        Outcome::Recognized(values) => values_label(values),
        Outcome::Versus { records, failed } => {
            let mut parts: Vec<String> = records.iter().map(|v| values_label(v)).collect();
            if !failed.is_empty() {
                parts.push(format!("failed-round-{}", failed.iter().map(u32::to_string).collect::<Vec<_>>().join("-")));
            }
            if parts.is_empty() {
                parts.push("no-round".into());
            }
            parts.join("__")
        }
        Outcome::NoRecord => "no-record".into(),
        Outcome::RandomSelect => "random".into(),
        Outcome::UnknownTitle(ocr) => format!("unknown-title_{ocr}"),
        Outcome::Failed => "failed".into(),
    }
}

/// 개발 PC면 원본 화면을 유형별 폴더에 PNG로 저장한다. 실패해도 캡쳐 결과에는 영향이 없다.
pub(crate) fn save_capture_sample(screen: RgbaImage, kind: Option<ScreenKind>, outcome: &Outcome) {
    let Ok(dev) = dev_data_dir() else {
        return;
    };
    let dir = dev
        .join(MACHINE_DATA_DIR)
        .join(CAPTURES_DIR)
        .join(kind.map_or_else(|| "unclassified".to_string(), sample_type_label));
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    let name = format!("{stamp}_{}.png", file_safe(&outcome_label(outcome)));
    std::thread::spawn(move || {
        let path = dir.join(name);
        if let Err(e) = std::fs::create_dir_all(&dir).map_err(|e| e.to_string()).and_then(|_| {
            screen.save(&path).map_err(|e| e.to_string())
        }) {
            eprintln!("[drillmax-roi] sample save failed {path:?}: {e}");
        }
    });
}
