import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  CommitNode,
  ConflictVersions,
  DiffContent,
  DiscoveredRepo,
  FileNode,
  FileReadResult,
  GitBlameInfo,
  GitBranch,
  GitStatus,
  StashEntry,
} from "../types";
import type { ShellProfile } from "../types/workspace";

export const api = {
  pickFolder: () => open({ directory: true, multiple: false, title: "选择项目仓库文件夹" }),
  listDir: (root: string, relPath = "", depth = 1) =>
    invoke<FileNode[]>("fs_list_dir", { root, relPath, depth }),
  readFile: (root: string, relPath: string) =>
    invoke<FileReadResult>("fs_read_file", { root, relPath }),
  writeFile: (root: string, relPath: string, content: string) =>
    invoke<void>("fs_write_file", { root, relPath, content }),
  revealInExplorer: (path: string) =>
    invoke<void>("fs_reveal_in_explorer", { path }),
  watchStart: (repoId: string, root: string) =>
    invoke<void>("watch_start", { repoId, root }),
  watchStop: (repoId: string) =>
    invoke<void>("watch_stop", { repoId }),
  watchSetActive: (repoId: string | null) =>
    invoke<void>("watch_set_active", { repoId }),
  gitStatus: (root: string) =>
    invoke<GitStatus>("git_status", { root }),
  gitDiscoverRepos: (root: string, maxDepth = 3) =>
    invoke<DiscoveredRepo[]>("git_discover_repos", { root, maxDepth }),
  gitDiff: (root: string, path: string, staged: boolean) =>
    invoke<DiffContent>("git_diff", { root, path, staged }),
  gitCommitDiff: (root: string, commitHash: string, path?: string) =>
    invoke<DiffContent>("git_commit_diff", { root, commitHash, path: path ?? null }),
  gitStage: (root: string, paths: string[]) =>
    invoke<void>("git_stage", { root, paths }),
  gitUnstage: (root: string, paths: string[]) =>
    invoke<void>("git_unstage", { root, paths }),
  gitDiscard: (root: string, paths: string[], untracked: boolean) =>
    invoke<void>("git_discard", { root, paths, untracked }),
  gitCommit: (root: string, message: string) =>
    invoke<string>("git_commit", { root, message }),
  gitBranches: (root: string) =>
    invoke<GitBranch[]>("git_branches", { root }),
  gitCheckout: (root: string, name: string, create = false) =>
    invoke<void>("git_checkout", { root, name, create }),
  gitLog: (root: string, limit = 150) =>
    invoke<CommitNode[]>("git_log", { root, limit }),
  gitFetch: (root: string) =>
    invoke<string>("git_fetch", { root }),
  gitPull: (root: string) =>
    invoke<string>("git_pull", { root }),
  gitPush: (root: string) =>
    invoke<string>("git_push", { root }),
  gitStashList: (root: string) =>
    invoke<StashEntry[]>("git_stash_list", { root }),
  gitStashPush: (root: string, message: string, includeUntracked: boolean) =>
    invoke<string>("git_stash_push", { root, message, includeUntracked }),
  gitStashApply: (root: string, refName: string, pop: boolean) =>
    invoke<string>("git_stash_apply", { root, refName, pop }),
  gitStashDrop: (root: string, refName: string) =>
    invoke<void>("git_stash_drop", { root, refName }),
  gitCherryPick: (root: string, commitHash: string) =>
    invoke<string>("git_cherry_pick", { root, commitHash }),
  gitAbortOp: (root: string, op: "merge" | "rebase" | "cherry-pick") =>
    invoke<void>("git_abort_op", { root, op }),
  gitConflictVersions: (root: string, path: string) =>
    invoke<ConflictVersions>("git_conflict_versions", { root, path }),
  gitResolveSide: (root: string, path: string, side: "ours" | "theirs") =>
    invoke<void>("git_resolve_side", { root, path, side }),
  gitBlameLine: (root: string, path: string, line: number) =>
    invoke<GitBlameInfo | null>("git_blame_line", { root, path, line }),
  shellProfiles: () =>
    invoke<ShellProfile[]>("pty_list_profiles"),
  ptySpawn: (repoId: string, cwd: string, profileId: string, cols: number, rows: number) =>
    invoke<string>("pty_spawn", { repoId, cwd, profileId, cols, rows }),
  ptyWrite: (ptyId: string, data: string) =>
    invoke<void>("pty_write", { ptyId, data }),
  ptyResize: (ptyId: string, cols: number, rows: number) =>
    invoke<void>("pty_resize", { ptyId, cols, rows }),
  ptyKill: (ptyId: string) =>
    invoke<void>("pty_kill", { ptyId }),
  ptySetActiveRepo: (repoId: string | null) =>
    invoke<void>("pty_set_active_repo", { repoId }),
  ptyDrainBuffer: (ptyId: string) =>
    invoke<string>("pty_drain_buffer", { ptyId }),
  onPtyData: (cb: (e: { ptyId: string; data: string }) => void): Promise<UnlistenFn> =>
    listen("pty://data", (ev) => cb(ev.payload as { ptyId: string; data: string })),
  onPtyExit: (cb: (e: { ptyId: string; exitCode: number | null }) => void): Promise<UnlistenFn> =>
    listen("pty://exit", (ev) => cb(ev.payload as { ptyId: string; exitCode: number | null })),
  onFsChanged: (cb: (e: { repoId: string; paths: string[] }) => void): Promise<UnlistenFn> =>
    listen("fs://changed", (ev) => cb(ev.payload as { repoId: string; paths: string[] })),
};
