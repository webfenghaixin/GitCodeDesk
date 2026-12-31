use serde::Serialize;
use std::fs;
use std::path::{Component, Path, PathBuf};

const MAX_PREVIEW_BYTES: usize = 2 * 1024 * 1024;
const IGNORED_DIRS: &[&str] = &[".git", "node_modules", "target", ".next", "dist", "__pycache__"];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileNode {
    pub name: String,
    pub path: String,
    pub rel_path: String,
    pub is_dir: bool,
    pub size: u64,
    pub children: Option<Vec<FileNode>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReadResult {
    pub path: String,
    pub content: String,
    pub is_binary: bool,
    pub is_truncated: bool,
    pub size: u64,
}

pub fn resolve_safe_path(root: &str, rel_path: &str) -> Result<PathBuf, String> {
    let base = Path::new(root);
    let rel = Path::new(rel_path);
    if rel.is_absolute() {
        return Err("不允许绝对子路径".into());
    }
    for comp in rel.components() {
        if matches!(comp, Component::ParentDir | Component::Prefix(_)) {
            return Err("检测到非法路径穿越".into());
        }
    }
    Ok(if rel_path.is_empty() { base.to_path_buf() } else { base.join(rel) })
}

pub fn list_dir(root: &str, rel_path: &str, _depth: u32) -> Result<Vec<FileNode>, String> {
    let target = resolve_safe_path(root, rel_path)?;
    let entries = fs::read_dir(&target).map_err(|e| format!("读取目录失败: {e}"))?;
    let mut nodes = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let is_dir = meta.is_dir();
        if is_dir && IGNORED_DIRS.iter().any(|d| d.eq_ignore_ascii_case(&name)) {
            continue;
        }
        let child_rel = if rel_path.is_empty() { name.clone() } else { format!("{rel_path}/{name}") };
        nodes.push(FileNode {
            name,
            path: entry.path().to_string_lossy().into_owned(),
            rel_path: child_rel.replace('\\', "/"),
            is_dir,
            size: if is_dir { 0 } else { meta.len() },
            children: None,
        });
    }
    nodes.sort_by(|a, b| b.is_dir.cmp(&a.is_dir).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(nodes)
}

pub fn read_file(root: &str, rel_path: &str) -> Result<FileReadResult, String> {
    let full = resolve_safe_path(root, rel_path)?;
    let meta = fs::metadata(&full).map_err(|e| format!("读取文件信息失败: {e}"))?;
    let bytes = fs::read(&full).map_err(|e| format!("读取文件失败: {e}"))?;
    let sample = &bytes[..bytes.len().min(8192)];
    let is_binary = sample.contains(&0);
    if is_binary {
        return Ok(FileReadResult { path: rel_path.into(), content: String::new(), is_binary: true, is_truncated: false, size: meta.len() });
    }
    let is_truncated = bytes.len() > MAX_PREVIEW_BYTES;
    let slice = if is_truncated { &bytes[..MAX_PREVIEW_BYTES] } else { &bytes[..] };
    let content = String::from_utf8_lossy(slice).into_owned();
    Ok(FileReadResult { path: rel_path.into(), content, is_binary: false, is_truncated, size: meta.len() })
}

pub fn write_file(root: &str, rel_path: &str, content: &str) -> Result<(), String> {
    let full = resolve_safe_path(root, rel_path)?;
    fs::write(&full, content.as_bytes()).map_err(|e| format!("保存文件失败: {e}"))
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredRepo {
    pub name: String,
    pub path: String,
    pub rel_path: String,
}

fn is_valid_git_entry(dir: &Path) -> bool {
    let dot_git = dir.join(".git");
    if dot_git.is_dir() {
        return dot_git.join("HEAD").is_file();
    }
    if dot_git.is_file() {
        if let Ok(text) = fs::read_to_string(&dot_git) {
            return text.trim_start().starts_with("gitdir:");
        }
    }
    false
}

fn scan_repos_rec(
    root: &Path,
    dir: &Path,
    depth: u32,
    max_depth: u32,
    out: &mut Vec<DiscoveredRepo>,
) {
    if depth > max_depth || out.len() >= 200 {
        return;
    }
    let found_here = is_valid_git_entry(dir);
    if found_here {
        let rel = dir
            .strip_prefix(root)
            .unwrap_or(dir)
            .to_string_lossy()
            .replace('\\', "/");
        let name = dir
            .file_name()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_else(|| dir.to_string_lossy().into_owned());
        out.push(DiscoveredRepo {
            name,
            path: dir.to_string_lossy().into_owned(),
            rel_path: rel,
        });
        // Continue descending if scanning root itself (wrapper repo), otherwise stop to stay fast.
        if depth > 0 {
            return;
        }
    }
    if depth == max_depth {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if !meta.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') || IGNORED_DIRS.iter().any(|d| d.eq_ignore_ascii_case(&name)) {
            continue;
        }
        scan_repos_rec(root, &entry.path(), depth + 1, max_depth, out);
    }
}

pub fn discover_git_repos(root: &str, max_depth: u32) -> Result<Vec<DiscoveredRepo>, String> {
    let base = Path::new(root);
    if !base.is_dir() {
        return Err("目标路径不是有效目录".into());
    }
    let mut out = Vec::new();
    scan_repos_rec(base, base, 0, max_depth.clamp(1, 5), &mut out);
    out.sort_by(|a, b| a.rel_path.to_lowercase().cmp(&b.rel_path.to_lowercase()));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discovers_nested_git_repos_and_skips_ignored() {
        let tmp = std::env::temp_dir().join(format!("gcd-discover-{}", std::process::id()));
        let _ = fs::remove_dir_all(&tmp);
        // Empty root .git directory (like chanpin2qi) must NOT block scanning sub-repos.
        fs::create_dir_all(tmp.join(".git")).unwrap();
        fs::create_dir_all(tmp.join("repo-a/.git")).unwrap();
        fs::write(tmp.join("repo-a/.git/HEAD"), "ref: refs/heads/main\n").unwrap();
        fs::create_dir_all(tmp.join("group/repo-b")).unwrap();
        fs::write(tmp.join("group/repo-b/.git"), "gitdir: ../.git/modules/b").unwrap();
        fs::create_dir_all(tmp.join("node_modules/fake/.git")).unwrap();
        fs::write(tmp.join("node_modules/fake/.git/HEAD"), "ref: refs/heads/main\n").unwrap();
        fs::create_dir_all(tmp.join(".hidden/ignored/.git")).unwrap();
        fs::write(tmp.join(".hidden/ignored/.git/HEAD"), "ref: refs/heads/main\n").unwrap();

        let found = discover_git_repos(tmp.to_str().unwrap(), 3).unwrap();
        let rels: Vec<&str> = found.iter().map(|r| r.rel_path.as_str()).collect();
        assert_eq!(rels, vec!["group/repo-b", "repo-a"]);
        let _ = fs::remove_dir_all(&tmp);
    }
}

pub fn reveal_in_explorer(target_path: &str) -> Result<(), String> {
    let p = Path::new(target_path);
    if !p.exists() {
        return Err(format!("路径不存在: {target_path}"));
    }
    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("explorer.exe");
        if p.is_file() {
            // Note: raw_arg preserves spaces cleanly for Windows explorer /select,<path>.
            use std::os::windows::process::CommandExt;
            let win_path = target_path.replace('/', "\\");
            cmd.raw_arg(format!("/select,\"{win_path}\""));
        } else {
            cmd.arg(target_path.replace('/', "\\"));
        }
        cmd.spawn().map_err(|e| format!("打开资源管理器失败: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        let mut cmd = std::process::Command::new("open");
        if p.is_file() { cmd.arg("-R"); }
        cmd.arg(target_path);
        cmd.spawn().map_err(|e| format!("打开 Finder 失败: {e}"))?;
        return Ok(());
    }
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let dir = if p.is_dir() { p } else { p.parent().unwrap_or(p) };
        std::process::Command::new("xdg-open").arg(dir).spawn().map_err(|e| format!("打开文件管理器失败: {e}"))?;
        Ok(())
    }
}
