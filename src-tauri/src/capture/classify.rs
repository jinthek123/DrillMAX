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

/// 화면 유형 판별. 색 신호(거의 공짜)로 후보를 먼저 좁히고, OCR은 결과가 갈리는 칸만 한 번씩 읽는다.
/// 예전 판별(헤더 글자 → Type3 F → Type6 → Type4 → Type5 → Type2 → Type1)과 결과가 같다.
/// - 같은 칸을 두 번 읽던 것(`N BUTTON TUNES`, Type5 SCORE)은 한 번만 읽는다(같은 화면이면 OCR 결과도 같다).
/// - 원형 F(색)가 보이면 헤더 글자 확인 뒤 바로 Type3으로 정한다(예전엔 결과창 칸까지 다 읽었다).
/// - 앞 유형이 이미 정해지면 뒤 유형 칸(Type4·결과창 SCORE)은 읽지 않는다.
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
    // 색 신호: Open Match 로비의 원형 F.
    let free_match = recognize::looks_like_free_match(screen);
    if recognize::has_freestyle_header(engine, screen) {
        return ScreenKind::FreestyleSelect;
    }
    // 왼쪽 위 `N BUTTON TUNES`는 Freestyle 결과창에만 있다 (Free Match 결과는 `4B TUNES` 형식).
    // 판정 상세가 열려 왼쪽 칸 숫자·마우스 커서가 Type4·Type3처럼 보여도 이 글자가 있으면 결과창이다.
    // 단 `FREE MATCH` 글자가 함께 읽히면 예전처럼 Type3이 먼저다.
    // 원형 F(색)가 보이면 여기서 Type3으로 정해, 뒤 결과창 칸(Type6·4·5·SCORE)은 읽지 않는다.
    if recognize::has_free_match_text(engine, screen) {
        return ScreenKind::OpenMatchLobby;
    }
    if recognize::has_freestyle_button_header(engine, screen) {
        return ScreenKind::FreestyleResult;
    }
    if free_match {
        return ScreenKind::OpenMatchLobby;
    }
    // 2인 결과창도 ROI4 SCORE 칸에 숫자가 걸리므로 type4보다 먼저 본다.
    if recognize::looks_like_type6(engine, screen) {
        return ScreenKind::FreeMatchTwoPlayer;
    }
    // RIGHT-GEAR를 켠 사용자의 Free Match 결과(혼자·3인 이상)는 보통 Type5(내 기록 오른쪽)다.
    // 그때는 Type5를 먼저 보고, 맞으면 Type4 칸 읽기를 건너뛴다. 아니면 Type4 → Type5.
    let right_first = two_player_right();
    if right_first && recognize::looks_like_type5(engine, screen) {
        return ScreenKind::FreeMatchRight;
    }
    if recognize::looks_like_type4(engine, screen) {
        return ScreenKind::FreeMatchLeft;
    }
    // 내 기록이 오른쪽인 결과창. 위에서 이미 읽었으면 다시 읽지 않는다.
    if !right_first && recognize::looks_like_type5(engine, screen) {
        return ScreenKind::FreeMatchRight;
    }
    if recognize::looks_like_result_screen(engine, screen) {
        ScreenKind::FreestyleResult
    } else {
        ScreenKind::FreestyleSelect
    }
}

