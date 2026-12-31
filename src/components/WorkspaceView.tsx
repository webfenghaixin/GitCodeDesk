import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { FolderTree, GitBranch, X, Plus, Terminal as TermIcon } from "lucide-react";
import type { CommitNode, FileNode, GitFileStatus, RepoSummary } from "../types";
import type { OpenEditorTab, RepoWorkspace } from "../types/workspace";
import { useAppStore } from "../store/useAppStore";
import { makeTerminalTab, saveRepoFilter } from "../store/workspaceHelpers";
import { api } from "../lib/ipc";
import { basename } from "../lib/path";
import { Resizer } from "./Resizer";
import { FileTree } from "./FileTree";
import { GitPanel } from "./GitPanel";

const CodeViewer = lazy(() => import("./CodeViewer").then((m) => ({ default: m.CodeViewer })));
const DiffViewer = lazy(() => import("./DiffViewer").then((m) => ({ default: m.DiffViewer })));
const GitGraphView = lazy(() => import("./GitGraphView").then((m) => ({ default: m.GitGraphView })));
const ConflictMergeView = lazy(() => import("./ConflictMergeView").then((m) => ({ default: m.ConflictMergeView })));
const TerminalPanel = lazy(() => import("./TerminalPanel").then((m) => ({ default: m.TerminalPanel })));

const LazyFallback = () => (
  <div className="flex-1 flex items-center justify-center text-xs text-[var(--fg-muted)]">加载中…</div>
);

interface Props {
  workspace: RepoWorkspace;
  active: boolean;
}

export function WorkspaceView({ workspace, active }: Props) {
  const theme = useAppStore((s) => s.theme);
  const git = useAppStore((s) => s.gitByRepo[workspace.id]) ?? { status: null, branches: [], commits: [], stashes: [], loading: false };
  const setGitData = useAppStore((s) => s.setGitData);
  const updateWorkspace = useAppStore((s) => s.updateWorkspace);
  const openTab = useAppStore((s) => s.openTab);
  const updateTab = useAppStore((s) => s.updateTab);
  const closeTab = useAppStore((s) => s.closeTab);
  const profiles = useAppStore((s) => s.profiles);
  const addTerminalTab = useAppStore((s) => s.addTerminalTab);
  const addToast = useAppStore((s) => s.addToast);
  const [sidebarW, setSidebarW] = useState(270);
  const [terminalH, setTerminalH] = useState(240);
  const [fsTick, setFsTick] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [repoSummaries, setRepoSummaries] = useState<Record<string, RepoSummary>>({});
  const openTabsRef = useRef(workspace.openTabs);
  openTabsRef.current = workspace.openTabs;

  const hiddenSet = new Set(workspace.hiddenRepoPaths.map((p) => p.toLowerCase()));
  const visibleRepos = workspace.discoveredRepos.filter((r) => !hiddenSet.has(r.path.toLowerCase()));
  const effectiveGitPath =
    (workspace.selectedGitPath && visibleRepos.some((r) => r.path.toLowerCase() === workspace.selectedGitPath!.toLowerCase())
      ? workspace.selectedGitPath
      : visibleRepos[0]?.path) ?? workspace.path;

  const refreshSummaries = useCallback(async (repos: typeof workspace.discoveredRepos, hidden: string[]) => {
    const hSet = new Set(hidden.map((p) => p.toLowerCase()));
    const vis = repos.filter((r) => !hSet.has(r.path.toLowerCase())).slice(0, 30);
    const entries = await Promise.all(
      vis.map(async (r) => {
        try {
          const st = await api.gitStatus(r.path);
          return [r.path, { branch: st.branch, changes: st.files.length, conflicts: st.conflicts.length }] as const;
        } catch {
          return null;
        }
      }),
    );
    const map: Record<string, RepoSummary> = {};
    for (const e of entries) if (e) map[e[0]] = e[1];
    setRepoSummaries(map);
  }, []);

  const discoverRepos = useCallback(async () => {
    setScanning(true);
    try {
      const repos = await api.gitDiscoverRepos(workspace.path, 3);
      const hSet = new Set(workspace.hiddenRepoPaths.map((p) => p.toLowerCase()));
      const vis = repos.filter((r) => !hSet.has(r.path.toLowerCase()));
      const nextSelected =
        workspace.selectedGitPath && vis.some((r) => r.path.toLowerCase() === workspace.selectedGitPath!.toLowerCase())
          ? workspace.selectedGitPath
          : (vis[0]?.path ?? null);
      updateWorkspace(workspace.id, { discoveredRepos: repos, selectedGitPath: nextSelected });
      refreshSummaries(repos, workspace.hiddenRepoPaths);
    } catch (e) {
      addToast("error", `扫描子目录 Git 仓库失败: ${String(e)}`);
    } finally {
      setScanning(false);
    }
  }, [workspace.id, workspace.path, workspace.hiddenRepoPaths, workspace.selectedGitPath, updateWorkspace, refreshSummaries, addToast]);

  const refreshGit = useCallback(async () => {
    const target = effectiveGitPath;
    setGitData(workspace.id, { loading: true });
    try {
      const status = await api.gitStatus(target);
      if (!status.isRepo) { setGitData(workspace.id, { status, loading: false }); return; }
      const [branches, commits, stashes] = await Promise.all([
        api.gitBranches(target).catch(() => []),
        api.gitLog(target, 150).catch(() => []),
        api.gitStashList(target).catch(() => []),
      ]);
      setGitData(workspace.id, { status, branches, commits, stashes, loading: false });
      setRepoSummaries((prev) => ({
        ...prev,
        [target]: { branch: status.branch, changes: status.files.length, conflicts: status.conflicts.length },
      }));
    } catch (e) {
      setGitData(workspace.id, { loading: false });
      addToast("error", `Git 状态刷新失败: ${String(e)}`);
    }
  }, [workspace.id, effectiveGitPath, setGitData, addToast]);

  useEffect(() => { if (active) discoverRepos(); }, [active, workspace.path]);
  useEffect(() => { if (active) refreshGit(); }, [active, refreshGit]);

  const handleSelectGitRepo = (path: string) => {
    updateWorkspace(workspace.id, { selectedGitPath: path });
    saveRepoFilter(workspace.path, { hidden: workspace.hiddenRepoPaths, selectedGitPath: path });
  };
  const handleToggleHiddenRepo = (path: string) => {
    const lower = path.toLowerCase();
    const exists = workspace.hiddenRepoPaths.some((p) => p.toLowerCase() === lower);
    const hidden = exists
      ? workspace.hiddenRepoPaths.filter((p) => p.toLowerCase() !== lower)
      : [...workspace.hiddenRepoPaths, path];
    const hSet = new Set(hidden.map((p) => p.toLowerCase()));
    const vis = workspace.discoveredRepos.filter((r) => !hSet.has(r.path.toLowerCase()));
    const selectedGitPath =
      workspace.selectedGitPath && vis.some((r) => r.path.toLowerCase() === workspace.selectedGitPath!.toLowerCase())
        ? workspace.selectedGitPath
        : (vis[0]?.path ?? null);
    updateWorkspace(workspace.id, { hiddenRepoPaths: hidden, selectedGitPath });
    saveRepoFilter(workspace.path, { hidden, selectedGitPath });
    refreshSummaries(workspace.discoveredRepos, hidden);
  };
  const handleSetAllReposVisible = (visible: boolean) => {
    const hidden = visible ? [] : workspace.discoveredRepos.map((r) => r.path);
    const selectedGitPath = visible ? (workspace.selectedGitPath ?? workspace.discoveredRepos[0]?.path ?? null) : null;
    updateWorkspace(workspace.id, { hiddenRepoPaths: hidden, selectedGitPath });
    saveRepoFilter(workspace.path, { hidden, selectedGitPath });
    refreshSummaries(workspace.discoveredRepos, hidden);
  };

  useEffect(() => {
    let timer: number | null = null;
    let unlisten: (() => void) | null = null;
    api.onFsChanged((ev) => {
      if (ev.repoId !== workspace.id || !active) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setFsTick((n) => n + 1);
        refreshGit();
        for (const tab of openTabsRef.current) {
          if (tab.kind === "file" && tab.path) {
            const changed = ev.paths.some((p) => p.replace(/\\/g, "/").endsWith(tab.path!.replace(/\\/g, "/")));
            if (changed) {
              if (tab.dirty) updateTab(workspace.id, tab.id, { externalChanged: true });
              else api.readFile(workspace.path, tab.path).then((r) => updateTab(workspace.id, tab.id, { content: r.content, savedContent: r.content, isTruncated: r.isTruncated, isBinary: r.isBinary })).catch(() => {});
            }
          }
        }
      }, 300);
    }).then((fn) => { unlisten = fn; });
    return () => { if (timer) window.clearTimeout(timer); unlisten?.(); };
  }, [workspace.id, workspace.path, active, refreshGit, updateTab]);

  const handleOpenFile = async (node: FileNode) => {
    try {
      const r = await api.readFile(workspace.path, node.relPath);
      openTab(workspace.id, { id: `file:${node.relPath}`, kind: "file", title: node.name, path: node.relPath, content: r.content, savedContent: r.content, dirty: false, externalChanged: false, isBinary: r.isBinary, isTruncated: r.isTruncated });
    } catch (e) { addToast("error", `读取文件失败: ${String(e)}`); }
  };

  const handleOpenDiff = async (file: GitFileStatus, staged: boolean) => {
    const gr = effectiveGitPath;
    try {
      const d = await api.gitDiff(gr, file.path, staged);
      openTab(workspace.id, { id: `diff:${gr}:${staged ? "s" : "u"}:${file.path}`, kind: "diff", title: `${basename(file.path)} (${staged ? "暂存" : "改动"})`, path: file.path, gitRoot: gr, staged, diffOriginal: d.original, diffModified: d.modified, savedContent: d.modified, dirty: false, diffMode: "side-by-side", isBinary: d.isBinary });
    } catch (e) { addToast("error", `获取 Diff 失败: ${String(e)}`); }
  };

  const handleOpenConflict = (path: string) =>
    openTab(workspace.id, { id: `conflict:${effectiveGitPath}:${path}`, kind: "conflict", title: `冲突: ${basename(path)}`, path, gitRoot: effectiveGitPath });

  const handleOpenGraph = () => openTab(workspace.id, { id: `graph:${effectiveGitPath}`, kind: "graph", title: `提交图 (${basename(effectiveGitPath)})`, gitRoot: effectiveGitPath });

  const handleSelectCommit = async (c: CommitNode) => {
    const gr = effectiveGitPath;
    try {
      const d = await api.gitCommitDiff(gr, c.hash);
      openTab(workspace.id, { id: `commit:${gr}:${c.hash}`, kind: "diff", title: `${c.shortHash} ${c.subject.slice(0, 18)}`, path: `${c.shortHash}.diff`, gitRoot: gr, commitHash: c.hash, diffOriginal: d.original, diffModified: d.modified || d.rawPatch, diffMode: "inline" });
    } catch (e) { addToast("error", `读取提交 Diff 失败: ${String(e)}`); }
  };

  const handleSaveTab = async (tab: OpenEditorTab) => {
    const isDiffEdit = tab.kind === "diff";
    const text = isDiffEdit ? tab.diffModified : tab.content;
    const targetRoot = tab.gitRoot ?? workspace.path;
    if (!tab.path || text === undefined) return;
    try {
      await api.writeFile(targetRoot, tab.path, text);
      updateTab(workspace.id, tab.id, { savedContent: text, dirty: false, externalChanged: false });
      addToast("success", `已保存 ${tab.path}`);
      refreshGit();
    } catch (e) { addToast("error", `保存失败: ${String(e)}`); }
  };

  const activeTab = workspace.openTabs.find((t) => t.id === workspace.activeTabId) ?? null;

  return (
    <div className="flex h-full w-full min-h-0">
      <div className="w-11 shrink-0 flex flex-col items-center py-2.5 gap-2 bg-[var(--bg-sidebar)] border-r border-[var(--border)]">
        <button onClick={() => updateWorkspace(workspace.id, { sidebarTab: "files" })} title="资源管理器" className={`p-2 rounded-xl transition-colors ${workspace.sidebarTab === "files" ? "bg-[var(--bg-active)] text-[var(--accent)]" : "text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-base)]"}`}><FolderTree className="w-4 h-4" /></button>
        <button onClick={() => updateWorkspace(workspace.id, { sidebarTab: "git" })} title="源代码管理" className={`relative p-2 rounded-xl transition-colors ${workspace.sidebarTab === "git" ? "bg-[var(--bg-active)] text-[var(--accent)]" : "text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-base)]"}`}>
          <GitBranch className="w-4 h-4" />
          {(Object.values(repoSummaries).reduce((a, b) => a + b.changes, 0) || git.status?.files.length || 0) > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-[var(--accent)] text-white text-[9px] flex items-center justify-center">
              {Object.values(repoSummaries).reduce((a, b) => a + b.changes, 0) || git.status!.files.length}
            </span>
          )}
        </button>
      </div>
      <aside style={{ width: sidebarW }} className="shrink-0 flex flex-col min-h-0 bg-[var(--bg-sidebar)]">
        {workspace.sidebarTab === "files" ? (
          <FileTree repoPath={workspace.path} refreshTick={fsTick} onOpenFile={handleOpenFile} />
        ) : (
          <GitPanel
            workspace={workspace}
            gitRoot={effectiveGitPath}
            git={git}
            repoSummaries={repoSummaries}
            scanning={scanning}
            onRefresh={refreshGit}
            onRescan={discoverRepos}
            onSelectGitRepo={handleSelectGitRepo}
            onToggleHiddenRepo={handleToggleHiddenRepo}
            onSetAllReposVisible={handleSetAllReposVisible}
            onOpenDiff={handleOpenDiff}
            onOpenConflict={handleOpenConflict}
            onOpenGraphTab={handleOpenGraph}
            onSelectCommit={handleSelectCommit}
          />
        )}
      </aside>
      <Resizer orientation="vertical" onDelta={(d) => setSidebarW((w) => Math.max(180, Math.min(520, w + d)))} />
      <section className="flex-1 min-w-0 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg-base)]">
          {workspace.openTabs.length > 0 && (
            <div className="flex items-center bg-[var(--bg-header)] border-b border-[var(--border)] overflow-x-auto shrink-0">
              {workspace.openTabs.map((t) => (
                <div key={t.id} onClick={() => updateWorkspace(workspace.id, { activeTabId: t.id })} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs border-r border-[var(--border)] cursor-pointer shrink-0 ${t.id === workspace.activeTabId ? "bg-[var(--bg-base)]" : "text-[var(--fg-muted)] hover:bg-[var(--bg-hover)]"}`}>
                  <span className="max-w-44 truncate">{t.title}{t.dirty ? " ●" : ""}</span>
                  <button onClick={(e) => { e.stopPropagation(); closeTab(workspace.id, t.id); }} className="opacity-60 hover:opacity-100"><X className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
          {!active ? null : !activeTab ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[var(--fg-muted)]">从左侧选择文件、Diff、冲突文件或提交图</div>
          ) : (
            <Suspense fallback={<LazyFallback />}>
              {activeTab.kind === "file" ? (
                <CodeViewer gitRoot={activeTab.gitRoot ?? effectiveGitPath} filePath={activeTab.path!} content={activeTab.content ?? ""} theme={theme} dirty={Boolean(activeTab.dirty)} externalChanged={Boolean(activeTab.externalChanged)} isBinary={activeTab.isBinary} isTruncated={activeTab.isTruncated}
                  onChange={(val) => updateTab(workspace.id, activeTab.id, { content: val, dirty: val !== activeTab.savedContent })}
                  onSave={() => handleSaveTab(activeTab)}
                  onReload={() => api.readFile(workspace.path, activeTab.path!).then((r) => updateTab(workspace.id, activeTab.id, { content: r.content, savedContent: r.content, dirty: false, externalChanged: false }))} />
              ) : activeTab.kind === "diff" ? (
                <DiffViewer
                  tabId={activeTab.id}
                  gitRoot={activeTab.gitRoot ?? effectiveGitPath}
                  filePath={activeTab.path!}
                  original={activeTab.diffOriginal ?? ""}
                  modified={activeTab.diffModified ?? ""}
                  mode={activeTab.diffMode ?? "side-by-side"}
                  theme={theme}
                  editable={activeTab.staged === false && !activeTab.commitHash && !activeTab.isBinary}
                  dirty={Boolean(activeTab.dirty)}
                  onModeChange={(m) => updateTab(workspace.id, activeTab.id, { diffMode: m })}
                  onChange={(val) => updateTab(workspace.id, activeTab.id, { diffModified: val, dirty: val !== activeTab.savedContent })}
                  onSave={() => handleSaveTab(activeTab)}
                />
              ) : activeTab.kind === "graph" ? (
                <GitGraphView repoPath={activeTab.gitRoot ?? effectiveGitPath} commits={git.commits} onSelectCommit={handleSelectCommit} onRefresh={refreshGit} />
              ) : (
                <ConflictMergeView repoPath={activeTab.gitRoot ?? effectiveGitPath} filePath={activeTab.path!} theme={theme} onResolved={() => { closeTab(workspace.id, activeTab.id); refreshGit(); }} />
              )}
            </Suspense>
          )}
        </div>
        {workspace.terminalOpen && (
          <>
            <Resizer orientation="horizontal" onDelta={(d) => setTerminalH((h) => Math.max(120, Math.min(540, h - d)))} />
            <div style={{ height: terminalH }} className="shrink-0 min-h-0">
              {workspace.terminalTabs.length === 0 ? (
                <div className="flex flex-col h-full min-h-0 bg-[var(--bg-panel)]">
                  <div className="flex items-center justify-between px-2 py-1 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs gap-2">
                    <span className="flex items-center gap-1 text-[var(--fg-muted)]"><TermIcon className="w-3.5 h-3.5" />终端</span>
                    <div className="flex items-center gap-1">
                      {profiles.filter((p) => p.available).map((p) => (
                        <button key={p.id} onClick={async () => {
                          if (!workspace.trusted) { addToast("warn", "请先信任此仓库再启动终端"); return; }
                          try {
                            const ptyId = await api.ptySpawn(workspace.id, workspace.path, p.id, 100, 24);
                            addTerminalTab(workspace.id, makeTerminalTab(p.id, ptyId, p.label));
                          } catch (e) { addToast("error", `启动终端失败: ${String(e)}`); }
                        }} className="flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)]">
                          <Plus className="w-3 h-3" /><span>{p.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex-1 flex items-center justify-center text-xs text-[var(--fg-muted)]">
                    {workspace.trusted ? "点击右上角 Shell 按钮启动终端（xterm 按需加载）" : "仓库未受信任，确认信任后可启动终端"}
                  </div>
                </div>
              ) : (
                <Suspense fallback={<LazyFallback />}>
                  <TerminalPanel workspace={workspace} repoActive={active} />
                </Suspense>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
