import { useMemo, useState } from "react";
import { Plus, Minus, Undo2, AlertTriangle, List, FolderTree, ChevronDown, ChevronRight, Folder, File } from "lucide-react";
import type { GitFileStatus, GitStatus } from "../types";
import { api } from "../lib/ipc";
import { buildGitFileTree, type GitTreeNode } from "../lib/gitFileTree";
import { useAppStore } from "../store/useAppStore";
import { ConfirmModal } from "./ConfirmModal";
import { ContextMenu } from "./ContextMenu";

interface Props {
  repoPath: string;
  status: GitStatus;
  onRefresh: () => void;
  onOpenDiff: (file: GitFileStatus, staged: boolean) => void;
  onOpenConflict: (path: string) => void;
}

const BADGE_COLOR: Record<GitFileStatus["kind"], string> = {
  added: "text-[var(--git-added)]",
  modified: "text-[var(--git-modified)]",
  deleted: "text-[var(--git-deleted)]",
  renamed: "text-[var(--git-added)]",
  copied: "text-[var(--git-added)]",
  untracked: "text-[var(--git-untracked)]",
  conflict: "text-[var(--git-conflict)]",
};

const VIEW_MODE_KEY = "gitcodedesk.stagedViewMode.v1";
const loadViewMode = (): "list" | "tree" => {
  try { return localStorage.getItem(VIEW_MODE_KEY) === "tree" ? "tree" : "list"; }
  catch { return "list"; }
};

export function GitChangesPanel({ repoPath, status, onRefresh, onOpenDiff, onOpenConflict }: Props) {
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [discardTarget, setDiscardTarget] = useState<GitFileStatus | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; file: GitFileStatus; isStaged: boolean } | null>(null);
  const [viewMode, setViewMode] = useState<"list" | "tree">(loadViewMode);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const addToast = useAppStore((s) => s.addToast);

  const conflicts = status.files.filter((f) => f.kind === "conflict");
  const staged = status.files.filter((f) => f.staged && f.kind !== "conflict");
  const unstaged = status.files.filter((f) => (f.unstaged || f.kind === "untracked") && f.kind !== "conflict");
  const conflictTree = useMemo(() => buildGitFileTree(conflicts), [conflicts]);
  const stagedTree = useMemo(() => buildGitFileTree(staged), [staged]);
  const unstagedTree = useMemo(() => buildGitFileTree(unstaged), [unstaged]);

  const toggleMode = () => {
    const next = viewMode === "list" ? "tree" : "list";
    setViewMode(next);
    try { localStorage.setItem(VIEW_MODE_KEY, next); } catch { /* ignore */ }
  };
  const toggleFolder = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); addToast("success", label); onRefresh(); }
    catch (e) { addToast("error", `${label}失败: ${String(e)}`); }
    finally { setBusy(false); }
  };

  const fullPathOf = (rel: string) => `${repoPath.replace(/[\\/]+$/, "")}\\${rel.replace(/\//g, "\\")}`;

  const renderRow = (f: GitFileStatus, isStaged: boolean, label?: string, depth = 0, inTree = false) => (
    <div
      key={`${isStaged ? "S" : "U"}-${f.path}`}
      style={inTree ? { paddingLeft: `${26 + depth * 14}px` } : undefined}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, file: f, isStaged }); }}
      className={`group h-6 flex items-center gap-1 pr-2 ${inTree ? "" : "pl-2"} text-xs leading-none hover:bg-[var(--bg-hover)] overflow-hidden`}
    >
      {inTree && <File className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)]" />}
      <button onClick={() => (f.kind === "conflict" ? onOpenConflict(f.path) : onOpenDiff(f, isStaged))} className="flex-1 min-w-0 truncate text-left" title={f.path}>
        {label ?? f.path}
      </button>
      <div className="flex items-center gap-0.5 shrink-0 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity">
        {!isStaged && f.kind !== "conflict" && (
          <>
            <button onClick={() => setDiscardTarget(f)} title="丢弃改动" className="h-5 w-5 flex items-center justify-center rounded hover:text-[var(--git-deleted)]"><Undo2 className="w-3.5 h-3.5" /></button>
            <button onClick={() => run("暂存", () => api.gitStage(repoPath, [f.path]))} title="暂存" className="h-5 w-5 flex items-center justify-center rounded hover:text-[var(--git-added)]"><Plus className="w-3.5 h-3.5" /></button>
          </>
        )}
        {isStaged && (
          <button onClick={() => run("取消暂存", () => api.gitUnstage(repoPath, [f.path]))} title="取消暂存" className="h-5 w-5 flex items-center justify-center rounded hover:text-[var(--git-modified)]"><Minus className="w-3.5 h-3.5" /></button>
        )}
      </div>
      <span className={`font-mono text-[11px] w-5 text-right shrink-0 ${BADGE_COLOR[f.kind]}`}>{f.xy.trim() || "U"}</span>
    </div>
  );

  const renderTree = (nodes: GitTreeNode[], isStaged: boolean, scope: string, depth = 0) =>
    nodes.map((n) => {
      if (n.kind === "file") return renderRow(n.file, isStaged, n.label, depth, true);
      const folderId = `${scope}:${n.key}`;
      const isCollapsed = collapsed.has(folderId);
      return (
        <div key={folderId} className="relative">
          <button
            onClick={() => toggleFolder(folderId)}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            className="w-full h-6 flex items-center gap-1 pr-2 text-left text-xs leading-none hover:bg-[var(--bg-hover)] text-[var(--fg-muted)]"
            title={n.key}
          >
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
            <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400/90" />
            <span className="truncate">{n.label}</span>
          </button>
          {!isCollapsed && (
            <div className="relative">
              <span
                style={{ left: `${15 + depth * 14}px` }}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-[var(--border)]/70"
              />
              {renderTree(n.children, isStaged, scope, depth + 1)}
            </div>
          )}
        </div>
      );
    });

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="p-2.5 border-b border-[var(--border)] flex flex-col gap-2">
        <textarea value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="提交说明（Ctrl+Enter 提交）" rows={2}
          onKeyDown={(e) => { if (e.ctrlKey && e.key === "Enter" && msg.trim()) run("提交", async () => { await api.gitCommit(repoPath, msg.trim()); setMsg(""); }); }}
          className="w-full rounded-xl bg-[var(--bg-input)] border border-[var(--border)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)] resize-none select-text transition-colors" />
        <div className="flex items-center gap-1.5">
          <button disabled={busy || !msg.trim() || staged.length === 0}
            onClick={() => run("提交", async () => { await api.gitCommit(repoPath, msg.trim()); setMsg(""); })}
            className="flex-1 py-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium disabled:opacity-35 transition-colors">
            提交暂存改动 ({staged.length})
          </button>
          <button
            onClick={toggleMode}
            title={viewMode === "list" ? "切换为树形视图" : "切换为列表视图"}
            className="px-2.5 py-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] text-[var(--fg-muted)] hover:text-[var(--fg-base)] shrink-0 transition-colors"
          >
            {viewMode === "list" ? <FolderTree className="w-3.5 h-3.5" /> : <List className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
      {status.operation !== "none" && (
        <div className="flex items-center justify-between px-2 py-1 bg-amber-900/40 text-xs border-b border-amber-500/40">
          <span className="flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />进行中: {status.operation}</span>
          <button onClick={() => run("中止操作", () => api.gitAbortOp(repoPath, status.operation as never))} className="px-1.5 py-0.5 rounded bg-red-600 text-white">中止</button>
        </div>
      )}
      <div className="flex-1 overflow-auto py-1">
        {conflicts.length > 0 && (
          <>
            <div className="h-6 flex items-center px-2 text-[11px] font-semibold text-[var(--git-conflict)]">冲突 ({conflicts.length})</div>
            {viewMode === "tree" ? renderTree(conflictTree, false, "conflict") : conflicts.map((f) => renderRow(f, false))}
          </>
        )}
        {staged.length > 0 && (
          <>
            <div className="h-6 flex items-center justify-between px-2 text-[11px] font-semibold text-[var(--fg-muted)]">
              <span>已暂存 ({staged.length})</span>
              <button onClick={() => run("全部取消暂存", () => api.gitUnstage(repoPath, staged.map((f) => f.path)))} className="hover:text-[var(--fg-base)]">全部取消</button>
            </div>
            {viewMode === "tree" ? renderTree(stagedTree, true, "staged") : staged.map((f) => renderRow(f, true))}
          </>
        )}
        <div className="h-6 flex items-center justify-between px-2 text-[11px] font-semibold text-[var(--fg-muted)]">
          <span>未暂存 ({unstaged.length})</span>
          {unstaged.length > 0 && <button onClick={() => run("全部暂存", () => api.gitStage(repoPath, unstaged.map((f) => f.path)))} className="hover:text-[var(--fg-base)]">全部暂存</button>}
        </div>
        {viewMode === "tree" ? renderTree(unstagedTree, false, "unstaged") : unstaged.map((f) => renderRow(f, false))}
        {status.files.length === 0 && <div className="px-3 py-4 text-xs text-[var(--fg-muted)] text-center">工作区干净</div>}
      </div>
      {discardTarget && (
        <ConfirmModal title="确认丢弃改动" danger confirmLabel="丢弃"
          message={`此操作无法撤销：确定丢弃 ${discardTarget.path} 的未暂存改动吗？`}
          onCancel={() => setDiscardTarget(null)}
          onConfirm={() => { const t = discardTarget; setDiscardTarget(null); run("丢弃改动", () => api.gitDiscard(repoPath, [t.path], t.kind === "untracked")); }} />
      )}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: "在资源管理器中显示", onClick: () => api.revealInExplorer(fullPathOf(menu.file.path)).catch((e) => addToast("error", String(e))) },
            { label: "复制完整路径", onClick: () => navigator.clipboard.writeText(fullPathOf(menu.file.path)).then(() => addToast("success", "已复制完整路径")).catch(() => {}) },
            { label: "复制相对路径", onClick: () => navigator.clipboard.writeText(menu.file.path).then(() => addToast("success", "已复制相对路径")).catch(() => {}) },
            ...(!menu.isStaged && menu.file.kind !== "conflict"
              ? [{ label: "丢弃改动...", danger: true, onClick: () => setDiscardTarget(menu.file) }]
              : []),
          ]}
        />
      )}
    </div>
  );
}
