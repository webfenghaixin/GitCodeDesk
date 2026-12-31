use crate::git_extra_parse::{parse_log, parse_stashes};
use crate::git_runner::{run_git, run_git_bytes, RepoGitQueue};
use crate::git_types::{CommitNode, ConflictVersions, DiffContent, StashEntry};
use std::path::Path;

pub async fn commit(q: &RepoGitQueue, root: &str, message: &str) -> Result<String, String> {
    let (r, m) = (root.to_string(), message.to_string());
    q.run_write(root, || async move { run_git(&r, &["commit", "-m", &m]).await }).await
}

pub async fn checkout(q: &RepoGitQueue, root: &str, name: &str, create: bool) -> Result<(), String> {
    let (r, n) = (root.to_string(), name.to_string());
    q.run_write(root, || async move {
        let args = if create { vec!["switch", "-c", &n] } else { vec!["switch", &n] };
        run_git(&r, &args).await?;
        Ok(())
    }).await
}

pub async fn log(q: &RepoGitQueue, root: &str, limit: usize) -> Result<Vec<CommitNode>, String> {
    let r = root.to_string();
    let n = format!("-n{}", limit.clamp(1, 500));
    q.run_read(|| async move {
        let fmt = "--format=%x1e%H%x1f%h%x1f%P%x1f%an%x1f%ar%x1f%D%x1f%s";
        let (code, stdout, _) = run_git_bytes(&r, &["log", "--all", "--parents", &n, fmt]).await?;
        if code != 0 { return Ok(Vec::new()); }
        Ok(parse_log(&String::from_utf8_lossy(&stdout)))
    }).await
}

pub async fn commit_diff(q: &RepoGitQueue, root: &str, commit_hash: &str, path: Option<String>) -> Result<DiffContent, String> {
    let (r, h) = (root.to_string(), commit_hash.to_string());
    q.run_read(|| async move {
        let mut args = vec!["show", "--stat", "--patch", &h];
        if let Some(ref p) = path { args.push("--"); args.push(p); }
        let raw_patch = run_git(&r, &args).await?;
        Ok(DiffContent { path: path.unwrap_or_else(|| h.clone()), original: String::new(), modified: raw_patch.clone(), raw_patch, is_binary: false, is_conflict: false })
    }).await
}

pub async fn net_op(q: &RepoGitQueue, root: &str, op: &str) -> Result<String, String> {
    let (r, o) = (root.to_string(), op.to_string());
    q.run_write(root, || async move { run_git(&r, &[&o]).await }).await
}

pub async fn stash_list(q: &RepoGitQueue, root: &str) -> Result<Vec<StashEntry>, String> {
    let r = root.to_string();
    q.run_read(|| async move {
        let raw = run_git(&r, &["stash", "list", "--format=%gd%x1f%gs%x1f%ar"]).await.unwrap_or_default();
        Ok(parse_stashes(&raw))
    }).await
}

pub async fn stash_push(q: &RepoGitQueue, root: &str, msg: &str, include_untracked: bool) -> Result<String, String> {
    let (r, m) = (root.to_string(), msg.to_string());
    q.run_write(root, || async move {
        let mut args = vec!["stash", "push"];
        if include_untracked { args.push("-u"); }
        if !m.is_empty() { args.push("-m"); args.push(&m); }
        run_git(&r, &args).await
    }).await
}

pub async fn stash_apply(q: &RepoGitQueue, root: &str, ref_name: &str, pop: bool) -> Result<String, String> {
    let (r, rf) = (root.to_string(), ref_name.to_string());
    let sub = if pop { "pop" } else { "apply" };
    q.run_write(root, || async move { run_git(&r, &["stash", sub, &rf]).await }).await
}

pub async fn stash_drop(q: &RepoGitQueue, root: &str, ref_name: &str) -> Result<(), String> {
    let (r, rf) = (root.to_string(), ref_name.to_string());
    q.run_write(root, || async move { run_git(&r, &["stash", "drop", &rf]).await?; Ok(()) }).await
}

pub async fn cherry_pick(q: &RepoGitQueue, root: &str, commit_hash: &str) -> Result<String, String> {
    let (r, h) = (root.to_string(), commit_hash.to_string());
    q.run_write(root, || async move { run_git(&r, &["cherry-pick", &h]).await }).await
}

pub async fn abort_op(q: &RepoGitQueue, root: &str, op: &str) -> Result<(), String> {
    let (r, o) = (root.to_string(), op.to_string());
    q.run_write(root, || async move { run_git(&r, &[&o, "--abort"]).await?; Ok(()) }).await
}

pub async fn conflict_versions(q: &RepoGitQueue, root: &str, path: &str) -> Result<ConflictVersions, String> {
    let (r, p) = (root.to_string(), path.to_string());
    q.run_read(|| async move {
        let (_, b1, _) = run_git_bytes(&r, &["show", &format!(":1:{p}")]).await?;
        let (_, b2, _) = run_git_bytes(&r, &["show", &format!(":2:{p}")]).await?;
        let (_, b3, _) = run_git_bytes(&r, &["show", &format!(":3:{p}")]).await?;
        let working = std::fs::read(Path::new(&r).join(&p)).unwrap_or_default();
        let is_binary = b1.iter().chain(b2.iter()).chain(b3.iter()).take(4096).any(|&b| b == 0);
        Ok(ConflictVersions {
            path: p,
            base: if is_binary { String::new() } else { String::from_utf8_lossy(&b1).into_owned() },
            ours: if is_binary { String::new() } else { String::from_utf8_lossy(&b2).into_owned() },
            theirs: if is_binary { String::new() } else { String::from_utf8_lossy(&b3).into_owned() },
            working: if is_binary { String::new() } else { String::from_utf8_lossy(&working).into_owned() },
            is_binary,
        })
    }).await
}

pub async fn resolve_side(q: &RepoGitQueue, root: &str, path: &str, side: &str) -> Result<(), String> {
    let (r, p) = (root.to_string(), path.to_string());
    let flag = if side == "theirs" { "--theirs" } else { "--ours" };
    q.run_write(root, || async move {
        run_git(&r, &["checkout", flag, "--", &p]).await?;
        run_git(&r, &["add", "--", &p]).await?;
        Ok(())
    }).await
}

pub async fn blame_line(q: &RepoGitQueue, root: &str, path: &str, line: u32) -> Result<Option<crate::git_types::GitBlameInfo>, String> {
    if line == 0 {
        return Ok(None);
    }
    let (r, p) = (root.to_string(), path.to_string());
    let range = format!("{line},{line}");
    q.run_read(|| async move {
        let (code, stdout, _) = run_git_bytes(&r, &["blame", "-L", &range, "--porcelain", "--", &p]).await?;
        if code != 0 {
            return Ok(None);
        }
        Ok(crate::git_extra_parse::parse_blame_porcelain(&String::from_utf8_lossy(&stdout)))
    })
    .await
}
