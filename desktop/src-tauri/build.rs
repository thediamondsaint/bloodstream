use std::{fs, path::PathBuf};

fn main() {
    let manifest = PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").expect("manifest dir"));
    let root = manifest.join("../..");
    let dist = manifest.join("../web-dist");
    let assets = dist.join("assets");
    fs::create_dir_all(&assets).expect("create staged frontend directories");
    fs::copy(root.join("index.html"), dist.join("index.html")).expect("stage index.html");
    for asset in [
        "ai-services.mjs",
        "desktop-bridge.mjs",
        "bloodstream-drop.svg",
    ] {
        fs::copy(root.join("assets").join(asset), assets.join(asset))
            .unwrap_or_else(|e| panic!("stage {asset}: {e}"));
    }
    println!("cargo:rerun-if-changed=../../index.html");
    println!("cargo:rerun-if-changed=../../assets/ai-services.mjs");
    println!("cargo:rerun-if-changed=../../assets/desktop-bridge.mjs");
    println!("cargo:rerun-if-changed=../../assets/bloodstream-drop.svg");
    tauri_build::build();
}
