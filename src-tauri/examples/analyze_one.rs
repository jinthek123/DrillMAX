//! 이미지 한 장 이상을 앱과 똑같이 분석해 칸별 값·신뢰도·메모를 출력한다.
//! `analyze_one <이미지>...` — `ANALYZE_JSON=<파일>`이면 마지막 보고서를 JSON으로도 저장한다.
use drillmax_lib::capture;
use drillmax_lib::recognize::Engine;
use drillmax_lib::roi;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // SONGS=<songs.json>: 곡 목록 바꿔 보기, MODELS=<ocr-models 폴더>: 모델 바꿔 보기
    if let Ok(songs) = std::env::var("SONGS") {
        drillmax_lib::catalog::set_songs_override(Some(songs.into()));
    }
    let models = match std::env::var("MODELS") {
        Ok(dir) => dir.into(),
        Err(_) => capture::ocr_models_dir()?,
    };
    let engine = Engine::load(&models)?;
    // 기어 위치 GEAR=L|C|R (기본 L)
    if let Some(gear) = std::env::var("GEAR").ok().as_deref().and_then(capture::Gear::parse) {
        capture::set_gear(gear);
    }
    for path in std::env::args().skip(1) {
        let img = image::open(&path)?.to_rgba8();
        let screen = roi::normalize_screen(&img).into_owned();
        let t = std::time::Instant::now();
        let r = capture::process_analyze(&engine, &screen);
        let secs = t.elapsed().as_secs_f32();
        if let Ok(out) = std::env::var("ANALYZE_JSON") {
            std::fs::write(&out, serde_json::to_string(&r)?)?;
        }
        println!(
            "{path}\n  {} ok={} {:.3}s {}",
            r.screen_type,
            r.ok,
            secs,
            r.message.unwrap_or_default()
        );
        for f in &r.fields {
            println!(
                "  {:<11} {:<40} {:>6} {}",
                f.name,
                f.value.as_deref().unwrap_or("-"),
                f.confidence.map(|c| format!("{:.2}", c)).unwrap_or("-".into()),
                f.note.as_deref().unwrap_or("")
            );
        }
    }
    Ok(())
}
