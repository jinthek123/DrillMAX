//! 이미지를 Insert(등록)와 똑같이 읽어 결과(Outcome)를 출력한다.
//! `capture_one <이미지>...` — `GEAR=L|C|R`, `MODELS=<ocr-models 폴더>`(기본 app-data), `SONGS=<songs.json>`(곡 목록 바꿔 보기).
use drillmax_lib::{capture, catalog, recognize::Engine};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    if let Ok(songs) = std::env::var("SONGS") {
        catalog::set_songs_override(Some(songs.into()));
    }
    let models = match std::env::var("MODELS") {
        Ok(dir) => dir.into(),
        Err(_) => capture::ocr_models_dir()?,
    };
    let engine = Engine::load(&models)?;
    if let Some(gear) = std::env::var("GEAR").ok().as_deref().and_then(capture::Gear::parse) {
        capture::set_gear(gear);
    }
    for path in std::env::args().skip(1) {
        let img = image::open(&path)?.to_rgba8();
        let t = std::time::Instant::now();
        let outcome = capture::process_capture(&engine, &img);
        println!("{path}  {:.3}s\n  {outcome:?}", t.elapsed().as_secs_f32());
    }
    Ok(())
}
