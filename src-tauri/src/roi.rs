use image::{imageops, imageops::FilterType, DynamicImage, RgbaImage};
use serde::Serialize;

/// ROI 좌표는 16:9 화면을 1920×1080으로 놓았을 때의 픽셀이다.
pub const REF_WIDTH: u32 = 1920;
pub const REF_HEIGHT: u32 = 1080;

/// 16:9 판정 허용 오차. 1366×768처럼 정확히 나누어떨어지지 않는 해상도를 받기 위한 값.
const ASPECT_TOLERANCE: f64 = 0.005;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum AspectRatio {
    #[serde(rename = "16:9")]
    Wide16x9,
}

pub fn detect_aspect(width: u32, height: u32) -> Option<AspectRatio> {
    if width == 0 || height == 0 {
        return None;
    }
    let ratio = width as f64 / height as f64;
    let wide = 16.0 / 9.0;
    ((ratio - wide).abs() / wide <= ASPECT_TOLERANCE).then_some(AspectRatio::Wide16x9)
}

/// 16:9 화면을 1920×1080 기준 크기로 맞춘다.
///
/// 박스 좌표는 비율로 잘리지만, 인식 규칙에는 크롭 크기·색 픽셀 개수 같은 1080p 기준 문턱값이 있다.
/// 화면을 먼저 기준 크기로 맞추면 720p·1440p·4K에서도 같은 문턱값이 그대로 맞는다.
/// 이미 1920×1080이거나 16:9가 아니면 그대로 돌려준다(16:9가 아니면 뒤에서 거절된다).
pub fn normalize_screen(screen: &RgbaImage) -> std::borrow::Cow<'_, RgbaImage> {
    let (w, h) = screen.dimensions();
    if (w, h) == (REF_WIDTH, REF_HEIGHT) || detect_aspect(w, h).is_none() {
        return std::borrow::Cow::Borrowed(screen);
    }
    std::borrow::Cow::Owned(imageops::resize(screen, REF_WIDTH, REF_HEIGHT, FilterType::Triangle))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct Rect {
    pub x: u32,
    pub y: u32,
    pub width: u32,
    pub height: u32,
}

impl Rect {
    pub const fn new(x: u32, y: u32, width: u32, height: u32) -> Self {
        Self { x, y, width, height }
    }

    pub fn scaled(self, width: u32, height: u32) -> Self {
        let sx = width as f64 / REF_WIDTH as f64;
        let sy = height as f64 / REF_HEIGHT as f64;
        let x0 = (self.x as f64 * sx).round() as u32;
        let y0 = (self.y as f64 * sy).round() as u32;
        let x1 = (((self.x + self.width) as f64) * sx).round() as u32;
        let y1 = (((self.y + self.height) as f64) * sy).round() as u32;
        let x1 = x1.min(width);
        let y1 = y1.min(height);
        Self::new(x0, y0, x1.saturating_sub(x0).max(1), y1.saturating_sub(y0).max(1))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind")]
pub enum Prep {
    /// 색을 그대로 두고 기준 크기로 맞춘다. 칸의 밝기·색으로 판단하는 필드.
    Color,
    /// 흑백으로 바꾸고 밝은 글자를 어둡게 뒤집은 뒤 기준 크기의 `scale`배로 키운다.
    OcrText { scale: u32 },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind")]
pub enum Method {
    /// `4 BUTTON TUNES`의 숫자. 4, 5, 6, 8 중 하나.
    OcrButton,
    /// 노란 선 왼쪽까지의 곡 제목. 영문·숫자는 Lato, 한글은 Noto Sans KR.
    OcrTitle,
    /// `99.86%` 형식의 HR.
    OcrRate,
    /// 결과창 난이도 뱃지 텍스트 (`NORMAL`/`HARD`/`MAXIMUM`/`SC`).
    OcrDifficulty,
    /// 결과창 BREAK 옆 수치. 값은 항상 0 또는 자연수. `0`이면 MAX COMBO.
    OcrBreak,
    /// 숫자만 담긴 BREAK 칸. 칸 전체를 숫자로 읽는다 (ROI2).
    OcrBreakDigits,
    /// 결과창 점수 숫자. 뒤 2자리 버리고 % (`999740`→`99.97`, `1000000`→PP).
    OcrScore,
    /// 같은 너비로 나눈 칸 중 흰 바탕인 칸이 선택된 값이다.
    SelectedSlot { labels: &'static [&'static str] },
    /// 아이콘이 있으면 참, 빈 어두운 칸이면 거짓.
    Presence,
    /// FREE MATCH 뱃지 왼쪽 흰 원형 F (색·밝기 Presence).
    FreeMatchF,
    /// 판정 뱃지 색: 빨간 `HARD JUDGEMENT`, 보라 `MAX JUDGEMENT`, 없으면 NORMAL (ROI8).
    Judgement,
    /// 자켓 칸. 제목이 잘리는 화면에서 제목을 확인하는 데 쓴다 (ROI8). 칸 자체는 읽지 않는다.
    Jacket,
}

#[derive(Debug, Clone, Copy, Serialize)]
pub struct RoiField {
    pub name: &'static str,
    pub rect: Rect,
    pub prep: Prep,
    pub method: Method,
}

pub const DIFFICULTY_LABELS: &[&str] = &["NM", "HD", "MX", "SC"];

/// Freestyle 곡 선택 화면.
pub const ROI1: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(82, 127, 218, 90),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        name: "difficulty",
        rect: Rect::new(92, 484, 484, 36),
        prep: Prep::Color,
        method: Method::SelectedSlot { labels: DIFFICULTY_LABELS },
    },
    RoiField {
        name: "title",
        rect: Rect::new(776, 536, 759, 54),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        name: "rate",
        rect: Rect::new(172, 579, 137, 26),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrRate,
    },
    RoiField {
        name: "max_combo",
        rect: Rect::new(384, 555, 88, 88),
        prep: Prep::Color,
        method: Method::Presence,
    },
];

/// Freestyle 결과 화면 (Type 2).
/// 좌표: ROI-RANGER 조정 크기(W×H) + Wicked 기준 위치 재정렬 @ 1920×1080.
pub const ROI2: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(62, 21, 201, 86),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        // 자켓 직후~제목만 (453×37). 작곡가·우측 자켓 제외.
        name: "title",
        rect: Rect::new(760, 12, 458, 37),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrTitle,
    },
    RoiField {
        // 난이도 뱃지. 높이·폭은 타이트하되 MAXIMUM 풀 글자가 잘리지 않게 (≥110).
        name: "difficulty",
        rect: Rect::new(675, 74, 118, 32),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        // BREAK 숫자만 (오른쪽 위 판정 요약). 0이면 MAX COMBO, 점수 1,000,000이면 Perfect Play.
        name: "break",
        rect: Rect::new(1047, 171, 125, 37),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreakDigits,
    },
    RoiField {
        name: "rate",
        rect: Rect::new(752, 698, 429, 112),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrScore,
    },
];

/// Online Open Match 로비 (Type 3). 좌표: `changed-json/roi-roi3.json` @ 1920×1080 (composer만 직접 자른 60,302,380×40).
pub const ROI3: &[RoiField] = &[
    RoiField {
        name: "free_match",
        rect: Rect::new(635, 26, 143, 59),
        prep: Prep::Color,
        method: Method::FreeMatchF,
    },
    RoiField {
        name: "button",
        rect: Rect::new(61, 119, 202, 96),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        name: "title",
        rect: Rect::new(722, 531, 536, 61),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    // ambiguous일 때만 사용. 작곡가 한 줄만 (두 줄 제목이어도 작곡가 y는 같다).
    RoiField {
        name: "composer",
        rect: Rect::new(60, 302, 380, 40),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        name: "difficulty",
        rect: Rect::new(79, 459, 488, 47),
        prep: Prep::Color,
        method: Method::SelectedSlot { labels: DIFFICULTY_LABELS },
    },
    // 숫자 줄에 딱 맞춘 칸. 100.00%도 들어간다 (changed-json/roi-roi3.json).
    RoiField {
        name: "rate",
        rect: Rect::new(186, 558, 111, 22),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrRate,
    },
    // 좌측 기록 칸 Combo 옆 MAX COMBO 뱃지 (Type1과 동일 좌표, 덫 Type3 스크린으로 확인).
    // rate==100.00%면 combo_mark가 PerfectPlay로 처리하므로 Presence는 폴백용.
    RoiField {
        name: "max_combo",
        rect: Rect::new(384, 555, 88, 88),
        prep: Prep::Color,
        method: Method::Presence,
    },
];

/// Online Free Match 결과창 (Type 4): 1·3·4·5·6·7인. 좌표: `ROI4/roi-roi4.json` @ 1920×1080.
/// 가장 왼쪽 대형 구역이 내 기록이며 그 구역만 읽는다. `rate` 칸은 SCORE 숫자(→% 환산).
/// 내 기록이 오른쪽 대형 구역인 결과창은 ROI5, 2인 결과창(왼쪽이 내 기록)은 ROI6.
pub const ROI4: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(211, 827, 151, 51),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        // 오른쪽 정렬(SC 짧음 / MAXIMUM 김). 박스 폭을 넉넉히.
        name: "difficulty",
        rect: Rect::new(385, 829, 143, 38),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        name: "title",
        rect: Rect::new(772, 3, 595, 45),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    // ambiguous일 때만 사용 (헤더 작곡가 줄).
    RoiField {
        name: "composer",
        rect: Rect::new(771, 47, 752, 35),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        // SCORE 숫자. 1000000→100.00%/PP, 998246→99.82%.
        name: "rate",
        rect: Rect::new(201, 750, 344, 70),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrScore,
    },
    RoiField {
        // BREAK==0 미판독 시 MAX COMBO 딱지 폴백.
        name: "max_combo",
        rect: Rect::new(401, 556, 144, 144),
        prep: Prep::Color,
        method: Method::Presence,
    },
    RoiField {
        // 숫자만 보면 됨 (0 → MC 후보). BREAK 문구 OCR 불필요.
        name: "break",
        rect: Rect::new(432, 247, 161, 65),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreak,
    },
];

#[derive(Debug)]
pub enum RoiError {
    UnsupportedAspect { width: u32, height: u32 },
}

impl std::fmt::Display for RoiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::UnsupportedAspect { width, height } => {
                write!(f, "16:9가 아닌 화면입니다 ({width}×{height})")
            }
        }
    }
}

pub struct RoiCrop {
    pub field: &'static RoiField,
    /// 캡처 해상도에서 실제로 자른 영역.
    pub pixels: Rect,
    pub raw: RgbaImage,
    pub prepared: DynamicImage,
}

pub struct RoiFrame {
    pub aspect: AspectRatio,
    pub width: u32,
    pub height: u32,
    pub crops: Vec<RoiCrop>,
}

/// Online Free Match 결과창 (Type 5): 내 기록이 오른쪽 대형 구역, 다른 사람 기록이 왼쪽 작은 구역들.
/// 좌표: `machine-data/roi-roi5.json` @ 1920×1080. 칸 구성·읽는 법은 ROI4와 같고 위치만 다르다.
pub const ROI5: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(1392, 828, 150, 46),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        // 오른쪽 정렬(SC 짧음 / MAXIMUM 김).
        name: "difficulty",
        rect: Rect::new(1560, 832, 148, 38),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        name: "title",
        rect: Rect::new(772, 3, 595, 45),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    // ambiguous일 때만 사용 (헤더 작곡가 줄).
    RoiField {
        name: "composer",
        rect: Rect::new(771, 47, 752, 35),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        // SCORE 숫자. 996624→99.66%.
        name: "rate",
        rect: Rect::new(1410, 750, 315, 75),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrScore,
    },
    RoiField {
        name: "max_combo",
        rect: Rect::new(1585, 555, 150, 150),
        prep: Prep::Color,
        method: Method::Presence,
    },
    RoiField {
        name: "break",
        // 숫자 오른쪽 끝이 폭의 85% 근처가 되게 ROI4와 같은 폭(161)으로 둔다.
        // 폭 110이면 `10`의 `1`이 후보 자르기(왼쪽 58%~) 밖으로 나가 `0`→MC로 읽힌다.
        rect: Rect::new(1614, 250, 161, 65),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreak,
    },
];

/// Online Free Match 2인 결과창 (Type 6). 좌표: `machine-data/roi-roi6.json` @ 1920×1080.
/// 왼쪽 구역이 내 기록이며 그 구역만 읽는다. 칸 구성·읽는 법은 ROI4와 같고 위치만 다르다.
pub const ROI6: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(312, 828, 150, 46),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        // 오른쪽 정렬(SC 짧음 / MAXIMUM 김).
        name: "difficulty",
        rect: Rect::new(480, 833, 148, 38),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        name: "title",
        rect: Rect::new(772, 3, 595, 45),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    // ambiguous일 때만 사용 (헤더 작곡가 줄).
    RoiField {
        name: "composer",
        rect: Rect::new(771, 47, 555, 35),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        // SCORE 숫자. 932498→93.24%.
        name: "rate",
        rect: Rect::new(330, 750, 315, 75),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrScore,
    },
    RoiField {
        name: "max_combo",
        rect: Rect::new(505, 555, 150, 150),
        prep: Prep::Color,
        method: Method::Presence,
    },
    RoiField {
        name: "break",
        // 숫자 오른쪽 끝이 폭의 85% 근처가 되게 ROI4와 같은 폭(161)으로 둔다.
        // 폭 110이면 `10`의 `1`이 후보 자르기(왼쪽 58%~) 밖으로 나가 `0`→MC로 읽힌다.
        rect: Rect::new(535, 250, 161, 65),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreak,
    },
];

/// Online Free Match 2인 결과창, 내 기록이 **오른쪽**인 경우 (Type 7). 좌표: `roi-roi7.json` @ 1920×1080.
/// ROI6과 같은 화면이며 내 구역만 오른쪽이다. 어느 쪽을 읽을지는 설정(체크박스)으로 고른다.
pub const ROI7: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(1292, 828, 150, 46),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        // 오른쪽 정렬(SC 짧음 / MAXIMUM 김).
        name: "difficulty",
        rect: Rect::new(1455, 832, 148, 38),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        name: "title",
        rect: Rect::new(772, 3, 595, 45),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    // ambiguous일 때만 사용 (헤더 작곡가 줄).
    RoiField {
        name: "composer",
        rect: Rect::new(771, 47, 752, 35),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        // SCORE 숫자.
        name: "rate",
        rect: Rect::new(1295, 750, 315, 75),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrScore,
    },
    RoiField {
        name: "max_combo",
        rect: Rect::new(1480, 555, 150, 150),
        prep: Prep::Color,
        method: Method::Presence,
    },
    RoiField {
        name: "break",
        // ROI6과 같은 이유로 왼쪽으로 넓혀 폭 161 (json은 1553, 폭 110 → 오른쪽 끝 1663).
        // 폭 110이면 `10`의 `1`이 잘려 `0`→MC로 읽힌다. 오른쪽 끝은 ROI6처럼 json보다 8px 바깥.
        rect: Rect::new(1510, 250, 161, 65),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreak,
    },
];

/// 라운드 결과(versus 인게임, `ROUND N` 패널) 칸. 좌표: `roi-roi8-l/c/r.json` @ 1920×1080.
/// 패널이 가운데(L·R)거나 왼쪽(C)이다. 내 구역이 어느 쪽인지는 화면만으로 모를 수 있어 GEAR 설정으로 고른다.
/// 제목은 패널 폭에서 뒷글자가 잘리므로 자켓으로 확인한다. MAX COMBO 칸은 없고 BREAK 수치로 정한다.
const fn roi8(rate_x: u32, break_x: u32) -> [RoiField; 8] {
    [
        RoiField {
            name: "button",
            rect: Rect::new(743, 259, 121, 42),
            prep: Prep::OcrText { scale: 2 },
            method: Method::OcrButton,
        },
        RoiField {
            name: "difficulty",
            rect: Rect::new(1049, 260, 127, 38),
            prep: Prep::OcrText { scale: 3 },
            method: Method::OcrDifficulty,
        },
        RoiField {
            name: "title",
            rect: Rect::new(837, 163, 343, 37),
            prep: Prep::OcrText { scale: 2 },
            method: Method::OcrTitle,
        },
        // ambiguous일 때만 사용.
        RoiField {
            name: "composer",
            rect: Rect::new(832, 198, 347, 32),
            prep: Prep::OcrText { scale: 2 },
            method: Method::OcrTitle,
        },
        RoiField {
            name: "rate",
            rect: Rect::new(rate_x, 767, 134, 46),
            prep: Prep::OcrText { scale: 3 },
            method: Method::OcrRate,
        },
        RoiField {
            name: "break",
            rect: Rect::new(break_x, 834, 124, 57),
            prep: Prep::OcrText { scale: 3 },
            method: Method::OcrBreakDigits,
        },
        RoiField {
            name: "judgement",
            rect: Rect::new(862, 665, 197, 32),
            prep: Prep::Color,
            method: Method::Judgement,
        },
        RoiField {
            name: "jacket",
            rect: Rect::new(749, 169, 82, 82),
            prep: Prep::Color,
            method: Method::Jacket,
        },
    ]
}

/// 라운드 결과, 패널 가운데 · 내 기록 왼쪽 (Type8-L).
pub const ROI8_L: &[RoiField] = &roi8(775, 782);
/// 라운드 결과, 패널 가운데 · 내 기록 오른쪽 (Type8-R).
pub const ROI8_R: &[RoiField] = &roi8(1011, 1014);
/// 라운드 결과, 패널 왼쪽 (기어 C, Type8-C). 내 기록은 패널 왼쪽 값.
/// 위치는 versus 1796114668.jpg · 1796114724.jpg에서 다시 잰 값 (처음 json은 아래로 20~30px 어긋났다).
pub const ROI8_C: &[RoiField] = &[
    RoiField {
        name: "button",
        rect: Rect::new(86, 264, 121, 36),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrButton,
    },
    RoiField {
        name: "difficulty",
        rect: Rect::new(396, 262, 116, 36),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrDifficulty,
    },
    RoiField {
        name: "title",
        rect: Rect::new(176, 166, 345, 34),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        name: "composer",
        rect: Rect::new(176, 199, 345, 28),
        prep: Prep::OcrText { scale: 2 },
        method: Method::OcrTitle,
    },
    RoiField {
        name: "rate",
        rect: Rect::new(112, 770, 140, 46),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrRate,
    },
    RoiField {
        name: "break",
        rect: Rect::new(126, 840, 110, 50),
        prep: Prep::OcrText { scale: 3 },
        method: Method::OcrBreakDigits,
    },
    RoiField {
        name: "judgement",
        rect: Rect::new(200, 664, 197, 34),
        prep: Prep::Color,
        method: Method::Judgement,
    },
    RoiField {
        name: "jacket",
        rect: Rect::new(89, 169, 82, 82),
        prep: Prep::Color,
        method: Method::Jacket,
    },
];
/// 라운드 결과 패널 맨 위 빨간 `ROUND N` 띠. 가운데 패널(L·R).
pub const ROUND_HEADER_CENTER: Rect = Rect::new(745, 104, 430, 50);
/// 같은 띠, 왼쪽 패널(C).
pub const ROUND_HEADER_LEFT: Rect = Rect::new(85, 105, 425, 45);
/// 왼쪽 패널(C) 내 기록 · 상대 기록 사이 노란 `RATE` 표. 곡이 막 끝난 화면은 띠에 `ROUND N` 글자가 없어 이것으로 확인한다.
pub const ROUND_RATE_LABEL_LEFT: Rect = Rect::new(250, 778, 100, 34);

/// 버서스 최종 결과(`RESULT`, 라운드 3줄) 한 줄의 칸. 좌표: `roi-roi9.json` @ 1920×1080.
/// 한 곡을 두 사람이 친다: 왼쪽 점수(`rate_l`)는 GEAR L·C, 오른쪽 점수(`rate_r`)는 GEAR R의 내 기록.
#[derive(Debug, Clone, Copy)]
pub struct Roi9Row {
    /// 빨간 `ROUND N` / `FINAL ROUND` 띠 (제목 바로 위).
    pub header: Rect,
    pub title: Rect,
    pub bpm: Rect,
    pub button: Rect,
    pub difficulty: Rect,
    /// 자켓에서 보이는 부분 (테두리 안쪽). 정사각형 자켓의 아래쪽이 버튼·난이도 띠에 가려
    /// 폭 전체 · 위쪽 일부만 보인다. 한 변은 `jacket_side`.
    pub jacket: Rect,
    /// 자켓 한 변 (정사각형). 화면 배치마다 조금 다르다.
    pub jacket_side: u32,
    pub rate_l: Rect,
    pub rate_r: Rect,
}

/// ROI9 줄 수와 줄 간격 (줄 1 → 2 → 3, y +280).
pub const ROI9_ROWS: u32 = 3;
pub const ROI9_ROW_STEP: u32 = 280;
/// 라운드 사이 화면: 줄 1이 RESULT보다 71 위, 줄 간격 300.
pub const ROI9_MID_SHIFT_UP: i32 = 71;
pub const ROI9_MID_ROW_STEP: u32 = 300;
/// ROI9 자켓(테두리 안쪽): RESULT 화면은 한 변 120, 보이는 높이 97 (x 900~1020, y 270~367).
/// 라운드 사이 화면은 자켓이 조금 커서 한 변 124, 보이는 높이 102 (x 898~1022, y 198~300).
/// 둘 다 1920×1080 캡처에서 테두리·띠 경계를 픽셀로 잰 값.
pub const ROI9_JACKET_SIDE: u32 = 120;
pub const ROI9_JACKET_VISIBLE: u32 = 97;
pub const ROI9_MID_JACKET_SIDE: u32 = 124;
pub const ROI9_MID_JACKET_VISIBLE: u32 = 102;

/// 버서스 최종 결과 위쪽 큰 `RESULT` 글자 (`roi-roi9.json` `RESULT`). 라운드 사이 화면에는 없다.
pub const ROI9_RESULT_TITLE: Rect = Rect::new(741, 45, 434, 116);

/// ROI9 화면 배치. 줄 위치가 다르고, 자켓은 라운드 사이 화면에서 조금 크다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Roi9Layout {
    /// 경기가 끝난 `RESULT` 화면. 줄 1 띠 y 198, 줄 간격 280.
    Result,
    /// 라운드 사이 화면 (다음 라운드 곡 고르기 전). 끝난 라운드만 띠가 있다.
    /// 줄 1 띠 y 127 (RESULT보다 71 위), 줄 간격 300. versus 1796122982.jpg 등에서 맞춘 값.
    Between,
}

impl Roi9Layout {
    /// 보고용 화면 유형 이름.
    pub const fn screen_type(self) -> &'static str {
        match self {
            Self::Result => "type9",
            Self::Between => "type9-mid",
        }
    }

    /// 플레이어 카드 아래 티어 글자(`DIAMOND I`, `GRAND MASTER` 등). `card` 0 = 왼쪽(`tier_1`), 1 = 오른쪽(`tier_2`).
    /// 버서스는 두 사람 티어가 늘 같다. 좌표: `roi-roi9.json` `tier_1`·`tier_2` (RESULT, y 669).
    /// 라운드 사이 화면은 카드가 25 아래라(글자 y 707~732, RESULT 682~708) y 694.
    pub const fn tier_rect(self, card: usize) -> Rect {
        let x = if card == 0 { 199 } else { 1399 };
        match self {
            Self::Result => Rect::new(x, 669, 323, 47),
            Self::Between => Rect::new(x, 694, 323, 47),
        }
    }
}

const fn roi9_y(base: u32, shift: i32) -> u32 {
    (base as i32 + shift) as u32
}

/// ROI9 `n`번째 줄 (0부터).
pub const fn roi9_row(layout: Roi9Layout, n: u32) -> Roi9Row {
    // RESULT 줄 1 기준 y에 더할 값 (Between은 위로 71, 줄마다 300)
    let shift: i32 = match layout {
        Roi9Layout::Result => (n * ROI9_ROW_STEP) as i32,
        Roi9Layout::Between => (n * ROI9_MID_ROW_STEP) as i32 - ROI9_MID_SHIFT_UP,
    };
    Roi9Row {
        header: Rect::new(805, roi9_y(198, shift), 310, 24),
        title: Rect::new(799, roi9_y(225, shift), 321, 28),
        bpm: Rect::new(903, roi9_y(271, shift), 115, 16),
        button: Rect::new(900, roi9_y(369, shift), 47, 19),
        difficulty: Rect::new(958, roi9_y(371, shift), 57, 15),
        jacket: match layout {
            Roi9Layout::Result => Rect::new(900, roi9_y(270, shift), ROI9_JACKET_SIDE, ROI9_JACKET_VISIBLE),
            // RESULT 기준 y 270 - 71 = 199인데, 실제 테두리 안쪽은 198
            Roi9Layout::Between => {
                Rect::new(898, roi9_y(269, shift), ROI9_MID_JACKET_SIDE, ROI9_MID_JACKET_VISIBLE)
            }
        },
        jacket_side: match layout {
            Roi9Layout::Result => ROI9_JACKET_SIDE,
            Roi9Layout::Between => ROI9_MID_JACKET_SIDE,
        },
        rate_l: Rect::new(674, roi9_y(307, shift), 188, 47),
        rate_r: Rect::new(1057, roi9_y(307, shift), 188, 47),
    }
}

/// 2인 결과창 왼쪽 위 `4B TUNES` 헤더. 다른 화면에는 이 자리에 `nB TUNES`가 없다.
pub const TWO_PLAYER_HEADER: Rect = Rect::new(60, 12, 180, 42);
/// 같은 헤더의 오른쪽 짝(오른쪽 플레이어 `4B TUNES`). 왼쪽이 마우스 커서 등에 가려질 때 쓴다.
/// Open Match 로비에서 선택된 곡의 자켓 (changed-json/roi-roi3.json `jacket`).
/// 두 줄로 접히는 긴 제목은 OCR 대신 이 자켓으로 곡을 정한다.
pub const ROI3_JACKET: Rect = Rect::new(663, 532, 61, 62);
/// 결과창(ROI2) 제목 왼쪽 자켓 (changed-json/roi-roi2.json `jacket`). 라벨 2차 검수용.
pub const ROI2_JACKET: Rect = Rect::new(704, 13, 62, 62);
/// `제목 / 이름` 형식(정규 곡이 아닌 플레이) 결과창의 `PLAY POINT` 머리글 자리
/// (changed-json/roi-roi2.json `play_point_low`). 이 화면은 오른쪽에 PLAY POINT·CLEAR POINT 2박스만 있고
/// DJ CLASS가 없어 PLAY POINT가 아래로 내려온다. 정규 3박스 결과창은 이 자리가 DJ CLASS 박스 안쪽이고,
/// 오른쪽 박스가 없는 예전 결과창은 비어 있다.
pub const PLAY_POINT_LOW_HEADER: Rect = Rect::new(1480, 565, 220, 38);

/// Freestyle 선곡 화면 왼쪽 위 `FREESTYLE` 글자 (changed-json/roi-roi1.json `if_freestyle`).
/// 여기서 `FREESTYLE`이 읽히면 다른 신호를 보지 않고 Type1로 정한다.
pub const FREESTYLE_HEADER: Rect = Rect::new(153, 13, 168, 44);

pub const TWO_PLAYER_HEADER_RIGHT: Rect = Rect::new(1680, 12, 180, 42);

/// 화면 유형(`type1`~`type6`)의 ROI 칸 목록.
pub fn fields_for_type(screen_type: &str) -> Option<&'static [RoiField]> {
    Some(match screen_type {
        "type1" => ROI1,
        "type2" => ROI2,
        "type3" => ROI3,
        "type4" => ROI4,
        "type5" => ROI5,
        "type6" => ROI6,
        "type7" => ROI7,
        "type8-l" => ROI8_L,
        "type8-c" => ROI8_C,
        "type8-r" => ROI8_R,
        _ => return None,
    })
}

/// 화면 유형의 제목 칸. 통합 제목 모델 학습·검증용.
pub fn title_rect_for_type(screen_type: &str) -> Option<Rect> {
    field_rect_for_type(screen_type, "title")
}

/// 분석 보고서 칸 이름 → 읽은 위치. `combo`는 BREAK 칸(없으면 MAX COMBO 칸)에서 정한다.
pub fn field_rect_for_type(screen_type: &str, name: &str) -> Option<Rect> {
    let fields = fields_for_type(screen_type)?;
    let find = |n: &str| fields.iter().find(|f| f.name == n).map(|f| f.rect);
    match name {
        "combo" => find("break").or_else(|| find("max_combo")),
        other => find(other),
    }
}

/// 1920×1080 기준 사각형을 현재 화면에 맞춰 자른다.
pub fn crop_ref(image: &RgbaImage, rect: Rect) -> RgbaImage {
    let (width, height) = image.dimensions();
    let pixels = rect.scaled(width, height);
    imageops::crop_imm(image, pixels.x, pixels.y, pixels.width, pixels.height).to_image()
}

pub fn extract(image: &RgbaImage, fields: &'static [RoiField]) -> Result<RoiFrame, RoiError> {
    let (width, height) = image.dimensions();
    let aspect =
        detect_aspect(width, height).ok_or(RoiError::UnsupportedAspect { width, height })?;
    let crops = fields
        .iter()
        .map(|field| {
            let pixels = field.rect.scaled(width, height);
            let raw =
                imageops::crop_imm(image, pixels.x, pixels.y, pixels.width, pixels.height)
                    .to_image();
            // Rate/Score만 반전·확대 prep. 나머지는 비용 큰 resize 생략.
            let prepared = match field.method {
                Method::OcrRate | Method::OcrScore => prepare(&raw, field),
                _ => DynamicImage::ImageRgba8(RgbaImage::new(1, 1)),
            };
            RoiCrop { field, pixels, raw, prepared }
        })
        .collect();
    Ok(RoiFrame { aspect, width, height, crops })
}

fn prepare(raw: &RgbaImage, field: &RoiField) -> DynamicImage {
    let Rect { width, height, .. } = field.rect;
    match field.prep {
        Prep::Color => {
            DynamicImage::ImageRgba8(imageops::resize(raw, width, height, FilterType::Triangle))
        }
        Prep::OcrText { scale } => {
            let mut gray = imageops::grayscale(raw);
            imageops::invert(&mut gray);
            DynamicImage::ImageLuma8(imageops::resize(
                &gray,
                width * scale,
                height * scale,
                FilterType::CatmullRom,
            ))
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum ComboMark {
    PerfectPlay,
    MaxCombo,
    None,
}

/// `rate_hundredths`는 정확도 × 100 (`100.00%` → 10000).
/// 100.00%면 MAX COMBO 칸은 읽지 않는다.
pub fn combo_mark(rate_hundredths: u32, has_max_combo: impl FnOnce() -> bool) -> ComboMark {
    if rate_hundredths >= 10_000 {
        ComboMark::PerfectPlay
    } else if has_max_combo() {
        ComboMark::MaxCombo
    } else {
        ComboMark::None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_common_16x9_sizes() {
        for (w, h) in [(1920, 1080), (2560, 1440), (3840, 2160), (1280, 720), (1366, 768)] {
            assert_eq!(detect_aspect(w, h), Some(AspectRatio::Wide16x9), "{w}x{h}");
        }
    }

    #[test]
    fn rejects_other_ratios() {
        for (w, h) in [(1920, 1200), (2560, 1080), (3440, 1440), (1024, 768), (0, 0)] {
            assert_eq!(detect_aspect(w, h), None, "{w}x{h}");
        }
    }

    #[test]
    fn title_stops_at_the_yellow_line() {
        let title = ROI1.iter().find(|f| f.name == "title").unwrap();
        let right = (title.rect.x + title.rect.width) as f64 / REF_WIDTH as f64;
        assert!((right - 0.8).abs() < 0.001, "{right}");
        for (w, h) in [(1920, 1080), (2560, 1440), (3840, 2160)] {
            let px = title.rect.scaled(w, h);
            assert!(px.x + px.width <= (w as f64 * 0.8).round() as u32 + 1);
        }
    }

    #[test]
    fn rois_scale_inside_the_frame() {
        for (w, h) in [(1280, 720), (1920, 1080), (2560, 1440), (3840, 2160)] {
            for fields in [ROI1, ROI2, ROI3, ROI4, ROI5, ROI6, ROI7, ROI8_L, ROI8_C, ROI8_R] {
                for field in fields {
                    let px = field.rect.scaled(w, h);
                    assert!(
                        px.x + px.width <= w && px.y + px.height <= h,
                        "{} {w}x{h}",
                        field.name
                    );
                }
            }
        }
    }

    #[test]
    fn extract_rejects_non_16x9() {
        let image = RgbaImage::new(1920, 1200);
        assert!(matches!(
            extract(&image, ROI1),
            Err(RoiError::UnsupportedAspect { width: 1920, height: 1200 })
        ));
    }

    #[test]
    fn normalize_screen_scales_16x9_to_reference() {
        for (w, h) in [(1280, 720), (1366, 768), (2560, 1440), (3840, 2160)] {
            let image = RgbaImage::new(w, h);
            let out = normalize_screen(&image);
            assert!(matches!(out, std::borrow::Cow::Owned(_)));
            assert_eq!(out.dimensions(), (REF_WIDTH, REF_HEIGHT));
        }
        let reference = RgbaImage::new(REF_WIDTH, REF_HEIGHT);
        assert!(matches!(normalize_screen(&reference), std::borrow::Cow::Borrowed(_)));
        // 16:9가 아니면 손대지 않는다 (extract가 거절).
        let other = RgbaImage::new(1920, 1200);
        assert_eq!(normalize_screen(&other).dimensions(), (1920, 1200));
    }

    #[test]
    fn extract_normalizes_crop_sizes() {
        let image = RgbaImage::new(2560, 1440);
        let frame = extract(&image, ROI1).unwrap();
        assert_eq!(frame.crops.len(), ROI1.len());
        for crop in &frame.crops {
            let (w, h) = (crop.prepared.width(), crop.prepared.height());
            match crop.field.method {
                Method::OcrRate | Method::OcrScore => match crop.field.prep {
                    Prep::OcrText { scale } => {
                        assert_eq!(
                            (w, h),
                            (crop.field.rect.width * scale, crop.field.rect.height * scale)
                        );
                    }
                    Prep::Color => assert_eq!((w, h), (crop.field.rect.width, crop.field.rect.height)),
                },
                // 그 외는 prep resize 생략 (1×1 스텁)
                _ => assert_eq!((w, h), (1, 1)),
            }
        }
    }

    #[test]
    fn perfect_play_skips_max_combo() {
        assert_eq!(combo_mark(10_000, || panic!("read max combo")), ComboMark::PerfectPlay);
        assert_eq!(combo_mark(9_986, || true), ComboMark::MaxCombo);
        assert_eq!(combo_mark(9_986, || false), ComboMark::None);
    }
}
