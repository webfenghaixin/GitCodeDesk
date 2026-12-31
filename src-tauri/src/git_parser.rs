use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GitFileStatus {
    pub path: String,
    pub orig_path: Option<String>,
    pub xy: String,
    pub staged: bool,
    pub unstaged: bool,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub is_repo: bool,
    pub branch: String,
    pub head_oid: String,
    pub upstream: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub files: Vec<GitFileStatus>,
    pub conflicts: Vec<String>,
    pub operation: String,
}

impl GitStatus {
    pub fn not_repo() -> Self {
        Self {
            is_repo: false,
            branch: String::new(),
            head_oid: String::new(),
            upstream: None,
            ahead: 0,
            behind: 0,
            files: Vec::new(),
            conflicts: Vec::new(),
            operation: "none".into(),
        }
    }
}

fn kind_from_xy(x: char, y: char) -> &'static str {
    if x == 'R' || y == 'R' { "renamed" }
    else if x == 'C' || y == 'C' { "copied" }
    else if x == 'A' { "added" }
    else if x == 'D' || y == 'D' { "deleted" }
    else { "modified" }
}

pub fn parse_status_v2_z(bytes: &[u8]) -> GitStatus {
    let mut st = GitStatus { is_repo: true, branch: "(detached)".into(), head_oid: String::new(), upstream: None, ahead: 0, behind: 0, files: Vec::new(), conflicts: Vec::new(), operation: "none".into() };
    let parts: Vec<&[u8]> = bytes.split(|&b| b == 0).filter(|s| !s.is_empty()).collect();
    let mut i = 0;
    while i < parts.len() {
        let rec = String::from_utf8_lossy(parts[i]);
        if let Some(val) = rec.strip_prefix("# branch.oid ") {
            st.head_oid = val.to_string();
        } else if let Some(val) = rec.strip_prefix("# branch.head ") {
            st.branch = if val == "(detached)" { "(HEAD detached)".into() } else { val.to_string() };
        } else if let Some(val) = rec.strip_prefix("# branch.upstream ") {
            st.upstream = Some(val.to_string());
        } else if let Some(val) = rec.strip_prefix("# branch.ab ") {
            for tok in val.split_whitespace() {
                if let Some(a) = tok.strip_prefix('+') { st.ahead = a.parse().unwrap_or(0); }
                else if let Some(b) = tok.strip_prefix('-') { st.behind = b.parse().unwrap_or(0); }
            }
        } else if rec.starts_with("1 ") {
            let mut it = rec.splitn(9, ' ');
            let _ = it.next();
            let xy = it.next().unwrap_or("..");
            let path = it.nth(6).unwrap_or("").to_string();
            let mut ch = xy.chars();
            let (x, y) = (ch.next().unwrap_or('.'), ch.next().unwrap_or('.'));
            st.files.push(GitFileStatus { path, orig_path: None, xy: xy.to_string(), staged: x != '.', unstaged: y != '.', kind: kind_from_xy(x, y).into() });
        } else if rec.starts_with("2 ") {
            let mut it = rec.splitn(10, ' ');
            let _ = it.next();
            let xy = it.next().unwrap_or("..");
            let path = it.nth(7).unwrap_or("").to_string();
            let orig_path = if i + 1 < parts.len() { i += 1; Some(String::from_utf8_lossy(parts[i]).into_owned()) } else { None };
            let mut ch = xy.chars();
            let (x, y) = (ch.next().unwrap_or('.'), ch.next().unwrap_or('.'));
            st.files.push(GitFileStatus { path, orig_path, xy: xy.to_string(), staged: x != '.', unstaged: y != '.', kind: kind_from_xy(x, y).into() });
        } else if rec.starts_with("u ") {
            let mut it = rec.splitn(11, ' ');
            let _ = it.next();
            let xy = it.next().unwrap_or("UU");
            let path = it.nth(8).unwrap_or("").to_string();
            st.conflicts.push(path.clone());
            st.files.push(GitFileStatus { path, orig_path: None, xy: xy.to_string(), staged: false, unstaged: true, kind: "conflict".into() });
        } else if let Some(path) = rec.strip_prefix("? ") {
            st.files.push(GitFileStatus { path: path.to_string(), orig_path: None, xy: "??".into(), staged: false, unstaged: true, kind: "untracked".into() });
        }
        // `!` ignored records are intentionally skipped from the changes list.
        i += 1;
    }
    st
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_header_and_chinese_space_paths() {
        let raw = b"# branch.oid abc123\0# branch.head main\0# branch.upstream origin/main\0# branch.ab +2 -1\01 M. N... 100644 100644 100644 h1 h2 src/\xe4\xb8\xad\xe6\x96\x87 file.ts\0? new file.txt\0";
        let st = parse_status_v2_z(raw);
        assert_eq!(st.branch, "main");
        assert_eq!((st.ahead, st.behind), (2, 1));
        assert_eq!(st.files.len(), 2);
        assert_eq!(st.files[0].path, "src/中文 file.ts");
        assert!(st.files[0].staged && !st.files[0].unstaged);
        assert_eq!(st.files[1].kind, "untracked");
    }

    #[test]
    fn parses_rename_and_ignores_ignored_entries() {
        let raw = b"2 R. N... 100644 100644 100644 h1 h2 R100 new name.rs\0old name.rs\0! target/debug\0";
        let st = parse_status_v2_z(raw);
        assert_eq!(st.files.len(), 1);
        assert_eq!(st.files[0].kind, "renamed");
        assert_eq!(st.files[0].path, "new name.rs");
        assert_eq!(st.files[0].orig_path.as_deref(), Some("old name.rs"));
    }

    #[test]
    fn parses_unmerged_conflict() {
        let raw = b"u UU N... 100644 100644 100644 100644 h1 h2 h3 src/app.ts\0";
        let st = parse_status_v2_z(raw);
        assert_eq!(st.conflicts, vec!["src/app.ts"]);
        assert_eq!(st.files[0].kind, "conflict");
    }

    #[test]
    fn handles_empty_repo_no_head() {
        let raw = b"# branch.oid (initial)\0# branch.head main\0? README.md\0";
        let st = parse_status_v2_z(raw);
        assert!(st.is_repo);
        assert_eq!(st.head_oid, "(initial)");
        assert_eq!(st.files.len(), 1);
    }

    #[test]
    fn handles_empty_input() {
        let st = parse_status_v2_z(b"");
        assert!(st.is_repo && st.files.is_empty() && st.conflicts.is_empty());
    }
}
