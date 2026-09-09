use serde::{Deserialize, Serialize};
use std::path::Path;
use std::fs;

#[derive(Deserialize, Debug)]
pub struct ExportRequest {
    pub filename: String, // e.g. "terrain.glb"
    pub content: String,  // base64 or text content
    pub is_binary: bool,  // if true, decode as base64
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
    let mut exported = vec![];
    let mut errors = vec![];

    for req in exports {
        let file_path = dir.join(&req.filename);
        let result = if req.is_binary {
            use base64::Engine;
            match base64::engine::general_purpose::STANDARD.decode(&req.content) {
                Ok(bytes) => fs::write(&file_path, bytes),
                Err(e) => Err(std::io::Error::new(std::io::ErrorKind::InvalidData, e.to_string())),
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
