import { useState } from "react";
import { FolderGit2, Eye, EyeOff, Filter, RefreshCw, CheckSquare, Square } from "lucide-react";
import type { DiscoveredRepo, RepoSummary } from "../types";

interface Props {
  repos: DiscoveredRepo[];
  hiddenPaths: string[];
  selectedPath: string | null;
  summaries: Record<string, RepoSummary>;
  scanning: boolean;
  onSelect: (path: string) => void;
  onToggleHidden: (path: string) => void;
  onSetAllVisible: (visible: boolean) => void;
  onRescan: () => void;
}

export function GitRepoSelector({
  repos,
  hiddenPaths,
  selectedPath,
  summaries,
  scanning,
  onSelect,
  onToggleHidden,
  onSetAllVisible,
  onRescan,
}: Props) {
  const [filterOpen, setFilterOpen] = useState(false);
  const hiddenSet = new Set(hiddenPaths.map((p) => p.toLowerCase()));
  const visibleRepos = repos.filter((r) => !hiddenSet.has(r.path.toLowerCase()));

  return (
    <div className="border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs">
      <div className="flex items-center justify-between px-2 py-1 border-b border-[var(--border)]/60 gap-1">
        <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--fg-muted)] truncate">
          <FolderGit2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span>仓库 ({visibleRepos.length}/{repos.length})</span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onRescan}
            title="重新扫描子目录 Git 仓库"
            className="p-0.5 rounded hover:bg-[var(--bg-hover)] text-[var(--fg-muted)] hover:text-[var(--fg-base)]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => setFilterOpen((v) => !v)}
            className={`flex items-center gap-0.5 px-2 py-0.5 rounded-full transition-colors ${
              filterOpen ? "bg-[var(--accent)] text-white" : "hover:bg-[var(--bg-hover)] text-[var(--fg-muted)]"
            }`}
          >
            <Filter className="w-3 h-3" />
            <span>筛选</span>
          </button>
        </div>
      </div>

      {filterOpen && (
        <div className="px-2 py-1.5 border-b border-[var(--border)] bg-[var(--bg-base)]/60">
          <div className="flex items-center justify-between mb-1 text-[10px] text-[var(--fg-muted)]">
            <span>勾选要显示的 Git 项目</span>
            <div className="flex gap-2">
              <button onClick={() => onSetAllVisible(true)} className="hover:text-[var(--fg-base)]">全选</button>
              <button onClick={() => onSetAllVisible(false)} className="hover:text-[var(--fg-base)]">全不选</button>
            </div>
          </div>
          <div className="max-h-40 overflow-auto space-y-0.5">
            {repos.map((r) => {
              const shown = !hiddenSet.has(r.path.toLowerCase());
              return (
                <button
                  key={r.path}
                  onClick={() => onToggleHidden(r.path)}
                  className="w-full flex items-center gap-1.5 px-1 py-0.5 rounded hover:bg-[var(--bg-hover)] text-left"
                  title={r.path}
                >
                  {shown ? (
                    <CheckSquare className="w-3.5 h-3.5 shrink-0 text-[var(--accent)]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)]" />
                  )}
                  <span className={`flex-1 truncate ${shown ? "" : "opacity-50 line-through"}`}>
                    {r.relPath || r.name}
                  </span>
                  {shown ? <Eye className="w-3 h-3 opacity-50 shrink-0" /> : <EyeOff className="w-3 h-3 opacity-40 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {visibleRepos.length === 0 ? (
        <div className="px-2.5 py-2 text-[11px] text-[var(--fg-muted)]">
          已隐藏全部仓库，点击上方“筛选”重新勾选显示。
        </div>
      ) : (
        <div className="max-h-36 overflow-auto py-0.5">
          {visibleRepos.map((r) => {
            const active = selectedPath?.toLowerCase() === r.path.toLowerCase();
            const sum = summaries[r.path];
            return (
              <button
                key={r.path}
                onClick={() => onSelect(r.path)}
                title={r.path}
                className={`w-full flex items-center gap-1.5 px-2 py-1 text-left ${
                  active ? "bg-[var(--bg-active)] font-medium" : "hover:bg-[var(--bg-hover)] text-[var(--fg-muted)]"
                }`}
              >
                <span className="flex-1 truncate">{r.relPath || r.name}</span>
                {sum && (
                  <span className="flex items-center gap-1 shrink-0 text-[10px]">
                    <span className="max-w-16 truncate opacity-80">{sum.branch}</span>
                    {sum.conflicts > 0 && <span className="text-[var(--git-conflict)]">!{sum.conflicts}</span>}
                    {sum.changes > 0 && <span className="px-1 rounded-full bg-[var(--accent)]/20 text-[var(--accent)]">{sum.changes}</span>}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
