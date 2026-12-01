//! 앱 안의 로컬 서버 (127.0.0.1:5174).
//! - `/proxy/*`: 웹뷰 CORS를 피해 V-ARCHIVE API(기록 조회·송신·곡 목록)를 중계한다.
//! - `/hang/*`: 행이봇 상수 API를 중계한다 (읽기 전용).
//! - `/dev/`: 개발자용 이미지 분석 페이지 (DrillMAX-dev-data가 있는 PC에서만).
//! V-ARCHIVE 클라이언트(프로그램)는 쓰지 않는다: 앱 혼자 동작한다.
use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Path as AxumPath},
    http::{header, HeaderMap, Method, StatusCode, Uri},
    response::{IntoResponse, Response},
    routing::{any, get, post},
    Json, Router,
};
use bytes::Bytes;
use once_cell::sync::Lazy;
use std::time::Duration;
use tower_http::cors::{Any, CorsLayer};

static HTTP: Lazy<reqwest::Client> = Lazy::new(|| {
    reqwest::Client::builder()
        .user_agent(concat!("DrillMAX/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(30))
        .build()
        .expect("http client")
});

/// 웹뷰 CORS를 피하기 위해 V-ARCHIVE 요청을 로컬 브리지로 중계한다.
async fn proxy_varchive(
    method: Method,
    AxumPath(path): AxumPath<String>,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    relay("https://v-archive.net", method, path, uri, headers, body).await
}

/// 행이봇 상수 API (최신 행이봇 상수 불러오기). 읽기만 한다.
const HANG2BOT_API: &str = "https://djmax-bf8a54aa6ab0.herokuapp.com";

async fn proxy_hang2bot(
    method: Method,
    AxumPath(path): AxumPath<String>,
    uri: Uri,
    headers: HeaderMap,
) -> Response {
    if method != Method::GET && method != Method::OPTIONS {
        return StatusCode::METHOD_NOT_ALLOWED.into_response();
    }
    relay(HANG2BOT_API, method, path, uri, headers, Bytes::new()).await
}

/// `base/{path}?{query}`로 요청을 그대로 넘기고 응답을 돌려준다.
async fn relay(
    base: &str,
    method: Method,
    path: String,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    if method == Method::OPTIONS {
        return StatusCode::NO_CONTENT.into_response();
    }

    // path traversal / 외부 호스트 차단
    if path.contains("..") || path.starts_with('/') {
        return (
            StatusCode::BAD_REQUEST,
            Json(serde_json::json!({
                "success": false,
                "message": "잘못된 프록시 경로",
            })),
        )
            .into_response();
    }

    let query = uri
        .query()
        .map(|q| format!("?{q}"))
        .unwrap_or_default();
    let url = format!("{base}/{path}{query}");

    let mut req = HTTP.request(method.clone(), &url);
    if let Some(auth) = headers.get(header::AUTHORIZATION) {
        req = req.header(header::AUTHORIZATION, auth.clone());
    }
    if let Some(ct) = headers.get(header::CONTENT_TYPE) {
        req = req.header(header::CONTENT_TYPE, ct.clone());
    }
    if !body.is_empty() {
        req = req.body(body);
    }

    match req.send().await {
        Ok(upstream) => {
            let status =
                StatusCode::from_u16(upstream.status().as_u16()).unwrap_or(StatusCode::BAD_GATEWAY);
            let content_type = upstream
                .headers()
                .get(header::CONTENT_TYPE)
                .cloned();
            match upstream.bytes().await {
                Ok(bytes) => {
                    let mut res = Response::new(Body::from(bytes));
                    *res.status_mut() = status;
                    if let Some(ct) = content_type {
                        res.headers_mut().insert(header::CONTENT_TYPE, ct);
                    }
                    res
                }
                Err(e) => (
                    StatusCode::BAD_GATEWAY,
                    Json(serde_json::json!({
                        "success": false,
                        "message": format!("업스트림 본문 읽기 실패: {e}"),
                    })),
                )
                    .into_response(),
            }
        }
        Err(e) => (
            StatusCode::BAD_GATEWAY,
            Json(serde_json::json!({
                "success": false,
                "message": format!("V-ARCHIVE 연결 실패: {e}"),
            })),
        )
            .into_response(),
    }
}

/// 개발자용 이미지 분석 페이지 (`DrillMAX-dev-data/IMAGE-SOLUTION/index.html`). 개발 PC에서만 열린다.
async fn dev_page() -> Response {
    match crate::capture::analyze_solution_page() {
        Ok(html) => (
            [
                (header::CONTENT_TYPE, "text/html; charset=utf-8"),
                (header::CACHE_CONTROL, "no-store"),
            ],
            html,
        )
            .into_response(),
        Err(_) => (
            StatusCode::NOT_FOUND,
            "개발용 페이지는 DrillMAX-dev-data가 있는 PC에서만 열립니다.",
        )
            .into_response(),
    }
}

/// 개발 페이지에서만 받는다: 다른 사이트가 이 PC의 인식 엔진을 돌리지 못하게.
fn from_dev_page(headers: &HeaderMap, port: u16) -> bool {
    match headers.get(header::ORIGIN).and_then(|o| o.to_str().ok()) {
        None => true,
        Some(origin) => {
            origin == format!("http://localhost:{port}") || origin == format!("http://127.0.0.1:{port}")
        }
    }
}

/// 올린 스크린샷 한 장(본문 = 이미지 파일 그대로)을 앱과 같은 경로로 분석한다.
async fn dev_analyze(uri: Uri, headers: HeaderMap, body: Bytes) -> Response {
    if !from_dev_page(&headers, BRIDGE_PORT) {
        return (StatusCode::FORBIDDEN, "개발 페이지에서만 쓸 수 있습니다.").into_response();
    }
    // `?gear=L|C|R` (페이지에서 고른 기어). 없으면 L.
    let gear = uri
        .query()
        .and_then(|q| q.split('&').find_map(|kv| kv.strip_prefix("gear=")))
        .and_then(crate::capture::Gear::parse)
        .unwrap_or(crate::capture::Gear::Left);
    // `?hj=1` (페이지의 하판 켜기). 없으면 끔.
    let hard_judgement = uri
        .query()
        .is_some_and(|q| q.split('&').any(|kv| kv == "hj=1"));
    let result = tokio::task::spawn_blocking(move || {
        crate::capture::analyze_image_bytes(&body, gear, hard_judgement)
    })
    .await;
    match result {
        Ok(Ok(r)) => Json(r).into_response(),
        Ok(Err(e)) => (StatusCode::BAD_REQUEST, e).into_response(),
        Err(e) => (StatusCode::INTERNAL_SERVER_ERROR, e.to_string()).into_response(),
    }
}

/// 브리지 포트 (lib.rs의 start_bridge 호출과 같다)
const BRIDGE_PORT: u16 = 5174;
/// 개발 페이지에 올리는 스크린샷 최대 크기 (4K PNG도 들어가게)
const DEV_UPLOAD_LIMIT: usize = 64 * 1024 * 1024;

pub async fn start_bridge(port: u16) -> Result<(), String> {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .route("/proxy/{*path}", any(proxy_varchive))
        .route("/hang/{*path}", any(proxy_hang2bot))
        .route("/dev", get(dev_page))
        .route("/dev/", get(dev_page))
        .route(
            "/dev/analyze",
            post(dev_analyze).layer(DefaultBodyLimit::max(DEV_UPLOAD_LIMIT)),
        )
        .layer(cors);

    let listener = tokio::net::TcpListener::bind(("127.0.0.1", port))
        .await
        .map_err(|e| format!("브리지 포트 {port} bind 실패: {e}"))?;

    eprintln!("[drillmax-bridge] http://127.0.0.1:{port}");

    axum::serve(listener, app)
        .await
        .map_err(|e| format!("브리지 서버 오류: {e}"))?;
    Ok(())
}
