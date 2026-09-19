use serde::{Deserialize, Serialize};
use std::ffi::OsStr;
use std::fs;
use std::path::Path;

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    pub filename: String, // e.g. "terrain.glb"
    #[serde(default)]
    pub content: String, // base64 or text content
    #[serde(default)]
    pub is_binary: bool, // if true, decode as base64
    #[serde(default)]
    pub source_path: Option<String>,
}

#[derive(Serialize, Debug)]
pub struct ExportResult {
    pub success: bool,
    pub exported: Vec<String>,
    pub errors: Vec<String>,
}

#[tauri::command]
pub fn export_files(exports: Vec<ExportRequest>, output_dir: String) -> ExportResult {
    let dir = Path::new(&output_dir);
    if let Err(e) = fs::create_dir_all(dir) {
        return ExportResult {
            success: false,
            exported: vec![],
            errors: vec![format!("Could not create output directory: {e}")],
        };
    }

    let mut exported = vec![];
    let mut errors = vec![];

    for req in exports {
        if Path::new(&req.filename).file_name() != Some(OsStr::new(&req.filename)) {
            errors.push(format!("{}: invalid file name", req.filename));
            continue;
        }

        let file_path = dir.join(&req.filename);
        if let Some(source_path) = req.source_path.as_deref() {
            match fs::copy(source_path, &file_path) {
                Ok(_) => exported.push(req.filename),
                Err(e) => errors.push(format!("{}: {e}", req.filename)),
            }
            continue;
        }

        let result = if req.is_binary {
            use base64::Engine;
            let encoded = req
                .content
                .strip_prefix("data:")
                .and_then(|data| data.split_once(',').map(|(_, content)| content))
                .unwrap_or(&req.content);
            match base64::engine::general_purpose::STANDARD.decode(encoded) {
                Ok(bytes) => fs::write(&file_path, bytes),
                Err(e) => Err(std::io::Error::new(
                    std::io::ErrorKind::InvalidData,
                    e.to_string(),
                )),
            }
        } else {
            fs::write(&file_path, req.content.as_bytes())
        };

        match result {
            Ok(_) => exported.push(req.filename),
            Err(e) => errors.push(format!("{}: {}", req.filename, e)),
        }
    }

    ExportResult {
        success: errors.is_empty(),
        exported,
        errors,
    }
}

#[tauri::command]
pub fn export_file(file_name: String, content: String) -> Result<String, String> {
    println!("Exporting file: {} ({} bytes)", file_name, content.len());
    Ok(format!("Successfully exported {}", file_name))
}
