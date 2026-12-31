import { useEffect, useMemo, useRef, useState } from "react";
import { GitCommit, RefreshCw, CopyPlus } from "lucide-react";
import type { CommitNode } from "../types";
import { computeCommitGraph } from "../lib/commitGraph";
import { colX, COL_W, computeVisibleGraphWindow, edgePathInWindow, PAD_X, ROW_H, rowCenterY } from "../lib/graphWindow";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";

interface Props {
  repoPath: string;
  commits: CommitNode[];
  onSelectCommit: (c: CommitNode) => void;
  onRefresh: () => void;
}

const COLORS = ["#0a84ff", "#30d158", "#ffd60a", "#ff375f", "#bf5af2", "#64d2ff", "#ff9f0a", "#a3e635"];

export function GitGraphView({ repoPath, commits, onSelectCommit, onRefresh }: Props) {
  const addToast = useAppStore((s) => s.addToast);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(600);

  const graph = useMemo(() => computeCommitGraph(commits), [commits]);
  const byHash = useMemo(() => new Map(commits.map((c) => [c.hash, c])), [commits]);
  const win = useMemo(() => computeVisibleGraphWindow(graph, scrollTop, viewportH), [graph, scrollTop, viewportH]);
  const svgW = Math.max(48, (graph.maxCol + 1) * COL_W + PAD_X * 2);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    setViewportH(el.clientHeight || 600);
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const rafRef = useRef<number | null>(null);
  const onScroll = () => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (scrollRef.current) setScrollTop(scrollRef.current.scrollTop);
    });
  };
  useEffect(() => () => { if (rafRef.current !== null) cancelAnimationFrame(rafRef.current); }, []);

  const handleCherryPick = async (c: CommitNode) => {
    try {
      await api.gitCherryPick(repoPath, c.hash);
      addToast("success", `Cherry-pick 完成: ${c.shortHash}`);
      onRefresh();
    } catch (e) {
      addToast("error", `Cherry-pick 失败（可能存在冲突）: ${String(e)}`);
      onRefresh();
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs">
        <span className="flex items-center gap-1.5"><GitCommit className="w-3.5 h-3.5 text-[var(--accent)]" />可视化提交图（{commits.length} 条）</span>
        <button onClick={onRefresh} className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[var(--bg-hover)]"><RefreshCw className="w-3.5 h-3.5" />刷新</button>
      </div>
      <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-auto relative">
        {commits.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--fg-muted)]">暂无提交历史</div>
        ) : (
          <div className="relative" style={{ height: win.totalHeight }}>
            {win.windowHeight > 0 && (
              <svg width={svgW} height={win.windowHeight} style={{ top: win.offsetY }} className="absolute left-0 pointer-events-none overflow-hidden">
                {win.edges.map((e) => (
                  <path key={e.id} d={edgePathInWindow(e, win.offsetY)} fill="none" stroke={COLORS[e.colorIndex % COLORS.length]} strokeWidth={2} />
                ))}
                {win.nodes.map((n) => (
                  <circle key={n.hash} cx={colX(n.col)} cy={rowCenterY(n.row) - win.offsetY} r={4} fill={COLORS[n.colorIndex % COLORS.length]} />
                ))}
              </svg>
            )}
            {win.nodes.map((n) => {
              const c = byHash.get(n.hash)!;
              return (
                <div key={n.hash} style={{ top: n.row * ROW_H, height: ROW_H, paddingLeft: svgW + 8 }}
                  className="group absolute left-0 right-0 flex items-center gap-2 pr-3 text-xs hover:bg-[var(--bg-hover)] border-b border-[var(--border)]/20">
                  <button onClick={() => onSelectCommit(c)} className="flex-1 flex items-center gap-2 min-w-0 text-left">
                    {c.refs.slice(0, 3).map((r) => (
                      <span key={r} className="px-1.5 py-0 rounded-full text-[10px] bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/35 shrink-0">{r}</span>
                    ))}
                    <span className="truncate font-medium">{c.subject}</span>
                  </button>
                  <button onClick={() => handleCherryPick(c)} title="Cherry-pick 到当前分支"
                    className="opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[var(--bg-active)] hover:bg-[var(--accent)] hover:text-white shrink-0 transition-opacity">
                    <CopyPlus className="w-3 h-3" />Pick
                  </button>
                  <span className="font-mono text-[10px] text-[var(--fg-muted)] shrink-0">{c.shortHash}</span>
                  <span className="text-[11px] text-[var(--fg-muted)] w-24 truncate shrink-0">{c.author}</span>
                  <span className="text-[11px] text-[var(--fg-muted)] w-20 text-right truncate shrink-0">{c.date}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
