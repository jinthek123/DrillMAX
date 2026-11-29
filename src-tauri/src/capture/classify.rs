//! 화면 유형(Type1~6) 판별과 유형별 읽기 설정.

use super::*;

/// 분석 화면 유형. `type1`~`type6` 순서와 같다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ScreenKind {
    FreestyleSelect,
    FreestyleResult,
    OpenMatchLobby,
    FreeMatchLeft,
    FreeMatchRight,
    FreeMatchTwoPlayer,
}

pub(crate) type ReadRoi = fn(&Engine, &RoiFrame, Option<&RgbaImage>) -> Roi1Values;

/// 유형별로 읽을 ROI, 읽는 함수, 보고용 이름, 신호가 약할 때 문구.
pub(crate) struct ReadSpec {
    pub(crate) fields: &'static [roi::RoiField],
    pub(crate) read: ReadRoi,
    pub(crate) screen_type: &'static str,
    pub(crate) weak_message: &'static str,
}

impl ScreenKind {
    /// Type3은 `analyze_roi3`로 따로 읽으므로 여기 오지 않는다.
    pub(crate) fn read_spec(self) -> ReadSpec {
        let (fields, read, screen_type, weak_message): (_, ReadRoi, _, _) = match self {
            Self::FreestyleSelect => (
                roi::ROI1,
                recognize::read_roi1,
                "type1",
                "선택창으로 보기 어렵거나 인식 신호가 약합니다",
            ),
            Self::FreestyleResult => {
                (roi::ROI2, recognize::read_roi2, "type2", "결과창으로 보이지만 신호가 약합니다")
            }
            Self::FreeMatchLeft => {
                (roi::ROI4, recognize::read_roi4, "type4", "Type4로 보이지만 신호가 약합니다")
            }
            Self::FreeMatchRight => (
                roi::ROI5,
                recognize::read_roi5,
                "type5",
                "내 기록이 오른쪽인 결과창으로 보이지만 신호가 약합니다",
            ),
            Self::FreeMatchTwoPlayer => {
                (roi::ROI6, recognize::read_roi6, "type6", "2인 결과창으로 보이지만 신호가 약합니다")
            }
            Self::OpenMatchLobby => unreachable!("type3 is read by analyze_roi3"),
        };
        ReadSpec { fields, read, screen_type, weak_message }
    }
}

/// 화면 유형 판별.
/// 1. 왼쪽 위 `FREESTYLE` 글자 → Type1, `FREE MATCH` 뱃지 글자 → Type3,
///    `N BUTTON TUNES` → Type2 (바로 확정).
/// 2. 아니면 기존 순서: Type3(원형 F) → Type6 → Type4 → Type5 → Type2 → Type1.
pub(crate) fn classify_screen(engine: &Engine, screen: &RgbaImage) -> ScreenKind {
    if recognize::has_freestyle_header(engine, screen) {
        return ScreenKind::FreestyleSelect;
    }
    if recognize::has_free_match_text(engine, screen) {
        return ScreenKind::OpenMatchLobby;
    }
    // 왼쪽 위 `N BUTTON TUNES`는 Freestyle 결과창에만 있다 (Free Match 결과는 `4B TUNES` 형식).
    if recognize::has_freestyle_button_header(engine, screen) {
        return ScreenKind::FreestyleResult;
    }
    let mut free_match = recognize::looks_like_free_match(screen);
    // 2인 결과창도 ROI4 SCORE 칸에 숫자가 걸리므로 type4보다 먼저 본다.
    let two_player = !free_match && recognize::looks_like_type6(engine, screen);
    let mut free_match_left = recognize::looks_like_type4(engine, screen);
    let result_screen = recognize::looks_like_result_screen(engine, screen);
    // 판정 상세(JUDGEMENT DETAILS)가 열린 Freestyle 결과창은 왼쪽 칸 숫자가 Type4 점수처럼,
    // 마우스 커서가 Type3 `F` 표시처럼 보일 수 있다. 결과창 점수와 `N BUTTON TUNES`가 함께 있으면 결과창.
    if (free_match || free_match_left)
        && result_screen
        && recognize::has_freestyle_button_header(engine, screen)
    {
        free_match = false;
        free_match_left = false;
    }
    if free_match {
        ScreenKind::OpenMatchLobby
    } else if two_player {
        ScreenKind::FreeMatchTwoPlayer
    } else if free_match_left {
        ScreenKind::FreeMatchLeft
    // 내 기록이 오른쪽인 결과창. 앞의 유형이 아닐 때만 OCR 한 번을 더 쓴다.
    } else if recognize::looks_like_type5(engine, screen) {
        ScreenKind::FreeMatchRight
    } else if result_screen {
        ScreenKind::FreestyleResult
    } else {
        ScreenKind::FreestyleSelect
    }
}
