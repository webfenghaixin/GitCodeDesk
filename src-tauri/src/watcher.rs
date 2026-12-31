use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FsChangedPayload {
    repo_id: String,
    paths: Vec<String>,
}

const SKIP_SEGMENTS: &[&str] = &[".git", "node_modules", "target", "dist", "__pycache__"];

fn should_skip(path: &Path) -> bool {
    for c in path.components() {
        let s = c.as_os_str().to_string_lossy();
        if SKIP_SEGMENTS.iter().any(|k| k.eq_ignore_ascii_case(&s)) {
            return true;
        }
    }
    false
}

pub struct WatcherManager {
    watchers: Arc<Mutex<HashMap<String, RecommendedWatcher>>>,
    active_repo: Arc<Mutex<Option<String>>>,
}

impl WatcherManager {
    pub fn new() -> Self {
        Self {
            watchers: Arc::new(Mutex::new(HashMap::new())),
            active_repo: Arc::new(Mutex::new(None)),
        }
    }

    pub fn set_active(&self, repo_id: Option<String>) {
        if let Ok(mut g) = self.active_repo.lock() {
            *g = repo_id;
        }
    }

    pub fn start_async(&self, app: AppHandle, repo_id: String, root: String) -> Result<(), String> {
        let watchers_ref = self.watchers.clone();
        let active_ref = self.active_repo.clone();
        std::thread::spawn(move || {
            let _ = Self::start_inner(watchers_ref, active_ref, app, repo_id, root);
        });
        Ok(())
    }

    fn start_inner(
        watchers: Arc<Mutex<HashMap<String, RecommendedWatcher>>>,
        active_ref: Arc<Mutex<Option<String>>>,
        app: AppHandle,
        repo_id: String,
        root: String,
    ) -> Result<(), String> {
        {
            let map = watchers.lock().map_err(|_| "watcher lock failed")?;
            if map.contains_key(&repo_id) {
                return Ok(());
            }
        }
        let rid = repo_id.clone();
        let mut watcher = RecommendedWatcher::new(
            move |res: notify::Result<Event>| {
                if let Ok(ev) = res {
                    let is_active = active_ref.lock().ok().and_then(|g| g.clone()).as_deref() == Some(rid.as_str());
                    if !is_active {
                        return;
                    }
                    let paths: Vec<String> = ev
                        .paths
                        .into_iter()
                        .filter(|p| !should_skip(p))
                        .map(|p| p.to_string_lossy().into_owned())
                        .collect();
                    if !paths.is_empty() {
                        let _ = app.emit("fs://changed", FsChangedPayload { repo_id: rid.clone(), paths });
                    }
                }
            },
            Config::default(),
        )
        .map_err(|e| format!("初始化文件监听失败: {e}"))?;
        watcher
            .watch(Path::new(&root), RecursiveMode::Recursive)
            .map_err(|e| format!("监听目录失败: {e}"))?;
        let mut map = watchers.lock().map_err(|_| "watcher lock failed")?;
        map.insert(repo_id, watcher);
        Ok(())
    }

    pub fn stop(&self, repo_id: &str) {
        if let Ok(mut map) = self.watchers.lock() {
            map.remove(repo_id);
        }
    }
}
