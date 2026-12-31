use base64::{engine::general_purpose::STANDARD as B64, Engine};
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

const MAX_INACTIVE_BUFFER: usize = 1024 * 1024; // 1 MB hard cap per inactive PTY

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellProfile {
    pub id: String,
    pub label: String,
    pub command: String,
    pub args: Vec<String>,
    pub available: bool,
    pub path_style: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PtyDataPayload { pty_id: String, data: String }

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PtyExitPayload { pty_id: String, exit_code: Option<u32> }

struct Session {
    #[allow(dead_code)]
    repo_id: String,
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    buffered: Arc<Mutex<Vec<u8>>>,
}

pub fn list_profiles() -> Vec<ShellProfile> {
    let git_bash_path = [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ]
    .into_iter()
    .find(|p| Path::new(p).exists())
    .unwrap_or("bash.exe");
    let has_git_bash = Path::new(git_bash_path).exists();
    let has_wsl = Path::new(r"C:\Windows\System32\wsl.exe").exists();
    let has_pwsh = which_exists("pwsh.exe");
    vec![
        ShellProfile {
            id: "powershell".into(),
            label: if has_pwsh { "PowerShell 7".into() } else { "PowerShell".into() },
            command: if has_pwsh { "pwsh.exe".into() } else { "powershell.exe".into() },
            args: vec!["-NoLogo".into()],
            available: true,
            path_style: "windows".into(),
        },
        ShellProfile { id: "cmd".into(), label: "CMD".into(), command: "cmd.exe".into(), args: vec![], available: true, path_style: "windows".into() },
        ShellProfile { id: "git-bash".into(), label: "Git Bash".into(), command: git_bash_path.into(), args: vec!["--login".into(), "-i".into()], available: has_git_bash, path_style: "posix-git".into() },
        ShellProfile { id: "wsl".into(), label: "WSL".into(), command: "wsl.exe".into(), args: vec![], available: has_wsl, path_style: "wsl".into() },
    ]
}

fn which_exists(exe: &str) -> bool {
    std::env::var_os("PATH").map(|paths| {
        std::env::split_paths(&paths).any(|dir| dir.join(exe).exists())
    }).unwrap_or(false)
}

pub struct PtyManager {
    sessions: Mutex<HashMap<String, Session>>,
    active_repo: Arc<Mutex<Option<String>>>,
}

impl PtyManager {
    pub fn new() -> Self {
        Self { sessions: Mutex::new(HashMap::new()), active_repo: Arc::new(Mutex::new(None)) }
    }

    pub fn set_active_repo(&self, repo_id: Option<String>) {
        if let Ok(mut g) = self.active_repo.lock() { *g = repo_id; }
    }

    pub fn spawn(&self, app: AppHandle, repo_id: String, cwd: String, profile_id: String, cols: u16, rows: u16) -> Result<String, String> {
        let profile = list_profiles().into_iter().find(|p| p.id == profile_id && p.available)
            .ok_or_else(|| format!("Shell profile 不可用: {profile_id}"))?;
        let pty_system = native_pty_system();
        let pair = pty_system.openpty(PtySize { rows: rows.max(4), cols: cols.max(20), pixel_width: 0, pixel_height: 0 })
            .map_err(|e| format!("创建 PTY 失败: {e}"))?;
        let mut cmd = CommandBuilder::new(&profile.command);
        for a in &profile.args { cmd.arg(a); }
        cmd.cwd(&cwd);
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        let child = pair.slave.spawn_command(cmd).map_err(|e| format!("启动 Shell 失败: {e}"))?;
        let mut reader = pair.master.try_clone_reader().map_err(|e| format!("克隆 PTY reader 失败: {e}"))?;
        let writer = pair.master.take_writer().map_err(|e| format!("获取 PTY writer 失败: {e}"))?;
        let pty_id = Uuid::new_v4().to_string();
        let buffered = Arc::new(Mutex::new(Vec::<u8>::new()));
        let active_ref = self.active_repo.clone();
        let (buf_ref, rid, pid_for_thread, app_ref) = (buffered.clone(), repo_id.clone(), pty_id.clone(), app.clone());
        std::thread::spawn(move || {
            let mut tmp = [0u8; 8192];
            loop {
                match reader.read(&mut tmp) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let is_active = active_ref.lock().ok().and_then(|g| g.clone()).as_deref() == Some(rid.as_str());
                        if !is_active {
                            if let Ok(mut b) = buf_ref.lock() {
                                b.extend_from_slice(&tmp[..n]);
                                if b.len() > MAX_INACTIVE_BUFFER {
                                    let drop_n = b.len() - MAX_INACTIVE_BUFFER;
                                    b.drain(..drop_n);
                                }
                            }
                            continue;
                        }
                        let _ = app_ref.emit("pty://data", PtyDataPayload { pty_id: pid_for_thread.clone(), data: B64.encode(&tmp[..n]) });
                    }
                }
            }
            let _ = app_ref.emit("pty://exit", PtyExitPayload { pty_id: pid_for_thread, exit_code: None });
        });
        let mut map = self.sessions.lock().map_err(|_| "pty lock poisoned")?;
        map.insert(pty_id.clone(), Session { repo_id, master: pair.master, writer, child, buffered });
        Ok(pty_id)
    }

    pub fn write(&self, pty_id: &str, data: &str) -> Result<(), String> {
        let mut map = self.sessions.lock().map_err(|_| "pty lock poisoned")?;
        let s = map.get_mut(pty_id).ok_or("PTY 会话不存在")?;
        s.writer.write_all(data.as_bytes()).map_err(|e| format!("写入 PTY 失败: {e}"))?;
        s.writer.flush().ok();
        Ok(())
    }

    pub fn resize(&self, pty_id: &str, cols: u16, rows: u16) -> Result<(), String> {
        let map = self.sessions.lock().map_err(|_| "pty lock poisoned")?;
        if let Some(s) = map.get(pty_id) {
            s.master.resize(PtySize { rows: rows.max(4), cols: cols.max(20), pixel_width: 0, pixel_height: 0 })
                .map_err(|e| format!("调整 PTY 尺寸失败: {e}"))?;
        }
        Ok(())
    }

    pub fn drain_buffer(&self, pty_id: &str) -> Result<String, String> {
        let map = self.sessions.lock().map_err(|_| "pty lock poisoned")?;
        if let Some(s) = map.get(pty_id) {
            let mut b = s.buffered.lock().map_err(|_| "buffer lock poisoned")?;
            if b.is_empty() { return Ok(String::new()); }
            let out = B64.encode(&*b);
            b.clear();
            return Ok(out);
        }
        Ok(String::new())
    }

    pub fn kill(&self, pty_id: &str) {
        if let Ok(mut map) = self.sessions.lock() {
            if let Some(mut s) = map.remove(pty_id) {
                let _ = s.child.kill();
                let _ = s.child.wait();
            }
        }
    }

    pub fn kill_all(&self) {
        if let Ok(mut map) = self.sessions.lock() {
            for (_, mut s) in map.drain() {
                let _ = s.child.kill();
            }
        }
    }
}
