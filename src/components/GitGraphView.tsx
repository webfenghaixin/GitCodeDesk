import { useMemo } from "react";
import { GitCommit, RefreshCw, CopyPlus } from "lucide-react";
import type { CommitNode } from "../types";
import { computeCommitGraph } from "../lib/commitGraph";
import { api } from "../lib/ipc";
import { useAppStore } from "../store/useAppStore";

interface Props {
  repoPath: string;
  commits: CommitNode[];
  onSelectCommit: (c: CommitNode) => void;
  onRefresh: () => void;
}

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#f97316", "#84cc16"];
const ROW_H = 28;
const COL_W = 16;
const PAD_X = 12;

export function GitGraphView({ repoPath, commits, onSelectCommit, onRefresh }: Props) {
  const addToast = useAppStore((s) => s.addToast);
  const graph = useMemo(() => computeCommitGraph(commits), [commits]);
  const byHash = useMemo(() => new Map(commits.map((c) => [c.hash, c])), [commits]);
  const svgW = Math.max(48, (graph.maxCol + 1) * COL_W + PAD_X * 2);
  const svgH = Math.max(ROW_H, commits.length * ROW_H);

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
        <button onClick={onRefresh} className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[var(--bg-hover)]"><RefreshCw className="w-3.5 h-3.5" />刷新</button>
      </div>
      <div className="flex-1 overflow-auto relative">
        {commits.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--fg-muted)]">暂无提交历史</div>
        ) : (
          <div className="relative" style={{ height: svgH }}>
            <svg width={svgW} height={svgH} className="absolute left-0 top-0 pointer-events-none">
              {graph.edges.map((e) => {
                const x1 = PAD_X + e.fromCol * COL_W;
                const y1 = e.fromRow * ROW_H + ROW_H / 2;
                const x2 = PAD_X + e.toCol * COL_W;
                const y2 = e.toRow * ROW_H + ROW_H / 2;
                const stroke = COLORS[e.colorIndex % COLORS.length];
                if (!e.controlPoints) {
                  return <line key={e.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={2} />;
                }
                const [c1, c2] = e.controlPoints;
                const d = `M ${x1} ${y1} C ${PAD_X + c1.col * COL_W} ${c1.row * ROW_H + ROW_H / 2}, ${PAD_X + c2.col * COL_W} ${c2.row * ROW_H + ROW_H / 2}, ${x2} ${y2}`;
                return <path key={e.id} d={d} fill="none" stroke={stroke} strokeWidth={2} />;
              })}
              {graph.nodes.map((n) => (
                <circle key={n.hash} cx={PAD_X + n.col * COL_W} cy={n.row * ROW_H + ROW_H / 2} r={4} fill={COLORS[n.colorIndex % COLORS.length]} />
              ))}
            </svg>
            {graph.nodes.map((n) => {
              const c = byHash.get(n.hash)!;
              return (
                <div key={n.hash} style={{ top: n.row * ROW_H, height: ROW_H, paddingLeft: svgW + 8 }}
                  className="group absolute left-0 right-0 flex items-center gap-2 pr-3 text-xs hover:bg-[var(--bg-hover)] border-b border-[var(--border)]/20">
                  <button onClick={() => onSelectCommit(c)} className="flex-1 flex items-center gap-2 min-w-0 text-left">
                    {c.refs.slice(0, 3).map((r) => (
                      <span key={r} className="px-1.5 py-0 rounded text-[10px] bg-[var(--accent)]/20 text-[var(--accent)] border border-[var(--accent)]/40 shrink-0">{r}</span>
                    ))}
                    <span className="truncate font-medium">{c.subject}</span>
                  </button>
                  <button onClick={() => handleCherryPick(c)} title="Cherry-pick 到当前分支"
                    className="hidden group-hover:flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--bg-active)] hover:bg-[var(--accent)] hover:text-white shrink-0">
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
