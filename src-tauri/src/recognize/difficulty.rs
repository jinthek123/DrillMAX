//! 난이도: 선택 칸(바탕색 대비)과 결과창 뱃지(OCR + 색).

use super::*;

pub(crate) fn luma(p: &image::Rgba<u8>) -> f64 {
    0.2126 * p[0] as f64 + 0.7152 * p[1] as f64 + 0.0722 * p[2] as f64
}

/// 테두리·글자 영향을 줄이려고 칸 안쪽 중앙대만 본다.
pub(crate) fn slot_bg_mean(image: &RgbaImage, x0: u32, x1: u32) -> Option<([f64; 3], f64)> {
    let (_, h) = image.dimensions();
    if x1 <= x0 || h == 0 {
        return None;
    }
    let inset_x = ((x1 - x0) / 8).max(1);
    let ix0 = x0 + inset_x;
    let ix1 = x1.saturating_sub(inset_x).max(ix0 + 1);
    let iy0 = (h / 4).min(h.saturating_sub(1));
    let iy1 = (h - h / 4).max(iy0 + 1);
    let mut sum = [0.0_f64; 3];
    let mut sum_l = 0.0;
    let mut n = 0_u32;
    for y in iy0..iy1 {
        for x in ix0..ix1 {
            let p = image.get_pixel(x, y);
            sum[0] += p[0] as f64;
            sum[1] += p[1] as f64;
            sum[2] += p[2] as f64;
            sum_l += luma(p);
            n += 1;
        }
    }
    if n == 0 {
        return None;
    }
    let inv = 1.0 / n as f64;
    Some(([sum[0] * inv, sum[1] * inv, sum[2] * inv], sum_l * inv))
}

pub(crate) fn rgb_dist(a: [f64; 3], b: [f64; 3]) -> f64 {
    let dr = a[0] - b[0];
    let dg = a[1] - b[1];
    let db = a[2] - b[2];
    (dr * dr + dg * dg + db * db).sqrt()
}

/// 실제로 보이는 난이도 칸. MX처럼 빠진 칸은 빈 간격으로 남는다.
pub(crate) fn button_runs(image: &RgbaImage) -> Vec<(u32, u32)> {
    let (w, h) = image.dimensions();
    if w == 0 || h == 0 {
        return Vec::new();
    }
    let mut activity = vec![0.0_f64; w as usize];
    for (x, score) in activity.iter_mut().enumerate() {
        let mut hit = 0_u32;
            for y in 0..h {
            let p = image.get_pixel(x as u32, y);
            let chroma = p[0].max(p[1]).max(p[2]) as i32 - p[0].min(p[1]).min(p[2]) as i32;
            if luma(p) > 40.0 || chroma > 40 {
                hit += 1;
            }
        }
        *score = hit as f64 / h as f64;
    }
    let mut smooth = vec![0.0_f64; w as usize];
    for x in 0..w as usize {
        let lo = x.saturating_sub(2);
        let hi = (x + 3).min(w as usize);
        smooth[x] = activity[lo..hi].iter().sum::<f64>() / (hi - lo) as f64;
    }
    let thr = 0.08;
    let min_w = (w / 20).max(12);
    let mut runs = Vec::new();
    let mut x = 0_usize;
    while x < w as usize {
        if smooth[x] < thr {
            x += 1;
            continue;
        }
        let start = x;
        while x < w as usize && smooth[x] >= thr {
            x += 1;
        }
        if (x - start) as u32 >= min_w {
            runs.push((start as u32, x as u32));
        }
    }
    runs
}

/// 칸 중심 x가 4등분 중 어디에 가장 가까운지로 NM/HD/MX/SC 위치를 추정한다.
pub(crate) fn slot_index_for_run(x0: u32, x1: u32, width: u32, slots: usize) -> usize {
    let center = (x0 + x1) as f64 / 2.0;
    let idx = ((center * slots as f64) / width as f64).floor() as usize;
    idx.min(slots.saturating_sub(1))
}

pub(crate) fn pick_selected_run(image: &RgbaImage, runs: &[(u32, u32)]) -> Option<usize> {
    if runs.is_empty() {
        return None;
    }
    if runs.len() == 1 {
        return Some(0);
    }
    let stats: Vec<Option<([f64; 3], f64)>> = runs
        .iter()
        .map(|&(x0, x1)| slot_bg_mean(image, x0, x1))
        .collect();
    if stats.iter().any(Option::is_none) {
        return None;
    }
    let stats: Vec<([f64; 3], f64)> = stats.into_iter().map(Option::unwrap).collect();

    // 선택 칸 바탕이 나머지 평균과 확연히 다른지 (흰/검은 글자 무관)
    let mut scores = Vec::with_capacity(stats.len());
    for i in 0..stats.len() {
        let mut peer_rgb = [0.0_f64; 3];
        let mut peer_l = 0.0;
        let mut n = 0_u32;
        for (j, (rgb, lum)) in stats.iter().enumerate() {
            if j == i {
                continue;
            }
            peer_rgb[0] += rgb[0];
            peer_rgb[1] += rgb[1];
            peer_rgb[2] += rgb[2];
            peer_l += lum;
            n += 1;
        }
        if n == 0 {
            scores.push(0.0);
            continue;
        }
        let inv = 1.0 / n as f64;
        peer_rgb[0] *= inv;
        peer_rgb[1] *= inv;
        peer_rgb[2] *= inv;
        peer_l *= inv;
        let color = rgb_dist(stats[i].0, peer_rgb);
        let brighter = (stats[i].1 - peer_l).max(0.0);
        scores.push(color + brighter);
    }

    let (best, &best_score) = scores
        .iter()
        .enumerate()
        .max_by(|a, b| a.1.total_cmp(b.1))?;
    let second = scores
        .iter()
        .enumerate()
        .filter(|(i, _)| *i != best)
        .map(|(_, s)| *s)
        .max_by(|a, b| a.total_cmp(b))
        .unwrap_or(0.0);
    if best_score < SELECTED_SCORE_MIN || best_score - second < SELECTED_SCORE_MARGIN {
        return None;
    }
    Some(best)
}

pub(crate) fn usable_button_runs(image: &RgbaImage) -> Vec<(u32, u32)> {
    let (w, _) = image.dimensions();
    let runs = button_runs(image);
    // 칸 하나 너비의 1.5배를 넘는 덩어리는 HD+MX처럼 붙은 것 → 균등 4분할로 넘긴다.
    let max_run = (w / 4 + w / 8).max(1);
    if runs.len() >= 2 && runs.iter().all(|&(a, b)| b.saturating_sub(a) <= max_run) {
        runs
    } else {
        Vec::new()
    }
}

pub(crate) fn crop_run(image: &RgbaImage, x0: u32, x1: u32) -> RgbaImage {
    let (_, h) = image.dimensions();
    let width = x1.saturating_sub(x0).max(1);
    image::imageops::crop_imm(image, x0, 0, width, h).to_image()
}

pub(crate) fn parse_difficulty(text: &str) -> Option<&'static str> {
    let upper = text.to_ascii_uppercase();
    let compact: String = upper.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    // ROI2 뱃지 칸 끝에 걸려 마지막 글자가 잘리는 경우(`MAXIMU`, `NORMA`)도 받는다.
    if compact.contains("NORMA") || compact.contains("ORMAL") || compact == "NM" {
        Some("NM")
    } else if compact.contains("HARD") || compact == "HD" {
        Some("HD")
    } else if compact.contains("MAXIM") || compact.contains("AXIMU") || compact.contains("XIMUM") || compact == "MX" {
        Some("MX")
    } else if compact.contains("SC")
        || compact == "5C"
        || compact == "S0"
        || compact == "SG"
        || compact == "SO"
    {
        // 소형 SC 뱃지 OCR이 5C/S0/SG로 깨지는 경우
        Some("SC")
    } else {
        None
    }
}

pub(crate) fn ocr_difficulty_variants(engine: &Engine, image: &RgbaImage) -> Option<&'static str> {
    if let Some(label) = engine.general_text(image).as_deref().and_then(parse_difficulty) {
        return Some(label);
    }
    let (w, h) = image.dimensions();
    if w == 0 || h == 0 {
        return None;
    }
    // 마젠타/빨간 글자 강화 후 반전·확대
    let mut strong = RgbaImage::new(w, h);
    for (x, y, p) in image.enumerate_pixels() {
        let v = p[0].max(p[1]).max(p[2]);
        strong.put_pixel(x, y, image::Rgba([v, v, v, 255]));
    }
    image::imageops::invert(&mut strong);
    let scaled = upscale_rgba(&strong, 4);
    if let Some(label) = engine.general_text(&scaled).as_deref().and_then(parse_difficulty) {
        return Some(label);
    }
    let mut gray = image::imageops::grayscale(image);
    image::imageops::invert(&mut gray);
    let gray_scaled = image::imageops::resize(
        &gray,
        w.saturating_mul(4).max(1),
        h.saturating_mul(4).max(1),
        image::imageops::FilterType::CatmullRom,
    );
    engine
        .general_text(&DynamicImage::ImageLuma8(gray_scaled).to_rgba8())
        .as_deref()
        .and_then(parse_difficulty)
}

/// 결과창 뱃지: Type4는 SC가 오른쪽 정렬 → 우측 우선 OCR → 색(마젠타 SC).
pub(crate) fn read_difficulty_badge(engine: &Engine, image: &RgbaImage) -> Option<&'static str> {
    let right = right_fraction(image, 0.65);
    let left = left_fraction(image, 0.55);
    for img in [&right, image, &left] {
        if let Some(label) = ocr_difficulty_variants(engine, img) {
            return Some(label);
        }
    }
    // OCR이 `C`/`S`만 남으면 마젠타 색과 합의할 때만 SC (6B 주황바 HD 오인 방지).
    for img in [&right, image] {
        let Some(text) = engine.general_text(img) else {
            continue;
        };
        let compact: String = text
            .to_ascii_uppercase()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric())
            .collect();
        if matches!(compact.as_str(), "C" | "S" | "CS" | "5")
            && difficulty_from_badge_color(img) == Some("SC")
        {
            return Some("SC");
        }
    }
    difficulty_from_badge_color(&right)
        .or_else(|| difficulty_from_badge_color(image))
        .or_else(|| difficulty_from_badge_color(&left))
}

/// SC=마젠타 테두리/글자, HARD=주황, MAXIMUM=보라, NORMAL=파란 계열.
pub(crate) fn difficulty_from_badge_color(image: &RgbaImage) -> Option<&'static str> {
    let (w, h) = image.dimensions();
    if w < 4 || h < 4 {
        return None;
    }
    let mut magenta = 0_u32;
    let mut orange = 0_u32;
    let mut purple = 0_u32;
    let mut blue = 0_u32;
    let mut sum = [0.0_f64; 3];
    let mut n = 0_u32;
    for p in image.pixels() {
        let r = p[0] as f64;
        let g = p[1] as f64;
        let b = p[2] as f64;
        let maxc = r.max(g).max(b);
        let minc = r.min(g).min(b);
        if maxc < 70.0 || maxc - minc < 30.0 {
            continue;
        }
        sum[0] += r;
        sum[1] += g;
        sum[2] += b;
        n += 1;
        // SC 마젠타: R·B 둘 다 높고 G가 뚜렷히 낮음 (테두리/글자)
        if r > 110.0 && b > 100.0 && g < r * 0.72 && g < b * 0.85 && (r + b) > g * 2.4 {
            magenta += 1;
        } else if r > 150.0 && r > b + 45.0 && g > 60.0 && b < 130.0 {
            orange += 1;
        } else if b > 110.0 && r > 70.0 && g < b * 0.8 && b >= r {
            purple += 1;
        } else if b > 130.0 && b > r + 35.0 && b > g + 15.0 {
            blue += 1;
        }
    }
    // MAXIMUM 뱃지도 분홍 기운이 있어, 마젠타만으로 SC 단정하지 않는다.
    // 보라(MX)와 마젠타(SC)가 같이 있으면 더 많은 쪽·비율로 고른다.
    if magenta >= 8 || purple >= 18 {
        if purple > magenta.saturating_mul(2) && purple >= 18 {
            return Some("MX");
        }
        if magenta >= purple.saturating_add(magenta / 4) && magenta >= 8 {
            return Some("SC");
        }
        if purple >= 18 || purple > magenta {
            return Some("MX");
        }
        if magenta >= 8 {
            return Some("SC");
        }
    }
    // Type4: 난이도 칸에 옆 버튼바(6B 주황)가 섞여도, SC 마젠타가 있으면 주황 HD보다 우선.
    if magenta >= 6 {
        return Some("SC");
    }
    if orange >= 18 {
        return Some("HD");
    }
    if blue >= 24 {
        return Some("NM");
    }
    if n < 8 {
        return None;
    }
    let inv = 1.0 / n as f64;
    let (r, g, b) = (sum[0] * inv, sum[1] * inv, sum[2] * inv);
    if r > 150.0 && r > b + 50.0 && g > 70.0 && b < 120.0 {
        return Some("HD");
    }
    if r > 100.0 && b > 90.0 && g < r * 0.78 && g < b * 0.9 {
        return Some("SC");
    }
    if b > 100.0 && r > 80.0 && g < b * 0.85 && b >= r {
        return Some("MX");
    }
    if b > 120.0 && b > r + 30.0 && b > g + 10.0 {
        return Some("NM");
    }
    None
}

/// 보이는 칸만 모은 뒤 선택된 칸을 고른다. MX처럼 빠진 칸은 건너뛴다.
/// 가능하면 OCR로 확정하고, 실패하면 칸 위치로 labels에 대응한다.
pub(crate) fn read_difficulty(
    engine: &Engine,
    image: &RgbaImage,
    labels: &[&'static str],
) -> Option<&'static str> {
    let (w, _) = image.dimensions();
    if labels.is_empty() || w == 0 {
        return None;
    }
    let runs = usable_button_runs(image);
    let (x0, x1) = if runs.is_empty() {
        let bounds: Vec<(u32, u32)> = (0..labels.len() as u32)
            .map(|s| (s * w / labels.len() as u32, (s + 1) * w / labels.len() as u32))
            .collect();
        let idx = pick_selected_run(image, &bounds)?;
        bounds[idx]
    } else {
        let idx = pick_selected_run(image, &runs)?;
        runs[idx]
    };
    let patch = crop_run(image, x0, x1);
    if let Some(label) = engine.general_text(&patch).as_deref().and_then(parse_difficulty) {
        if labels.contains(&label) {
            return Some(label);
        }
    }
    let idx = slot_index_for_run(x0, x1, w, labels.len());
    labels.get(idx).copied()
}

pub(crate) fn read_difficulty_slot_only(
    image: &RgbaImage,
    labels: &[&'static str],
) -> Option<&'static str> {
    let (w, _) = image.dimensions();
    if labels.is_empty() || w == 0 {
        return None;
    }
    let runs = usable_button_runs(image);
    let (x0, x1) = if runs.is_empty() {
        let bounds: Vec<(u32, u32)> = (0..labels.len() as u32)
            .map(|s| (s * w / labels.len() as u32, (s + 1) * w / labels.len() as u32))
            .collect();
        let idx = pick_selected_run(image, &bounds)?;
        bounds[idx]
    } else {
        let idx = pick_selected_run(image, &runs)?;
        runs[idx]
    };
    let idx = slot_index_for_run(x0, x1, w, labels.len());
    labels.get(idx).copied()
}

/// 테스트용: 선택 칸의 labels 인덱스.
#[cfg(test)]
pub(crate) fn selected_slot(image: &RgbaImage, slots: usize) -> Option<usize> {
    let (w, _) = image.dimensions();
    if slots == 0 || w < slots as u32 {
        return None;
    }
    let runs = usable_button_runs(image);
    if !runs.is_empty() {
        let run_i = pick_selected_run(image, &runs)?;
        let (x0, x1) = runs[run_i];
        return Some(slot_index_for_run(x0, x1, w, slots));
    }
    let bounds: Vec<(u32, u32)> = (0..slots as u32)
        .map(|s| (s * w / slots as u32, (s + 1) * w / slots as u32))
        .collect();
    pick_selected_run(image, &bounds)
}

pub(crate) fn has_icon(image: &RgbaImage) -> bool {
    let total = image.pixels().len();
    if total == 0 {
        return false;
    }
    let bright = image.pixels().filter(|p| luma(p) > ICON_BRIGHT_LUMA).count();
    bright as f64 / total as f64 >= ICON_BRIGHT_RATIO
}
