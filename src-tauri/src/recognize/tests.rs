use super::*;

#[test]
fn button_takes_the_leading_digit() {
    assert_eq!(parse_button("4euTON"), Some(4));
    assert_eq!(parse_button("8BUTTON"), Some(8));
    assert_eq!(parse_button("7BUTTON"), None);
    assert_eq!(parse_button("BUTTON"), None);
}

#[test]
fn rate_parses_hundredths() {
    assert_eq!(parse_rate("99.86%"), Some(9_986));
    assert_eq!(parse_rate("0.00%"), Some(0));
    assert_eq!(parse_rate("100.00%"), Some(10_000));
    assert_eq!(parse_rate("100.01%"), None);
    assert_eq!(parse_rate("99%"), None);
    assert_eq!(parse_rate("1000000 100.00% 339"), Some(10_000));
    assert_eq!(parse_rate("0.00 99.56%"), Some(9_956));
    assert_eq!(parse_rate("10000%"), Some(10_000));
    assert_eq!(parse_rate("100,00%"), Some(10_000));
    assert_eq!(format_rate(9_986), "99.86");
    assert_eq!(format_rate(0), "0.00");
}

#[test]
fn two_player_header_text() {
    for ok in ["4B TUNES", "6BTUNES", "8B TUNES ", "5b tunes", "BBTUNES"] {
        assert!(looks_like_two_player_header(ok), "{ok}");
    }
    for bad in ["5 BUTTON TUNES", "BUTTON TUNES", "FREESTYLE", "ONLINE OPEN MATCH", "4B", ""] {
        assert!(!looks_like_two_player_header(bad), "{bad}");
    }
}

#[test]
fn score_text_for_screen_type() {
    for ok in ["998655", "1000000", "1,000,000", "14240", "999740 "] {
        assert!(looks_like_score_text(ok), "{ok} should look like a score");
    }
    // machine-data 선곡 화면에서 실제로 읽힌 오탐 문자열
    for bad in ["101 平1", "113", "133", "201 VvoiiRoverRemix-", "12 314  treaingmCHU!",
                "E201MSupPPre 10%Remi", "空 登401919", "1002", "3002", "900", "00", ""] {
        assert!(!looks_like_score_text(bad), "{bad} should not look like a score");
    }
}

#[test]
fn score_digits_drop_last_two() {
    assert_eq!(parse_score_digits("999740"), Some(9_997));
    assert_eq!(parse_score_digits("14240"), Some(142));
    assert_eq!(parse_score_digits("1000000"), Some(10_000));
    assert_eq!(parse_score_digits("1,000,000"), Some(10_000));
    assert_eq!(parse_score_digits("99"), None);
    assert_eq!(format_rate(9_997), "99.97");
    assert_eq!(format_rate(142), "1.42");
}

#[test]
fn break_reads_digits_only() {
    // 라벨 오인식(BREAN)만 있으면 숫자 없음 → None (위치는 BREAK로 이미 확정)
    assert_eq!(parse_break_value("BREAN"), None);
    assert_eq!(parse_break_value("BREAK"), None);
    // 0 또는 자연수만
    assert_eq!(parse_break_value("0"), Some(0));
    assert_eq!(parse_break_value("BREAK 0"), Some(0));
    assert_eq!(parse_break_value("1"), Some(1));
    assert_eq!(parse_break_value("22"), Some(22));
    assert_eq!(parse_break_value("BREAN3"), Some(3));
    // 앞쪽 잡음 숫자보다 마지막 연속 숫자(오른쪽 수치) 우선
    assert_eq!(parse_break_value("MAX 1 0"), Some(0));
    assert_eq!(parse_break_value("10% 12"), Some(12));
    assert_eq!(parse_break_value("99999"), None);
}

#[test]
fn title_prefers_korean_when_it_has_hangul() {
    assert_eq!(
        merge_title(
            Some("Fly with me (feat.황정미)".into()),
            Some("Fly with me (feat. )".into())
        ),
        Some("Fly with me (feat.황정미)".into())
    );
    assert_eq!(
        merge_title(
            Some("NB RANGERS-운명의 Destiny".into()),
            Some("NB RANGERS- Destiny".into())
        ),
        Some("NB RANGERS-운명의 Destiny".into())
    );
    assert_eq!(
        merge_title(None, Some("#1f1e33".into())),
        Some("#1f1e33".into())
    );
    assert_eq!(
        clean_ocr("MEGAT∅NiX PHANT∅M + + ++ + + + + +"),
        "MEGATØNiX PHANTØM++"
    );
    assert_eq!(clean_ocr("DATAMOSH+++++++"), "DATAMOSH++");
    assert_eq!(
        merge_title(
            Some("공성전".into()),
            Some("~Pierre Blanche, Yonce Remix~".into())
        ),
        Some("공성전 ~Pierre Blanche, Yonce Remix~".into())
    );
    assert_eq!(
        merge_title(
            Some("카트라이, 크레이지아케이드,버블파이터 Main theme ~CHUCK Remix".into()),
            Some("E|,∃引||,耳|E Main theme ~CHUCK Remix~".into())
        ),
        Some("카트라이, 크레이지아케이드,버블파이터 Main theme ~CHUCK Remix".into())
    );
    assert_eq!(clean_ocr("脳天直擊"), "脳天直撃");
    assert_eq!(parse_button("6BUTTON"), Some(6));
    assert!(is_random_title("RANDOM"));
    assert!(!is_random_title("RANDOM ACCESS"));
}

#[test]
fn selected_slot_follows_font_color_change() {
    // 미선택: 주황 글자 / 선택(칸2): 흰 글자 + 밝은 채움
    let mut image = RgbaImage::from_pixel(40, 8, image::Rgba([20, 20, 20, 255]));
    for s in 0..4_u32 {
        let x0 = s * 10;
        for y in 2..6 {
            for x in x0 + 2..x0 + 8 {
                let color = if s == 2 {
                    image::Rgba([245, 245, 245, 255])
                } else {
                    image::Rgba([220, 140, 20, 255])
                };
                image.put_pixel(x, y, color);
            }
        }
        if s == 2 {
            for y in 0..8 {
                for x in x0..x0 + 10 {
                    if image.get_pixel(x, y)[0] < 40 {
                        image.put_pixel(x, y, image::Rgba([210, 150, 30, 255]));
                    }
                }
            }
        }
    }
    assert_eq!(selected_slot(&image, 4), Some(2));
    let dark = RgbaImage::from_pixel(40, 8, image::Rgba([20, 20, 20, 255]));
    assert_eq!(selected_slot(&dark, 4), None);
}

#[test]
fn difficulty_text_maps_to_labels() {
    assert_eq!(parse_difficulty("NORMAL"), Some("NM"));
    assert_eq!(parse_difficulty("HARD"), Some("HD"));
    assert_eq!(parse_difficulty("MAXIMUM"), Some("MX"));
    assert_eq!(parse_difficulty("SC"), Some("SC"));
    assert_eq!(parse_difficulty("sc"), Some("SC"));
    assert_eq!(parse_difficulty("???"), None);
}

#[test]
fn free_match_f_absent_on_dark_strip() {
    let dark = RgbaImage::from_pixel(160, 60, image::Rgba([20, 20, 20, 255]));
    assert!(!has_free_match_f(&dark));
}

#[test]
fn capture_machine_difficulty_samples() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../capture-machine");
    let cases = [
        ("NM", 0_usize),
        ("HD", 1),
        ("MX", 2),
        ("SC", 3),
    ];
    let mut total = 0_usize;
    for (folder, expect) in cases {
        let dir = root.join(folder);
        for entry in std::fs::read_dir(&dir).unwrap_or_else(|e| panic!("{dir:?}: {e}")) {
            let path = entry.unwrap().path();
            if path.extension().and_then(|e| e.to_str()) != Some("png") {
                continue;
            }
            total += 1;
            let image = image::open(&path)
                .unwrap_or_else(|e| panic!("{}: {e}", path.display()))
                .to_rgba8();
            assert_eq!(
                selected_slot(&image, 4),
                Some(expect),
                "{} usable_runs={:?} → {:?}",
                path.display(),
                usable_button_runs(&image),
                selected_slot(&image, 4)
            );
        }
    }
    assert!(total >= 100, "expected capture-machine samples, got {total}");
}
