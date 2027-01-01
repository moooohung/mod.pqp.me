use std::{env, fs, path::Path};

/// Lists the clips of the built-in voice with their lengths, which the guide paces its cues by.
fn main() {
    let dir = Path::new("../../public/voices/pqpnavi-ko");
    println!("cargo::rerun-if-changed={}", dir.display());
    let mut clips: Vec<(u16, u32)> = fs::read_dir(dir)
        .expect("voice folder")
        .map(|entry| entry.expect("voice file").path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "mp3"))
        .map(|path| {
            let id = path.file_stem().and_then(|s| s.to_str()).and_then(|s| s.parse().ok()).expect("<phrase id>.mp3");
            (id, navpack::mp3_duration_ms(&fs::read(&path).expect("voice clip")).expect("MP3 frames"))
        })
        .collect();
    clips.sort_unstable();
    fs::write(Path::new(&env::var("OUT_DIR").unwrap()).join("clips.rs"), format!("&{clips:?}")).unwrap();
}
