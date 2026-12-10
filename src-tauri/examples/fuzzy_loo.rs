//! 새 곡 오인식 검사: TITLE-CROPED 제목 칸마다 OCR한 뒤,
//! 1) 전체 곡 목록에서 제 곡으로 붙는지, 2) 그 곡을 곡 목록에서 뺐을 때 다른 곡으로 기록 문턱(0.80) 이상 붙는지 본다.
//! `fuzzy_loo <TITLE-CROPED 폴더> <OCR 캐시 json>` — 캐시가 있으면 OCR을 다시 하지 않는다.
use std::collections::BTreeMap;
use std::path::Path;

use drillmax_lib::{capture, catalog, recognize};

fn safe(t: &str) -> String {
    t.chars().map(|c| if ":/?*\"<>|".contains(c) { '_' } else { c }).collect()
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().collect();
    let (crops, cache) = (Path::new(&args[1]), Path::new(&args[2]));
    let models = capture::ocr_models_dir()?;
    let hang2 = catalog::hang2bot_dir_from_models(&models);
    let songs_path = catalog::songs_dir_from_hang2bot(&hang2).join("songs.json");
    let songs: Vec<serde_json::Value> = serde_json::from_str(std::fs::read_to_string(&songs_path)?.trim_start_matches('\u{feff}'))?;
    let names: Vec<String> = songs.iter().filter_map(|s| s["name"].as_str().map(|n| n.trim().to_string())).collect();
    let by_file: BTreeMap<String, String> = names.iter().map(|n| (format!("{}.png", safe(n)), n.clone())).collect();

    let mut ocr: BTreeMap<String, Vec<String>> = std::fs::read_to_string(cache)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default();
    if ocr.is_empty() {
        let engine = recognize::Engine::load(&models)?;
        for entry in std::fs::read_dir(crops)? {
            let path = entry?.path();
            let file = path.file_name().unwrap().to_string_lossy().to_string();
            let Some(label) = by_file.get(&file) else { continue };
            let img = image::open(&path)?.to_rgba8();
            ocr.insert(label.clone(), recognize::title_ocr_candidates(&engine, &img));
        }
        std::fs::write(cache, serde_json::to_string(&ocr)?)?;
    }

    let full = catalog::TitleCatalog::load(&hang2)?;
    let best = |cat: &catalog::TitleCatalog, cands: &[String]| {
        cands
            .iter()
            .filter_map(|c| cat.fuzzy_match(c).map(|h| (h.score, h.title, c.clone())))
            .max_by(|a, b| a.0.total_cmp(&b.0))
    };
    let tmp = std::env::temp_dir().join("drillmax_fuzzy_loo_songs.json");
    let (mut ok, mut wrong_full, mut misread) = (0, Vec::new(), Vec::new());
    for (label, cands) in &ocr {
        let base = |t: &str| t.rsplit_once(" (").map(|(b, _)| b.to_string()).unwrap_or(t.to_string());
        match best(&full, cands) {
            Some((s, t, _)) if s >= 0.80 && (t == *label || base(&t) == *label) => ok += 1,
            other => wrong_full.push((label.clone(), other)),
        }
        let rest: Vec<&serde_json::Value> = songs.iter().filter(|s| s["name"].as_str().map(str::trim) != Some(label.as_str())).collect();
        std::fs::write(&tmp, serde_json::to_string(&rest)?)?;
        catalog::set_songs_override(Some(tmp.clone()));
        let without = catalog::TitleCatalog::load(&hang2)?;
        catalog::set_songs_override(None);
        if let Some((s, t, c)) = best(&without, cands) {
            if s >= 0.80 {
                misread.push(format!("{label}  →  {t} ({s:.2})  OCR '{c}'"));
            }
        }
    }
    println!("crops {}  full catalog correct {ok}", ocr.len());
    for (l, o) in &wrong_full {
        println!("  FULL MISS {l}: {o:?}");
    }
    println!("leave-one-out misreads (>=0.80): {}", misread.len());
    for m in &misread {
        println!("  {m}");
    }
    Ok(())
}
