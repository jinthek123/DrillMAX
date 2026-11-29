use super::*;

#[test]
fn ocr_models_are_under_dev_data() {
    let models = ocr_models_dir().expect("ocr-models");
    assert_eq!(
        models.file_name().and_then(|n| n.to_str()),
        Some("ocr-models")
    );
    assert_eq!(
        models
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|n| n.to_str()),
        Some("model_dev")
    );
}


#[test]
fn zero_rate_is_not_saved() {
    assert!(!has_record(Some(0)));
    assert!(has_record(Some(9_986)));
    assert!(has_record(None));
}

#[test]
fn empty_roi_is_failed() {
    assert!(recognition_failed(&Roi1Values::default()));
    assert!(recognition_failed(&Roi1Values {
        title: Some("61621 108".into()),
        title_ocr: Some("61621 108".into()),
        ..Roi1Values::default()
    }));
    assert!(recognition_failed(&Roi1Values {
        rate: Some(9_931),
        ..Roi1Values::default()
    }));
    assert!(recognition_failed(&Roi1Values {
        button: Some(6),
        ..Roi1Values::default()
    }));
    // 제목+버튼만으로는 기록하지 않는다 (난이도·레이트도 필요).
    assert!(recognition_failed(&Roi1Values {
        title: Some("Alone".into()),
        title_score: Some(0.9),
        button: Some(4),
        ..Roi1Values::default()
    }));
    // 곡 목록에 없는 제목(점수 없음)은 나머지가 다 있어도 기록하지 않는다.
    assert!(recognition_failed(&Roi1Values {
        button: Some(6),
        difficulty: Some("SC"),
        rate: Some(9_472),
        title: Some("깨진제목".into()),
        ..Roi1Values::default()
    }));
    // 낮은 점수로 억지로 붙은 제목도 기록하지 않는다.
    assert!(recognition_failed(&Roi1Values {
        button: Some(4),
        difficulty: Some("SC"),
        rate: Some(9_976),
        title: Some("Cocked Pistol".into()),
        title_score: Some(0.71),
        ..Roi1Values::default()
    }));
    assert!(!recognition_failed(&Roi1Values {
        button: Some(4),
        difficulty: Some("SC"),
        rate: Some(9_976),
        title: Some("Alone".into()),
        title_score: Some(0.9),
        ..Roi1Values::default()
    }));
}

struct Type2Case {
    file: &'static str,
    button: u8,
    difficulty: &'static str,
    rate: u32,
    combo: roi::ComboMark,
    title_sub: &'static [&'static str],
}

fn assert_type2_case(engine: &Engine, case: &Type2Case) -> Result<(), String> {
    let path = machine_sample(case.file).ok_or_else(|| format!("missing {}", case.file))?;
    let screen = image::open(&path).map_err(|e| e.to_string())?.to_rgba8();
    let frame = roi::extract(&screen, roi::ROI2).map_err(|e| e.to_string())?;
    let v = recognize::read_roi2(engine, &frame, Some(&screen));
    let title_ok = v.title.as_deref().is_some_and(|t| {
        let lower = t.to_ascii_lowercase();
        case.title_sub
            .iter()
            .all(|s| t.contains(s) || lower.contains(&s.to_ascii_lowercase()))
    });
    if v.button != Some(case.button)
        || v.difficulty != Some(case.difficulty)
        || v.rate != Some(case.rate)
        || v.combo != Some(case.combo)
        || !title_ok
    {
        return Err(format!(
            "{} got button={:?} diff={:?} rate={:?} combo={:?} title={:?}",
            case.file, v.button, v.difficulty, v.rate, v.combo, v.title
        ));
    }
    Ok(())
}

/// machine-data Type2 회귀 (파일 없으면 해당 케이스만 skip).
#[test]
fn type2_regression_samples() {
    let cases = [
        Type2Case {
            file: "tmp_die_in.png",
            button: 4,
            difficulty: "SC",
            rate: 9_966,
            combo: roi::ComboMark::None,
            title_sub: &["DIE IN"],
        },
        Type2Case {
            file: "tmp_nouten.png",
            button: 4,
            difficulty: "SC",
            rate: 9_992,
            combo: roi::ComboMark::MaxCombo,
            title_sub: &["脳天", "直撃"],
        },
        Type2Case {
            file: "tmp_1f1e33.png",
            button: 4,
            difficulty: "SC",
            rate: 9_976,
            combo: roi::ComboMark::None,
            title_sub: &["1f1e33"],
        },
        Type2Case {
            file: "tmp_zero_break.png",
            button: 4,
            difficulty: "SC",
            rate: 9_924,
            combo: roi::ComboMark::None,
            title_sub: &["Zero", "Break"],
        },
        Type2Case {
            file: "tmp_son_of_sun.png",
            button: 4,
            difficulty: "SC",
            rate: 10_000,
            combo: roi::ComboMark::PerfectPlay,
            title_sub: &["SON OF SUN"],
        },
        Type2Case {
            file: "tmp_garakuta.png",
            button: 4,
            difficulty: "SC",
            rate: 9_995,
            combo: roi::ComboMark::MaxCombo,
            title_sub: &["Garakuta"],
        },
        Type2Case {
            file: "tmp_gregorius.png",
            button: 4,
            difficulty: "SC",
            rate: 10_000,
            combo: roi::ComboMark::PerfectPlay,
            title_sub: &["Gregorius"],
        },
        Type2Case {
            file: "tmp_kart_sc_9472.jpg",
            button: 6,
            difficulty: "SC",
            rate: 9_472,
            combo: roi::ComboMark::None,
            title_sub: &["카트라이더", "CHUCK"],
        },
        Type2Case {
            file: "tmp_kart_result.png",
            button: 6,
            difficulty: "SC",
            rate: 9_472,
            combo: roi::ComboMark::None,
            title_sub: &["카트라이더", "chuck"],
        },
        Type2Case {
            file: "tmp_wicked_mx.png",
            button: 6,
            difficulty: "MX",
            rate: 9_931,
            combo: roi::ComboMark::MaxCombo,
            title_sub: &["추격", "Wicked"],
        },
        Type2Case {
            file: "tmp_wicked_mx_hires.jpg",
            button: 6,
            difficulty: "MX",
            rate: 9_931,
            combo: roi::ComboMark::MaxCombo,
            title_sub: &["추격", "Wicked"],
        },
        Type2Case {
            file: "tmp_final_round_5b.jpg",
            button: 5,
            difficulty: "SC",
            rate: 9_529,
            combo: roi::ComboMark::None,
            title_sub: &["Final Round"],
        },
        Type2Case {
            file: "tmp_pp_sample.png",
            button: 4,
            difficulty: "SC",
            rate: 10_000,
            combo: roi::ComboMark::PerfectPlay,
            title_sub: &["Gonna Die"],
        },
        Type2Case {
            file: "tmp_alter_sample.png",
            button: 4,
            difficulty: "SC",
            rate: 10_000,
            combo: roi::ComboMark::PerfectPlay,
            title_sub: &["ALTER"],
        },
    ];

    let engine = Engine::load(&ocr_models_dir().expect("ocr-models")).expect("engine");
    let mut failed = Vec::new();
    let mut ran = 0;
    for case in &cases {
        if machine_sample(case.file).is_none() {
            eprintln!("skip missing {}", case.file);
            continue;
        }
        ran += 1;
        if let Err(e) = assert_type2_case(&engine, case) {
            println!("FAIL {e}");
            failed.push(case.file);
        } else {
            println!("PASS {}", case.file);
        }
    }
    // 예전 tmp_* 표본은 machine-data 정리 때 없어졌다. 표본이 없으면 건너뛴다.
    if ran == 0 {
        eprintln!("skip: no tmp_* Type2 samples");
        return;
    }
    assert!(failed.is_empty(), "failed samples: {failed:?}");
}

#[test]
fn type1_kart_chuck_sample() {
    let Some(path) = machine_sample("tmp_type1_kart.png") else {
        eprintln!("skip: tmp_type1_kart.png missing");
        return;
    };
    let screen = image::open(&path).unwrap().to_rgba8();
    let engine = Engine::load(&ocr_models_dir().expect("ocr-models")).expect("engine");
    assert!(!recognize::looks_like_result_screen(&engine, &screen));
    let frame = roi::extract(&screen, roi::ROI1).expect("roi1");
    let values = recognize::read_roi1(&engine, &frame, Some(&screen));
    println!(
        "type1 button={:?} diff={:?} title={:?} rate={:?}",
        values.button, values.difficulty, values.title, values.rate
    );
}

struct Type4Case {
    file: &'static str,
    button: u8,
    difficulty: &'static str,
    rate: u32,
    combo: roi::ComboMark,
    title_sub: &'static [&'static str],
}

fn load_type4_screen(path: &std::path::Path) -> Result<image::RgbaImage, String> {
    let img = image::open(path).map_err(|e| e.to_string())?.to_rgba8();
    let (w, h) = img.dimensions();
    if roi::detect_aspect(w, h).is_some() {
        return Ok(img);
    }
    // 열화 캡처 비율 보정 (Sunny Side 등)
    Ok(image::imageops::resize(
        &img,
        roi::REF_WIDTH,
        roi::REF_HEIGHT,
        image::imageops::FilterType::Triangle,
    ))
}

fn assert_type4_case(engine: &Engine, case: &Type4Case) -> Result<(), String> {
    let path = machine_sample(case.file).ok_or_else(|| format!("missing {}", case.file))?;
    let screen = load_type4_screen(&path)?;
    if !recognize::looks_like_type4(engine, &screen) {
        return Err(format!("{} not detected as type4", case.file));
    }
    let frame = roi::extract(&screen, roi::ROI4).map_err(|e| e.to_string())?;
    let v = recognize::read_roi4(engine, &frame, Some(&screen));
    let title_ok = v.title.as_deref().is_some_and(|t| {
        let lower = t.to_ascii_lowercase();
        case.title_sub
            .iter()
            .all(|s| t.contains(s) || lower.contains(&s.to_ascii_lowercase()))
    });
    if v.button != Some(case.button)
        || v.difficulty != Some(case.difficulty)
        || v.rate != Some(case.rate)
        || v.combo != Some(case.combo)
        || !title_ok
    {
        return Err(format!(
            "{} got button={:?} diff={:?} rate={:?} combo={:?} title={:?}",
            case.file, v.button, v.difficulty, v.rate, v.combo, v.title
        ));
    }
    Ok(())
}

/// Type4 추가 골든 (우정렬 SC·이펙트 제목). 이전 배치 정답분은 학습 후 삭제됨.
#[test]
fn type4_regression_samples() {
    let cases = [
        Type4Case {
            file: "t4_bluewhite_sc.jpg",
            button: 6,
            difficulty: "SC",
            rate: 9_882,
            combo: roi::ComboMark::None,
            title_sub: &["BlueWhite"],
        },
        Type4Case {
            file: "t4_marbleblue_mx.jpg",
            button: 4,
            difficulty: "MX",
            rate: 9_238,
            combo: roi::ComboMark::None,
            title_sub: &["MarbleBlue"],
        },
        // 제목 이펙트 가림 → OCR 깨짐 후 fuzzy로 Odysseus
        Type4Case {
            file: "t4_odysseus_hd.jpg",
            button: 4,
            difficulty: "HD",
            rate: 9_749,
            combo: roi::ComboMark::None,
            title_sub: &["Odysseus"],
        },
    ];

    let engine = Engine::load(&ocr_models_dir().expect("ocr-models")).expect("engine");
    let mut failed = Vec::new();
    let mut ran = 0;
    for case in &cases {
        if machine_sample(case.file).is_none() {
            eprintln!("skip missing {}", case.file);
            continue;
        }
        ran += 1;
        if let Err(e) = assert_type4_case(&engine, case) {
            println!("FAIL {e}");
            failed.push(case.file);
        } else {
            println!("PASS {}", case.file);
        }
    }
    assert!(
        machine_sample("t4_odysseus_hd.jpg").is_some(),
        "t4_odysseus_hd.jpg missing"
    );
    assert!(ran >= 1, "no type4 goldens ran");
    assert!(failed.is_empty(), "failed type4 samples: {failed:?}");
}
