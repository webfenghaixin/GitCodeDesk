use crate::git_types::{CommitNode, GitBranch, StashEntry};

pub fn parse_branches(raw: &str) -> Vec<GitBranch> {
    let mut out = Vec::new();
    for line in raw.lines() {
        let parts: Vec<&str> = line.split('\t').collect();
        if parts.len() < 4 {
            continue;
        }
        let ref_full = parts[0];
        let name = parts[1].to_string();
        let current = parts[2] == "*";
        let upstream = if parts[3].is_empty() { None } else { Some(parts[3].to_string()) };
        let track = parts.get(4).copied().unwrap_or("");
        let (mut ahead, mut behind) = (0u32, 0u32);
        for seg in track.trim_matches(|c| c == '[' || c == ']').split(',') {
            let s = seg.trim();
            if let Some(v) = s.strip_prefix("ahead ") {
                ahead = v.parse().unwrap_or(0);
            } else if let Some(v) = s.strip_prefix("behind ") {
                behind = v.parse().unwrap_or(0);
            }
        }
        out.push(GitBranch {
            name,
            current,
            is_remote: ref_full.starts_with("refs/remotes/"),
            upstream,
            ahead,
            behind,
        });
    }
    out
}

pub fn parse_log(raw: &str) -> Vec<CommitNode> {
    let mut out = Vec::new();
    for rec in raw.split('\x1e') {
        let trimmed = rec.trim_matches(|c| c == '\n' || c == '\r');
        if trimmed.is_empty() {
            continue;
        }
        let f: Vec<&str> = trimmed.split('\x1f').collect();
        if f.len() < 6 {
            continue;
        }
        let parents = f[2].split_whitespace().map(|s| s.to_string()).collect();
        let refs = f[5]
            .split(',')
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .collect();
        out.push(CommitNode {
            hash: f[0].to_string(),
            short_hash: f[1].to_string(),
            parents,
            author: f[3].to_string(),
            date: f[4].to_string(),
            subject: f.get(6).copied().unwrap_or("").to_string(),
            refs,
        });
    }
    out
}

pub fn parse_stashes(raw: &str) -> Vec<StashEntry> {
    let mut out = Vec::new();
    for (idx, line) in raw.lines().enumerate() {
        let f: Vec<&str> = line.split('\x1f').collect();
        if f.len() < 3 {
            continue;
        }
        let msg = f[1].to_string();
        let branch = msg.split(':').next().unwrap_or("").trim().to_string();
        out.push(StashEntry {
            index: idx,
            ref_name: f[0].to_string(),
            branch,
            message: msg,
            date: f[2].to_string(),
        });
    }
    out
}

pub fn parse_blame_porcelain(raw: &str) -> Option<crate::git_types::GitBlameInfo> {
    let mut lines = raw.lines();
    let header = lines.next()?;
    let oid = header.split_whitespace().next()?;
    if oid.len() < 7 {
        return None;
    }
    let uncommitted = oid.chars().all(|c| c == '0');
    let mut author = String::new();
    let mut timestamp: i64 = 0;
    let mut summary = String::new();
    for line in lines {
        if let Some(v) = line.strip_prefix("author ") {
            author = v.to_string();
        } else if let Some(v) = line.strip_prefix("author-time ") {
            timestamp = v.trim().parse().unwrap_or(0);
        } else if let Some(v) = line.strip_prefix("summary ") {
            summary = v.to_string();
        }
    }
    Some(crate::git_types::GitBlameInfo {
        author: if uncommitted { "未提交".into() } else { author },
        timestamp,
        short_hash: if uncommitted { String::new() } else { oid[..7].to_string() },
        summary: if uncommitted { "当前工作区尚未提交的改动".into() } else { summary },
        uncommitted,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_committed_and_uncommitted_blame() {
        let committed = "c5d58d4bcdef1234567890abcdef1234567890ab 1 1 1\nauthor 张三\nauthor-time 1767168000\nsummary fix: handle edge case\n";
        let b = parse_blame_porcelain(committed).unwrap();
        assert!(!b.uncommitted);
        assert_eq!(b.author, "张三");
        assert_eq!(b.short_hash, "c5d58d4");
        assert_eq!(b.timestamp, 1767168000);
        assert_eq!(b.summary, "fix: handle edge case");

        let dirty = "0000000000000000000000000000000000000000 5 5 1\nauthor Not Committed Yet\nauthor-time 1767168100\n";
        let b2 = parse_blame_porcelain(dirty).unwrap();
        assert!(b2.uncommitted);
        assert_eq!(b2.author, "未提交");
    }
}
