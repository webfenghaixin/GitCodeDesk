import { useState } from "react";
import { RefreshCw, ArrowDown, ArrowUp, CloudDownload, GitBranch, GitCommit, Archive, FileDiff } from "lucide-react";
import type { CommitNode, GitFileStatus, RepoSummary } from "../types";
import type { RepoGitData } from "../store/appStoreTypes";
import type { RepoWorkspace } from "../types/workspace";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";
import { GitChangesPanel } from "./GitChangesPanel";
import { GitBranchesPanel } from "./GitBranchesPanel";
import { GitStashPanel } from "./GitStashPanel";
import { GitRepoSelector } from "./GitRepoSelector";

interface Props {
  workspace: RepoWorkspace;
  gitRoot: string;
  git: RepoGitData;
  repoSummaries: Record<string, RepoSummary>;
  scanning: boolean;
  onRefresh: () => void;
  onRescan: () => void;
  onSelectGitRepo: (path: string) => void;
  onToggleHiddenRepo: (path: string) => void;
  onSetAllReposVisible: (visible: boolean) => void;
  onOpenDiff: (file: GitFileStatus, staged: boolean) => void;
  onOpenConflict: (path: string) => void;
  onOpenGraphTab: () => void;
  onSelectCommit: (c: CommitNode) => void;
}

export function GitPanel({
  workspace, gitRoot, git, repoSummaries, scanning, onRefresh, onRescan, onSelectGitRepo, onToggleHiddenRepo, onSetAllReposVisible, onOpenDiff, onOpenConflict, onOpenGraphTab, onSelectCommit,
}: Props) {
  const updateWorkspace = useAppStore((s) => s.updateWorkspace);
  const addToast = useAppStore((s) => s.addToast);
  const [netBusy, setNetBusy] = useState(false);

  const runNet = async (label: string, fn: () => Promise<string>) => {
    setNetBusy(true);
    try { await fn(); addToast("success", `${label}完成`); onRefresh(); }
    catch (e) { addToast("error", `${label}失败: ${String(e)}`); }
    finally { setNetBusy(false); }
  };

  const hasMultiOrSub = workspace.discoveredRepos.length > 0 && (workspace.discoveredRepos.length > 1 || workspace.discoveredRepos[0].relPath !== "");
  const hiddenSet = new Set(workspace.hiddenRepoPaths.map((p) => p.toLowerCase()));
  const selectedVisible = workspace.discoveredRepos.some((r) => r.path.toLowerCase() === gitRoot.toLowerCase() && !hiddenSet.has(r.path.toLowerCase()));
  const showSelector = hasMultiOrSub;

  const selectorNode = showSelector ? (
    <GitRepoSelector
      repos={workspace.discoveredRepos}
      hiddenPaths={workspace.hiddenRepoPaths}
      selectedPath={selectedVisible ? gitRoot : null}
      summaries={repoSummaries}
      scanning={scanning}
      onSelect={onSelectGitRepo}
      onToggleHidden={onToggleHiddenRepo}
      onSetAllVisible={onSetAllReposVisible}
      onRescan={onRescan}
    />
  ) : null;

  if (showSelector && !selectedVisible) {
    return <div className="flex flex-col flex-1 min-h-0">{selectorNode}<div className="p-4 text-xs text-[var(--fg-muted)] text-center">请选择一个已显示的 Git 子仓库。</div></div>;
  }

  if (!git.status?.isRepo) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        {selectorNode}
        <div className="p-4 text-xs text-[var(--fg-muted)] text-center">
          当前目录及其子目录（3 层内）未检测到 Git 仓库。
          <button onClick={onRescan} className="block mx-auto mt-2 px-2 py-1 rounded border border-[var(--border)] hover:bg-[var(--bg-hover)]">重新扫描</button>
        </div>
      </div>
    );
  }

  const sub = workspace.gitSubTab;
  return (
    <div className="flex flex-col flex-1 min-h-0">
      {selectorNode}
      <div className="flex items-center justify-between px-2 py-1.5 border-b border-[var(--border)] text-xs gap-1">
        <span className="flex items-center gap-1 truncate font-medium" title={git.status.branch}>
          <GitBranch className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
          <span className="truncate">{git.status.branch}</span>
          {(git.status.ahead > 0 || git.status.behind > 0) && <span className="text-[10px] text-[var(--fg-muted)] shrink-0">↑{git.status.ahead}↓{git.status.behind}</span>}
        </span>
        <div className="flex items-center gap-0.5 shrink-0">
          <button disabled={netBusy} onClick={() => runNet("Fetch", () => api.gitFetch(gitRoot))} title="Fetch" className="p-1 rounded hover:bg-[var(--bg-hover)] disabled:opacity-40"><CloudDownload className="w-3.5 h-3.5" /></button>
          <button disabled={netBusy} onClick={() => runNet("Pull", () => api.gitPull(gitRoot))} title="Pull" className="p-1 rounded hover:bg-[var(--bg-hover)] disabled:opacity-40"><ArrowDown className="w-3.5 h-3.5" /></button>
          <button disabled={netBusy} onClick={() => runNet("Push", () => api.gitPush(gitRoot))} title="Push" className="p-1 rounded hover:bg-[var(--bg-hover)] disabled:opacity-40"><ArrowUp className="w-3.5 h-3.5" /></button>
          <button onClick={onRefresh} title="刷新" className="p-1 rounded hover:bg-[var(--bg-hover)]"><RefreshCw className={`w-3.5 h-3.5 ${git.loading ? "animate-spin" : ""}`} /></button>
        </div>
      </div>
      <div className="grid grid-cols-4 border-b border-[var(--border)] text-[11px]">
        {([["changes", "改动", FileDiff], ["graph", "提交图", GitCommit], ["branches", "分支", GitBranch], ["stash", "Stash", Archive]] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => { updateWorkspace(workspace.id, { gitSubTab: id }); if (id === "graph") onOpenGraphTab(); }}
            className={`flex items-center justify-center gap-0.5 py-1.5 border-b-2 ${sub === id ? "border-[var(--accent)] text-[var(--fg-base)]" : "border-transparent text-[var(--fg-muted)] hover:text-[var(--fg-base)]"}`}>
            <Icon className="w-3 h-3" /><span>{label}</span>
          </button>
        ))}
      </div>
      {sub === "changes" && <GitChangesPanel repoPath={gitRoot} status={git.status} onRefresh={onRefresh} onOpenDiff={onOpenDiff} onOpenConflict={onOpenConflict} />}
      {sub === "branches" && <GitBranchesPanel repoPath={gitRoot} branches={git.branches} onRefresh={onRefresh} />}
      {sub === "stash" && <GitStashPanel repoPath={gitRoot} stashes={git.stashes} onRefresh={onRefresh} />}
      {sub === "graph" && (
        <div className="flex-1 overflow-auto text-xs py-1">
          <button onClick={onOpenGraphTab} className="mx-2 my-1 px-2 py-1 rounded bg-[var(--bg-active)] hover:bg-[var(--accent)] hover:text-white">在主区域打开完整提交图</button>
          {git.commits.slice(0, 60).map((c) => (
            <button key={c.hash} onClick={() => onSelectCommit(c)} className="w-full px-2 py-1 text-left hover:bg-[var(--bg-hover)] border-b border-[var(--border)]/30">
              <div className="truncate">{c.subject}</div>
              <div className="text-[10px] text-[var(--fg-muted)] font-mono">{c.shortHash} · {c.author}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
