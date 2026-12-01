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
    /// 라운드 결과(versus 인게임 `ROUND N` 패널). 어느 쪽 값을 읽을지는 기어로 정한다.
    RoundResult(Gear),
    /// 버서스 최종 결과(`RESULT`, 라운드 3줄, ROI9). 내 점수는 GEAR L·C면 왼쪽, R이면 오른쪽.
    VersusResult(roi::Roi9Layout),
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
                if two_player_right() {
                    // 내 기록이 오른쪽인 2인 결과창 (설정으로 고른다)
                    (roi::ROI7, recognize::read_roi6, "type7", "2인 결과창으로 보이지만 신호가 약합니다")
                } else {
                    (roi::ROI6, recognize::read_roi6, "type6", "2인 결과창으로 보이지만 신호가 약합니다")
                }
            }
            Self::RoundResult(Gear::Left) => {
                (roi::ROI8_L, recognize::read_roi8, "type8-l", "라운드 결과로 보이지만 신호가 약합니다")
            }
            Self::RoundResult(Gear::Right) => {
                (roi::ROI8_R, recognize::read_roi8, "type8-r", "라운드 결과로 보이지만 신호가 약합니다")
            }
            Self::RoundResult(Gear::Center) => {
                (roi::ROI8_C, recognize::read_roi8_c, "type8-c", "라운드 결과로 보이지만 신호가 약합니다")
            }
            Self::OpenMatchLobby => unreachable!("type3 is read by analyze_roi3"),
            Self::VersusResult(_) => unreachable!("type9 is read by analyze_roi9"),
        };
        ReadSpec { fields, read, screen_type, weak_message }
    }
}

/// 화면 유형 판별.
/// 1. 왼쪽 위 `FREESTYLE` 글자 → Type1, `FREE MATCH` 뱃지 글자 → Type3,
///    `N BUTTON TUNES` → Type2 (바로 확정).
/// 2. 아니면 기존 순서: Type3(원형 F) → Type6 → Type4 → Type5 → Type2 → Type1.
pub(crate) fn classify_screen(engine: &Engine, screen: &RgbaImage) -> ScreenKind {
    // 라운드 결과(ROUND N 빨간 띠)는 색만 먼저 보므로 거의 공짜다. 패널 자리는 기어 C면 왼쪽, 아니면 가운데.
    // 버서스 최종 결과(RESULT 3줄)도 줄 1 `ROUND 1` 띠 색을 먼저 본다.
    if let Some(layout) = recognize::versus_result_layout(engine, screen) {
        return ScreenKind::VersusResult(layout);
    }
    let gear = current_gear();
    if recognize::looks_like_round_result(engine, screen, gear == Gear::Center) {
        return ScreenKind::RoundResult(gear);
    }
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
    // RIGHT-GEAR를 켠 사용자의 Free Match 결과(혼자·3인 이상)는 보통 Type5(내 기록 오른쪽)다.
    // 그때는 Type5를 먼저 보고, 맞으면 Type4 칸 읽기를 건너뛴다. 아니면 예전처럼 Type4 → Type5.
    if !free_match && !two_player && two_player_right() && recognize::looks_like_type5(engine, screen) {
        return ScreenKind::FreeMatchRight;
    }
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
