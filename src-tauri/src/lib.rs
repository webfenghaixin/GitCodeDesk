mod fs_service;
mod git_adv;
mod git_commands;
mod git_extra_parse;
mod git_parser;
mod git_runner;
mod git_types;
mod integration;
mod pty_manager;
mod watcher;

use git_runner::RepoGitQueue;
use pty_manager::PtyManager;
use tauri::{AppHandle, Manager, State};
use watcher::WatcherManager;

struct AppState {
    git_queue: RepoGitQueue,
    pty: PtyManager,
    watcher: WatcherManager,
}

#[tauri::command]
async fn fs_list_dir(root: String, rel_path: String, depth: u32) -> Result<Vec<fs_service::FileNode>, String> {
    tokio::task::spawn_blocking(move || fs_service::list_dir(&root, &rel_path, depth))
        .await
        .map_err(|e| format!("读取目录任务失败: {e}"))?
}
#[tauri::command]
async fn fs_read_file(root: String, rel_path: String) -> Result<fs_service::FileReadResult, String> {
    tokio::task::spawn_blocking(move || fs_service::read_file(&root, &rel_path))
        .await
        .map_err(|e| format!("读取文件任务失败: {e}"))?
}
#[tauri::command]
fn fs_write_file(root: String, rel_path: String, content: String) -> Result<(), String> {
    fs_service::write_file(&root, &rel_path, &content)
}
#[tauri::command]
async fn git_discover_repos(root: String, max_depth: u32) -> Result<Vec<fs_service::DiscoveredRepo>, String> {
    tokio::task::spawn_blocking(move || fs_service::discover_git_repos(&root, max_depth))
        .await
        .map_err(|e| format!("扫描仓库任务失败: {e}"))?
}
#[tauri::command]
fn fs_reveal_in_explorer(path: String) -> Result<(), String> {
    fs_service::reveal_in_explorer(&path)
}
#[tauri::command]
async fn watch_start(app: AppHandle, state: State<'_, AppState>, repo_id: String, root: String) -> Result<(), String> {
    let app_c = app.clone();
    let id_c = repo_id.clone();
    let root_c = root.clone();
    // Run recursive watcher registration off the main thread so startup never stalls.
    let _ = state.watcher.start_async(app_c, id_c, root_c);
    Ok(())
}
#[tauri::command]
fn watch_stop(state: State<'_, AppState>, repo_id: String) {
    state.watcher.stop(&repo_id);
}
#[tauri::command]
fn watch_set_active(state: State<'_, AppState>, repo_id: Option<String>) {
    state.watcher.set_active(repo_id);
}
#[tauri::command]
async fn git_status(state: State<'_, AppState>, root: String) -> Result<git_parser::GitStatus, String> {
    git_commands::get_status(&state.git_queue, &root).await
}
#[tauri::command]
async fn git_diff(state: State<'_, AppState>, root: String, path: String, staged: bool) -> Result<git_types::DiffContent, String> {
    git_commands::get_diff(&state.git_queue, &root, &path, staged).await
}
#[tauri::command]
async fn git_commit_diff(state: State<'_, AppState>, root: String, commit_hash: String, path: Option<String>) -> Result<git_types::DiffContent, String> {
    git_adv::commit_diff(&state.git_queue, &root, &commit_hash, path).await
}
#[tauri::command]
async fn git_stage(state: State<'_, AppState>, root: String, paths: Vec<String>) -> Result<(), String> {
    git_commands::stage(&state.git_queue, &root, paths).await
}
#[tauri::command]
async fn git_unstage(state: State<'_, AppState>, root: String, paths: Vec<String>) -> Result<(), String> {
    git_commands::unstage(&state.git_queue, &root, paths).await
}
#[tauri::command]
async fn git_discard(state: State<'_, AppState>, root: String, paths: Vec<String>, untracked: bool) -> Result<(), String> {
    git_commands::discard(&state.git_queue, &root, paths, untracked).await
}
#[tauri::command]
async fn git_commit(state: State<'_, AppState>, root: String, message: String) -> Result<String, String> {
    git_adv::commit(&state.git_queue, &root, &message).await
}
#[tauri::command]
async fn git_branches(state: State<'_, AppState>, root: String) -> Result<Vec<git_types::GitBranch>, String> {
    git_commands::branches(&state.git_queue, &root).await
}
#[tauri::command]
async fn git_checkout(state: State<'_, AppState>, root: String, name: String, create: bool) -> Result<(), String> {
    git_adv::checkout(&state.git_queue, &root, &name, create).await
}
#[tauri::command]
async fn git_log(state: State<'_, AppState>, root: String, limit: usize) -> Result<Vec<git_types::CommitNode>, String> {
    git_adv::log(&state.git_queue, &root, limit).await
}
#[tauri::command]
async fn git_fetch(state: State<'_, AppState>, root: String) -> Result<String, String> {
    git_adv::net_op(&state.git_queue, &root, "fetch").await
}
#[tauri::command]
async fn git_pull(state: State<'_, AppState>, root: String) -> Result<String, String> {
    git_adv::net_op(&state.git_queue, &root, "pull").await
}
#[tauri::command]
async fn git_push(state: State<'_, AppState>, root: String) -> Result<String, String> {
    git_adv::net_op(&state.git_queue, &root, "push").await
}
#[tauri::command]
async fn git_stash_list(state: State<'_, AppState>, root: String) -> Result<Vec<git_types::StashEntry>, String> {
    git_adv::stash_list(&state.git_queue, &root).await
}
#[tauri::command]
async fn git_stash_push(state: State<'_, AppState>, root: String, message: String, include_untracked: bool) -> Result<String, String> {
    git_adv::stash_push(&state.git_queue, &root, &message, include_untracked).await
}
#[tauri::command]
async fn git_stash_apply(state: State<'_, AppState>, root: String, ref_name: String, pop: bool) -> Result<String, String> {
    git_adv::stash_apply(&state.git_queue, &root, &ref_name, pop).await
}
#[tauri::command]
async fn git_stash_drop(state: State<'_, AppState>, root: String, ref_name: String) -> Result<(), String> {
    git_adv::stash_drop(&state.git_queue, &root, &ref_name).await
}
#[tauri::command]
async fn git_cherry_pick(state: State<'_, AppState>, root: String, commit_hash: String) -> Result<String, String> {
    git_adv::cherry_pick(&state.git_queue, &root, &commit_hash).await
}
#[tauri::command]
async fn git_abort_op(state: State<'_, AppState>, root: String, op: String) -> Result<(), String> {
    git_adv::abort_op(&state.git_queue, &root, &op).await
}
#[tauri::command]
async fn git_conflict_versions(state: State<'_, AppState>, root: String, path: String) -> Result<git_types::ConflictVersions, String> {
    git_adv::conflict_versions(&state.git_queue, &root, &path).await
}
#[tauri::command]
async fn git_resolve_side(state: State<'_, AppState>, root: String, path: String, side: String) -> Result<(), String> {
    git_adv::resolve_side(&state.git_queue, &root, &path, &side).await
}
#[tauri::command]
async fn git_blame_line(state: State<'_, AppState>, root: String, path: String, line: u32) -> Result<Option<git_types::GitBlameInfo>, String> {
    git_adv::blame_line(&state.git_queue, &root, &path, line).await
}
#[tauri::command]
fn pty_list_profiles() -> Vec<pty_manager::ShellProfile> { pty_manager::list_profiles() }
#[tauri::command]
fn pty_spawn(app: AppHandle, state: State<'_, AppState>, repo_id: String, cwd: String, profile_id: String, cols: u16, rows: u16) -> Result<String, String> {
    state.pty.spawn(app, repo_id, cwd, profile_id, cols, rows)
}
#[tauri::command]
fn pty_write(state: State<'_, AppState>, pty_id: String, data: String) -> Result<(), String> { state.pty.write(&pty_id, &data) }
#[tauri::command]
fn pty_resize(state: State<'_, AppState>, pty_id: String, cols: u16, rows: u16) -> Result<(), String> { state.pty.resize(&pty_id, cols, rows) }
#[tauri::command]
fn pty_kill(state: State<'_, AppState>, pty_id: String) { state.pty.kill(&pty_id); }
#[tauri::command]
fn pty_set_active_repo(state: State<'_, AppState>, repo_id: Option<String>) { state.pty.set_active_repo(repo_id); }
#[tauri::command]
fn pty_drain_buffer(state: State<'_, AppState>, pty_id: String) -> Result<String, String> { state.pty.drain_buffer(&pty_id) }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState { git_queue: RepoGitQueue::new(4), pty: PtyManager::new(), watcher: WatcherManager::new() })
        .setup(|app| {
            // Safety fallback: ensure main window always becomes visible even if JS errors.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                if let Some(win) = handle.get_webview_window("main") {
                    let _ = win.show();
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            fs_list_dir, fs_read_file, fs_write_file, fs_reveal_in_explorer, git_discover_repos,
            watch_start, watch_stop, watch_set_active,
            git_status, git_diff, git_commit_diff, git_stage, git_unstage, git_discard, git_commit,
            git_branches, git_checkout, git_log, git_fetch, git_pull, git_push,
            git_stash_list, git_stash_push, git_stash_apply, git_stash_drop,
            git_cherry_pick, git_abort_op, git_conflict_versions, git_resolve_side, git_blame_line,
            pty_list_profiles, pty_spawn, pty_write, pty_resize, pty_kill, pty_set_active_repo, pty_drain_buffer,
        ])
        .on_window_event(|win, ev| {
            if matches!(ev, tauri::WindowEvent::Destroyed) {
                if let Some(state) = win.try_state::<AppState>() {
                    state.pty.kill_all();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running GitCodeDesk");
}
