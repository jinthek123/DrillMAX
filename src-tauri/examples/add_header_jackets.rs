//! 결과창 머리줄 자켓 표(`assets/jackets/header_jackets.bin`)에 곡을 더한다. 이미 있는 제목은 건너뛴다.
//! `add_header_jackets <제목\t결과창 화면 경로 목록.tsv>` — 화면은 Type2·4~7처럼 머리줄 자켓(ROI2_JACKET)이 보이는 결과창.
//! 다른 곡 대표와의 가장 가까운 차도 출력한다 (서로 다른 곡끼리는 HEADER_JACKET_MAX_DIFF보다 멀어야 한다).
use drillmax_lib::recognize::{jacket_diff, jacket_thumb, HEADER_JACKET_MAX_DIFF};
use drillmax_lib::roi;
use std::path::PathBuf;

fn read_table(bytes: &[u8]) -> Vec<(String, Vec<u8>)> {
    let px = 16 * 16 * 3;
    let (mut out, mut b) = (Vec::new(), bytes);
    while b.len() >= 2 {
        let n = u16::from_le_bytes([b[0], b[1]]) as usize;
        if b.len() < 2 + n + px {
            break;
        }
        out.push((String::from_utf8_lossy(&b[2..2 + n]).into_owned(), b[2 + n..2 + n + px].to_vec()));
        b = &b[2 + n + px..];
    }
    out
}

fn to_image(rgb: &[u8]) -> image::RgbaImage {
    image::RgbaImage::from_fn(16, 16, |x, y| {
        let i = ((y * 16 + x) * 3) as usize;
        image::Rgba([rgb[i], rgb[i + 1], rgb[i + 2], 255])
    })
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let list = std::env::args().nth(1).ok_or("usage: add_header_jackets <list.tsv>")?;
    let bin = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("assets/jackets/header_jackets.bin");
    let mut table = read_table(&std::fs::read(&bin)?);
    let before = table.len();
    for line in std::fs::read_to_string(&list)?.lines().filter(|l| !l.trim().is_empty()) {
        let (title, path) = line.split_once('\t').ok_or("line: 제목<TAB>경로")?;
        if table.iter().any(|(t, _)| t == title) {
            println!("skip (있음) {title}");
            continue;
        }
        let screen = image::open(path)?.to_rgba8();
        let screen = roi::normalize_screen(&screen).into_owned();
        let thumb = jacket_thumb(&roi::crop_ref(&screen, roi::ROI2_JACKET));
        let nearest = table
            .iter()
            .map(|(t, rgb)| (t.clone(), jacket_diff(&thumb, &to_image(rgb))))
            .min_by(|a, b| a.1.total_cmp(&b.1));
        if let Some((t, d)) = &nearest {
            let warn = if *d <= HEADER_JACKET_MAX_DIFF { "  ← 너무 가까움" } else { "" };
            println!("add {title}  (가장 가까운 곡 {t} 차 {d:.1}){warn}");
        }
        let rgb: Vec<u8> = thumb.pixels().flat_map(|p| [p[0], p[1], p[2]]).collect();
        table.push((title.to_string(), rgb));
    }
    let mut out = Vec::new();
    for (t, rgb) in &table {
        out.extend_from_slice(&(t.len() as u16).to_le_bytes());
        out.extend_from_slice(t.as_bytes());
        out.extend_from_slice(rgb);
    }
    std::fs::write(&bin, out)?;
    println!("header_jackets.bin {before} → {}", table.len());
    Ok(())
}
