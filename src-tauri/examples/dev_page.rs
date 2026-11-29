//! 앱 없이 로컬 서버만 띄워 개발자 이미지 분석 페이지를 연다: http://localhost:5174/dev/
//! (앱을 켜면 같은 페이지가 앱의 로컬 서버에서 열리므로, 앱을 켜 둔 동안에는 이걸 쓰지 않는다)
#[tokio::main]
async fn main() -> Result<(), String> {
    drillmax_lib::capture::warm_up_engine();
    drillmax_lib::bridge::start_bridge(5174).await
}
