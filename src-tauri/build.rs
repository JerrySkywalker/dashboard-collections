fn main() {
    let release = matches!(std::env::var("PROFILE").as_deref(), Ok("release"));
    let msvc = matches!(std::env::var("CARGO_CFG_TARGET_ENV").as_deref(), Ok("msvc"));
    if release && msvc {
        // Make the release executable's link metadata deterministic before bundling.
        println!("cargo:rustc-link-arg-bin=dashboard-collections-demo=/Brepro");
    }
    tauri_build::build()
}
