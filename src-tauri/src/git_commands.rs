use crate::git_extra_parse::parse_branches;
use crate::git_parser::parse_status_v2_z;
use crate::git_runner::{run_git, run_git_bytes, RepoGitQueue};
use crate::git_types::{DiffContent, GitBranch};
use std::path::Path;

pub async fn get_status(q: &RepoGitQueue, root: &str) -> Result<crate::git_parser::GitStatus, String> {
    let r = root.to_string();
    q.run_read(|| async move {
        let (code, stdout, _) = run_git_bytes(&r, &["status", "--porcelain=v2", "--branch", "-z", "-uall"]).await?;
        if code != 0 {
            return Ok(crate::git_parser::GitStatus::not_repo());
        }
        let git_dir = Path::new(&r).join(".git");
        let op = if git_dir.join("MERGE_HEAD").exists() { "merge" }
            else if git_dir.join("rebase-merge").exists() || git_dir.join("rebase-apply").exists() { "rebase" }
            else if git_dir.join("CHERRY_PICK_HEAD").exists() { "cherry-pick" }
            else { "none" };
        let mut st = parse_status_v2_z(&stdout);
        st.operation = op.to_string();
        Ok(st)
    }).await
}

pub async fn get_diff(q: &RepoGitQueue, root: &str, path: &str, staged: bool) -> Result<DiffContent, String> {
    let (r, p) = (root.to_string(), path.to_string());
    q.run_read(|| async move {
        let head_spec = format!("HEAD:{p}");
        let idx_spec = format!(":{p}");
        let (c1, o1, _) = run_git_bytes(&r, &["show", &head_spec]).await?;
        let (c2, o2, _) = run_git_bytes(&r, &["show", &idx_spec]).await?;
        let working = std::fs::read(Path::new(&r).join(&p)).unwrap_or_default();
        let (orig_b, mod_b) = if staged {
            (if c1 == 0 { o1 } else { Vec::new() }, if c2 == 0 { o2 } else { Vec::new() })
        } else {
            (if c2 == 0 { o2 } else if c1 == 0 { o1 } else { Vec::new() }, working)
        };
        let is_binary = orig_b.iter().take(4096).any(|&b| b == 0) || mod_b.iter().take(4096).any(|&b| b == 0);
        let patch_args = if staged { vec!["diff", "--cached", "--", &p] } else { vec!["diff", "--", &p] };
        let raw_patch = run_git(&r, &patch_args).await.unwrap_or_default();
        Ok(DiffContent {
            path: p,
            original: if is_binary { String::new() } else { String::from_utf8_lossy(&orig_b).into_owned() },
            modified: if is_binary { String::new() } else { String::from_utf8_lossy(&mod_b).into_owned() },
            raw_patch,
            is_binary,
            is_conflict: false,
        })
    }).await
}

pub async fn stage(q: &RepoGitQueue, root: &str, paths: Vec<String>) -> Result<(), String> {
    let r = root.to_string();
    q.run_write(root, || async move {
        let mut args = vec!["add", "--"];
        let refs: Vec<&str> = paths.iter().map(|s| s.as_str()).collect();
        args.extend(refs);
        run_git(&r, &args).await?;
        Ok(())
    }).await
}

pub async fn unstage(q: &RepoGitQueue, root: &str, paths: Vec<String>) -> Result<(), String> {
    let r = root.to_string();
    q.run_write(root, || async move {
        let mut args = vec!["restore", "--staged", "--"];
        let refs: Vec<&str> = paths.iter().map(|s| s.as_str()).collect();
        args.extend(refs);
        if run_git(&r, &args).await.is_err() {
            let mut fb = vec!["rm", "--cached", "--"];
            fb.extend(paths.iter().map(|s| s.as_str()));
            run_git(&r, &fb).await?;
        }
        Ok(())
    }).await
}

pub async fn discard(q: &RepoGitQueue, root: &str, paths: Vec<String>, untracked: bool) -> Result<(), String> {
    let r = root.to_string();
    q.run_write(root, || async move {
        if untracked {
            let mut args = vec!["clean", "-fd", "--"];
            args.extend(paths.iter().map(|s| s.as_str()));
            run_git(&r, &args).await?;
        } else {
            let mut args = vec!["restore", "--worktree", "--"];
            args.extend(paths.iter().map(|s| s.as_str()));
            run_git(&r, &args).await?;
        }
        Ok(())
    }).await
}

pub async fn branches(q: &RepoGitQueue, root: &str) -> Result<Vec<GitBranch>, String> {
    let r = root.to_string();
    q.run_read(|| async move {
        let fmt = "%(refname)\t%(refname:short)\t%(HEAD)\t%(upstream:short)\t%(upstream:track)";
        let raw = run_git(&r, &["for-each-ref", &format!("--format={fmt}"), "refs/heads", "refs/remotes"]).await?;
        Ok(parse_branches(&raw))
    }).await
}
