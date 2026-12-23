fn main() {
    // 개발 빌드에만 이 폴더 경로를 넣는다. 설치본(scripts/pack.mjs)에는 PC 경로가 남지 않게 뺀다.
    println!("cargo:rerun-if-env-changed=DRILLMAX_PACK");
    if std::env::var_os("DRILLMAX_PACK").is_none() {
        if let Ok(dir) = std::env::var("CARGO_MANIFEST_DIR") {
            println!("cargo:rustc-env=DRILLMAX_DEV_ROOT={dir}");
        }
    }
    tauri_build::build()
}
