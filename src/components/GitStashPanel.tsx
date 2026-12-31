import { useState } from "react";
import { Archive, Play, Trash2 } from "lucide-react";
import type { StashEntry } from "../types";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";
import { ConfirmModal } from "./ConfirmModal";

interface Props {
  repoPath: string;
  stashes: StashEntry[];
  onRefresh: () => void;
}

export function GitStashPanel({ repoPath, stashes, onRefresh }: Props) {
  const [message, setMessage] = useState("");
  const [includeUntracked, setIncludeUntracked] = useState(true);
  const [dropTarget, setDropTarget] = useState<StashEntry | null>(null);
  const addToast = useAppStore((s) => s.addToast);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    try { await fn(); addToast("success", label); onRefresh(); }
    catch (e) { addToast("error", `${label}失败: ${String(e)}`); }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-2 border-b border-[var(--border)] flex flex-col gap-1.5">
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Stash 说明（可选）"
          className="rounded-full bg-[var(--bg-input)] border border-[var(--border)] px-3 py-1 text-xs outline-none focus:border-[var(--accent)] select-text transition-colors"
        />
        <div className="flex items-center justify-between text-xs">
          <label className="flex items-center gap-1 text-[var(--fg-muted)]">
            <input type="checkbox" checked={includeUntracked} onChange={(e) => setIncludeUntracked(e.target.checked)} />
            包含未跟踪文件
          </label>
          <button
            onClick={() => run("已创建 Stash", async () => { await api.gitStashPush(repoPath, message.trim(), includeUntracked); setMessage(""); })}
            className="px-3 py-1 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium flex items-center gap-1 transition-colors"
          >
            <Archive className="w-3.5 h-3.5" />贮藏
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto py-1 text-xs">
        {stashes.length === 0 && <div className="px-3 py-4 text-center text-[var(--fg-muted)]">暂无 Stash</div>}
        {stashes.map((s) => (
          <div key={s.refName} className="px-2 py-1.5 border-b border-[var(--border)]/50 hover:bg-[var(--bg-hover)]">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[11px] text-[var(--accent)]">{s.refName}</span>
              <div className="flex items-center gap-1">
                <button onClick={() => run("应用 Stash", () => api.gitStashApply(repoPath, s.refName, false))} title="Apply" className="px-1 py-0.5 rounded hover:bg-[var(--bg-active)]">Apply</button>
                <button onClick={() => run("弹出 Stash", () => api.gitStashApply(repoPath, s.refName, true))} title="Pop" className="p-0.5 hover:text-[var(--git-added)]"><Play className="w-3 h-3" /></button>
                <button onClick={() => setDropTarget(s)} title="Drop" className="p-0.5 hover:text-[var(--git-deleted)]"><Trash2 className="w-3 h-3" /></button>
              </div>
            </div>
            <div className="truncate text-[var(--fg-base)]">{s.message}</div>
          </div>
        ))}
      </div>
      {dropTarget && (
        <ConfirmModal title="删除 Stash" danger confirmLabel="删除"
          message={`确定删除 ${dropTarget.refName} (${dropTarget.message}) 吗？`}
          onCancel={() => setDropTarget(null)}
          onConfirm={() => { const t = dropTarget; setDropTarget(null); run("已删除 Stash", () => api.gitStashDrop(repoPath, t.refName)); }} />
      )}
    </div>
  );
}
