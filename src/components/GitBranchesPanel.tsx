import { useState } from "react";
import { GitBranch, Plus } from "lucide-react";
import type { GitBranch as Branch } from "../types";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";

interface Props {
  repoPath: string;
  branches: Branch[];
  onRefresh: () => void;
}

export function GitBranchesPanel({ repoPath, branches, onRefresh }: Props) {
  const [newName, setNewName] = useState("");
  const addToast = useAppStore((s) => s.addToast);

  const checkout = async (name: string, create = false) => {
    try {
      await api.gitCheckout(repoPath, name, create);
      addToast("success", create ? `已创建并切换到 ${name}` : `已切换到 ${name}`);
      if (create) setNewName("");
      onRefresh();
    } catch (e) {
      addToast("error", `切换分支失败: ${String(e)}`);
    }
  };

  const locals = branches.filter((b) => !b.isRemote);
  const remotes = branches.filter((b) => b.isRemote);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-2 border-b border-[var(--border)] flex gap-1.5">
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="新分支名称"
          className="flex-1 min-w-0 rounded-full bg-[var(--bg-input)] border border-[var(--border)] px-3 py-1 text-xs outline-none focus:border-[var(--accent)] select-text transition-colors"
        />
        <button
          disabled={!newName.trim()}
          onClick={() => checkout(newName.trim(), true)}
          className="px-3 py-1 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium disabled:opacity-35 flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />创建
        </button>
      </div>
      <div className="flex-1 overflow-auto py-1 text-xs">
        <div className="px-2 py-1 text-[11px] font-semibold text-[var(--fg-muted)]">本地分支 ({locals.length})</div>
        {locals.map((b) => (
          <button
            key={b.name}
            onClick={() => !b.current && checkout(b.name)}
            className={`w-full flex items-center gap-1.5 px-2 py-1 text-left hover:bg-[var(--bg-hover)] ${b.current ? "bg-[var(--bg-active)] font-medium" : ""}`}
          >
            <GitBranch className="w-3.5 h-3.5 shrink-0" />
            <span className="flex-1 truncate">{b.name}</span>
            {(b.ahead > 0 || b.behind > 0) && (
              <span className="text-[10px] text-[var(--fg-muted)]">↑{b.ahead} ↓{b.behind}</span>
            )}
          </button>
        ))}
        {remotes.length > 0 && (
          <>
            <div className="px-2 py-1 mt-2 text-[11px] font-semibold text-[var(--fg-muted)]">远程分支 ({remotes.length})</div>
            {remotes.map((b) => (
              <div key={b.name} className="flex items-center gap-1.5 px-2 py-1 text-[var(--fg-muted)]">
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{b.name}</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
