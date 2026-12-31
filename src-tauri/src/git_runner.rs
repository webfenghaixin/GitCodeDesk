use std::collections::HashMap;
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use tokio::process::Command;
use tokio::sync::{Mutex as AsyncMutex, Semaphore};

#[derive(Clone)]
pub struct RepoGitQueue {
    write_locks: Arc<Mutex<HashMap<String, Arc<AsyncMutex<()>>>>>,
    read_sem: Arc<Semaphore>,
}

impl RepoGitQueue {
    pub fn new(max_concurrent_reads: usize) -> Self {
        Self {
            write_locks: Arc::new(Mutex::new(HashMap::new())),
            read_sem: Arc::new(Semaphore::new(max_concurrent_reads.max(1))),
        }
    }

    pub async fn run_read<F, Fut, T>(&self, f: F) -> Result<T, String>
    where
        F: FnOnce() -> Fut,
        Fut: std::future::Future<Output = Result<T, String>>,
    {
        let _permit = self.read_sem.acquire().await.map_err(|_| "git read queue closed")?;
        f().await
    }

    pub async fn run_write<F, Fut, T>(&self, repo: &str, f: F) -> Result<T, String>
    where
        F: FnOnce() -> Fut,
        Fut: std::future::Future<Output = Result<T, String>>,
    {
        let key = repo.to_lowercase();
        let lock = {
            let mut map = self.write_locks.lock().map_err(|_| "write lock map poisoned")?;
            map.entry(key).or_insert_with(|| Arc::new(AsyncMutex::new(()))).clone()
        };
        let _guard = lock.lock().await;
        f().await
    }
}

pub async fn run_git_bytes(root: &str, args: &[&str]) -> Result<(i32, Vec<u8>, Vec<u8>), String> {
    let mut cmd = Command::new("git");
    cmd.current_dir(root)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_PAGER", "cat")
        .env("LC_ALL", "C.UTF-8")
        .args(["-c", "core.quotepath=false", "-c", "color.ui=false"])
        .args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    let out = cmd.output().await.map_err(|e| format!("无法执行 git: {e}"))?;
    Ok((out.status.code().unwrap_or(-1), out.stdout, out.stderr))
}

pub async fn run_git(root: &str, args: &[&str]) -> Result<String, String> {
    let (code, stdout, stderr) = run_git_bytes(root, args).await?;
    if code != 0 {
        let err = String::from_utf8_lossy(&stderr).trim().to_string();
        let out = String::from_utf8_lossy(&stdout).trim().to_string();
        return Err(if !err.is_empty() { err } else { out });
    }
    Ok(String::from_utf8_lossy(&stdout).into_owned())
}
