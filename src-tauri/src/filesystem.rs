use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::mpsc;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileEntry>>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FolderDialogResult {
    pub path: String,
    pub tree: FileEntry,
}

#[tauri::command]
pub fn read_directory_tree(path: String, max_depth: Option<u32>) -> Result<FileEntry, String> {
    let depth = max_depth.unwrap_or(5);
    read_entry(Path::new(&path), depth).map_err(|e| e.to_string())
}

fn read_entry(path: &Path, depth: u32) -> std::io::Result<FileEntry> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let path_str = path.to_string_lossy().to_string();
    let is_dir = path.is_dir();

    if is_dir && depth > 0 {
        let mut children: Vec<FileEntry> = path
            .read_dir()?
            .filter_map(|e| e.ok())
            .filter_map(|e| read_entry(&e.path(), depth - 1).ok())
            .collect();
        // Dirs first, then files, both sorted alphabetically
        children.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
        });
        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: true,
            children: Some(children),
        })
    } else if is_dir {
        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: true,
            children: Some(vec![]),
        })
    } else {
        Ok(FileEntry {
            name,
            path: path_str,
            is_dir: false,
            children: None,
        })
    }
}

#[tauri::command]
pub async fn open_folder_dialog(app: tauri::AppHandle) -> Result<Option<FolderDialogResult>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    app.dialog().file().pick_folder(move |folder_path| {
        let _ = tx.send(folder_path);
    });

    let folder_path = rx.recv().map_err(|e| e.to_string())?;
    match folder_path {
        Some(path) => {
            let path_str = path.to_string();
            let tree = read_entry(Path::new(&path_str), 5).map_err(|e| e.to_string())?;
            Ok(Some(FolderDialogResult { path: path_str, tree }))
        }
        None => Ok(None),
    }
}

#[derive(Deserialize)]
pub struct FileFilter {
    pub name: String,
    pub extensions: Vec<String>,
}

#[tauri::command]
pub async fn open_file_dialog(
    app: tauri::AppHandle,
    filters: Option<Vec<FileFilter>>,
) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    let mut dialog = app.dialog().file();
    if let Some(fs) = filters {
        for f in fs {
            let exts: Vec<&str> = f.extensions.iter().map(|s| s.as_str()).collect();
            dialog = dialog.add_filter(&f.name, &exts);
        }
    }
    dialog.pick_file(move |file_path| {
        let _ = tx.send(file_path);
    });

    let file_path = rx.recv().map_err(|e| e.to_string())?;
    match file_path {
        Some(path) => Ok(Some(path.to_string())),
        None => Ok(None),
    }
}

#[tauri::command]
pub async fn open_save_folder_dialog(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;

    let (tx, rx) = mpsc::channel();
    app.dialog().file().pick_folder(move |folder_path| {
        let _ = tx.send(folder_path);
    });

    let folder_path = rx.recv().map_err(|e| e.to_string())?;
    match folder_path {
        Some(path) => Ok(Some(path.to_string())),
        None => Ok(None),
    }
}
