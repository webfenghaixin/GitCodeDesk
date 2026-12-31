export interface FileNode {
  name: string;
  path: string;
  relPath: string;
  isDir: boolean;
  size: number;
  children?: FileNode[];
}

export interface FileReadResult {
  path: string;
  content: string;
  isBinary: boolean;
  isTruncated: boolean;
  size: number;
}

export interface GitFileStatus {
  path: string;
  origPath?: string;
  xy: string;
  staged: boolean;
  unstaged: boolean;
  kind: "added" | "modified" | "deleted" | "renamed" | "copied" | "untracked" | "conflict";
}

export interface GitStatus {
  isRepo: boolean;
  branch: string;
  headOid: string;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFileStatus[];
  conflicts: string[];
  operation: "none" | "merge" | "rebase" | "cherry-pick";
}

export interface GitBranch {
  name: string;
  current: boolean;
  isRemote: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
}

export interface CommitNode {
  hash: string;
  shortHash: string;
  parents: string[];
  author: string;
  date: string;
  subject: string;
  refs: string[];
}

export interface StashEntry {
  index: number;
  refName: string;
  branch: string;
  message: string;
  date: string;
}

export interface DiffContent {
  path: string;
  original: string;
  modified: string;
  rawPatch: string;
  isBinary: boolean;
  isConflict: boolean;
}

export interface ConflictVersions {
  path: string;
  base: string;
  ours: string;
  theirs: string;
  working: string;
  isBinary: boolean;
}

export interface DiscoveredRepo {
  name: string;
  path: string;
  relPath: string;
}

export interface RepoSummary {
  branch: string;
  changes: number;
  conflicts: number;
}

export interface GitBlameInfo {
  author: string;
  timestamp: number;
  shortHash: string;
  summary: string;
  uncommitted: boolean;
}
