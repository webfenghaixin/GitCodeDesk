import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight, File, Folder, FolderOpen, RefreshCw } from "lucide-react";
import type { FileNode } from "../types";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";
import { ContextMenu } from "./ContextMenu";

interface Props {
  repoPath: string;
  refreshTick: number;
  onOpenFile: (node: FileNode) => void;
}

export function FileTree({ repoPath, refreshTick, onOpenFile }: Props) {
  const [nodes, setNodes] = useState<FileNode[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [children, setChildren] = useState<Record<string, FileNode[]>>({});
  const [menu, setMenu] = useState<{ x: number; y: number; node: FileNode } | null>(null);
  const addToast = useAppStore((s) => s.addToast);

  const loadRoot = useCallback(async () => {
    try {
      const list = await api.listDir(repoPath, "", 1);
      setNodes(list);
    } catch (e) {
      addToast("error", `读取目录失败: ${String(e)}`);
    }
  }, [repoPath, addToast]);

  useEffect(() => {
    loadRoot();
  }, [loadRoot, refreshTick]);

  const toggleDir = async (node: FileNode) => {
    const next = new Set(expanded);
    if (next.has(node.relPath)) {
      next.delete(node.relPath);
      setExpanded(next);
      return;
    }
    next.add(node.relPath);
    setExpanded(next);
    if (!children[node.relPath]) {
      try {
        const sub = await api.listDir(repoPath, node.relPath, 1);
        setChildren((prev) => ({ ...prev, [node.relPath]: sub }));
      } catch (e) {
        addToast("error", `展开目录失败: ${String(e)}`);
      }
    }
  };

  const renderList = (items: FileNode[], depth: number) =>
    items.map((n) => {
      const isOpen = expanded.has(n.relPath);
      return (
        <div key={n.relPath}>
          <button
            onClick={() => (n.isDir ? toggleDir(n) : onOpenFile(n))}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenu({ x: e.clientX, y: e.clientY, node: n });
            }}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className="w-full flex items-center gap-1.5 py-0.5 pr-2 text-left text-xs hover:bg-[var(--bg-hover)] truncate"
          >
            {n.isDir ? (
              <>
                {isOpen ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                {isOpen ? <FolderOpen className="w-3.5 h-3.5 shrink-0 text-amber-400" /> : <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />}
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                <File className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)]" />
              </>
            )}
            <span className="truncate">{n.name}</span>
          </button>
          {n.isDir && isOpen && children[n.relPath] && renderList(children[n.relPath], depth + 1)}
        </div>
      );
    });

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border)] text-[11px] uppercase tracking-wider text-[var(--fg-muted)]">
        <span>资源管理器</span>
        <button onClick={() => { setChildren({}); loadRoot(); }} title="刷新" className="hover:text-[var(--fg-base)]">
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto py-1">{renderList(nodes, 0)}</div>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            {
              label: "在资源管理器中显示",
              onClick: () => api.revealInExplorer(menu.node.path).catch((e) => addToast("error", String(e))),
            },
            {
              label: "复制完整路径",
              onClick: () => navigator.clipboard.writeText(menu.node.path).then(() => addToast("success", "已复制完整路径")).catch(() => {}),
            },
            {
              label: "复制相对路径",
              onClick: () => navigator.clipboard.writeText(menu.node.relPath).then(() => addToast("success", "已复制相对路径")).catch(() => {}),
            },
          ]}
        />
      )}
    </div>
  );
}
