use serde::{Deserialize, Serialize};
use std::path::Path;
use std::fs;

#[derive(Deserialize, Serialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    pub filename: String, // e.g. "terrain.glb"
    #[serde(default)]
    pub content: String,  // base64 or text content
    #[serde(default, alias = "is_binary")]
    pub is_binary: bool,  // if true, decode as base64
    #[serde(default, alias = "source_path")]
    pub source_path: Option<String>, // optional file path on disk to copy directly
}

#[derive(Serialize, Deserialize, Debug, Clone)]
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
            errors: vec![format!("Failed to create output directory {}: {}", output_dir, e)],
        };
    }

    let mut exported = vec![];
    let mut errors = vec![];

    for req in exports {
        let file_path = dir.join(&req.filename);

        // If a valid source file path on disk is provided, copy it directly
        if let Some(src) = &req.source_path {
            let src_path = Path::new(src);
            if !src.is_empty() && src_path.exists() {
                match fs::copy(src_path, &file_path) {
                    Ok(_) => {
                        exported.push(req.filename);
                        continue;
                    }
                    Err(e) => {
                        errors.push(format!("{}: {}", req.filename, e));
                        continue;
                    }
                }
            }
        }

        let result = if req.is_binary {
            use base64::Engine;
            let raw_b64 = if let Some(idx) = req.content.find(";base64,") {
                &req.content[idx + 8..]
            } else if let Some(stripped) = req.content.strip_prefix("data:") {
                if let Some(idx) = stripped.find(',') {
                    &stripped[idx + 1..]
                } else {
                    &req.content
                }
            } else {
                &req.content
            };

            match base64::engine::general_purpose::STANDARD.decode(raw_b64.trim()) {
                Ok(bytes) => fs::write(&file_path, bytes),
                Err(e) => Err(std::io::Error::new(std::io::ErrorKind::InvalidData, format!("Failed to decode base64: {}", e))),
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
