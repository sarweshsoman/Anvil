use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use tauri_plugin_dialog::DialogExt;

static BACKEND_PORT: Mutex<u16> = Mutex::new(8000);
static BACKEND_PROCESS: Mutex<Option<Child>> = Mutex::new(None);

fn project_root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

fn spawn_backend() -> Result<(), String> {
    let backend_dir = project_root().join("backend");
    let venv_python = backend_dir.join(".venv/bin/python");
    let python = if venv_python.exists() {
        venv_python
    } else {
        PathBuf::from("python3")
    };

    let port = {
        let mut guard = BACKEND_PORT.lock().map_err(|e| e.to_string())?;
        *guard = 8742;
        *guard
    };

    let child = Command::new(python)
        .args([
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            &port.to_string(),
        ])
        .current_dir(&backend_dir)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("Failed to start backend: {e}"))?;

  let mut proc = BACKEND_PROCESS.lock().map_err(|e| e.to_string())?;
    *proc = Some(child);
    Ok(())
}

#[tauri::command]
fn get_backend_url() -> String {
    let port = BACKEND_PORT.lock().map(|g| *g).unwrap_or(8742);
    format!("http://127.0.0.1:{port}")
}

#[tauri::command]
async fn open_project_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let folder = app
        .dialog()
        .file()
        .set_title("Open Django Project")
        .blocking_pick_folder();
    Ok(folder.map(|p| p.to_string()))
}

#[tauri::command]
async fn open_database_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let file = app
        .dialog()
        .file()
        .add_filter("SQLite Database", &["db", "sqlite", "sqlite3"])
        .set_title("Open SQLite Database")
        .blocking_pick_file();
    Ok(file.map(|p| p.to_string()))
}

#[tauri::command]
fn write_project_files(project_path: String, files: HashMap<String, String>) -> Result<(), String> {
    let root = PathBuf::from(&project_path);
    if !root.exists() {
        return Err(format!("Project path does not exist: {project_path}"));
    }

    let backup_dir = root.join(".apiviz_backup");
    fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;

    for (rel_path, content) in &files {
        let target = root.join(rel_path);
        if target.exists() {
            let backup_target = backup_dir.join(rel_path);
            if let Some(parent) = backup_target.parent() {
                fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            fs::copy(&target, &backup_target).map_err(|e| e.to_string())?;
        }
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        fs::write(&target, content).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = spawn_backend();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            get_backend_url,
            open_project_folder,
            open_database_file,
            write_project_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
