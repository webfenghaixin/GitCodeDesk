import { useEffect, useMemo, useState } from "react";
import { Check, AlertTriangle } from "lucide-react";
import type { ConflictVersions } from "../types";
import { api } from "../lib/ipc";
import { parseConflictHunks, resolveAllConflictHunks, resolveConflictHunk, type ConflictChoice } from "../lib/conflictHunks";
import { useAppStore } from "../store/useAppStore";
import { DiffViewer } from "./DiffViewer";

interface Props {
  repoPath: string;
  filePath: string;
  theme: "dark" | "light";
  onResolved: () => void;
}

export function ConflictMergeView({ repoPath, filePath, theme, onResolved }: Props) {
  const [versions, setVersions] = useState<ConflictVersions | null>(null);
  const [text, setText] = useState("");
  const [showCompare, setShowCompare] = useState(false);
  const addToast = useAppStore((s) => s.addToast);

  useEffect(() => {
    api.gitConflictVersions(repoPath, filePath).then((v) => {
      setVersions(v);
      setText(v.working);
    }).catch((e) => addToast("error", `读取冲突版本失败: ${String(e)}`));
  }, [repoPath, filePath, addToast]);

  const hunks = useMemo(() => parseConflictHunks(text), [text]);

  const pickSideWhole = async (side: "ours" | "theirs") => {
    try { await api.gitResolveSide(repoPath, filePath, side); addToast("success", `已采用 ${side} 并暂存`); onResolved(); }
    catch (e) { addToast("error", `解决失败: ${String(e)}`); }
  };

  const applyHunk = (id: string, choice: ConflictChoice) => setText((prev) => resolveConflictHunk(prev, id, choice));

  const saveAndStage = async () => {
    try {
      await api.writeFile(repoPath, filePath, text);
      await api.gitStage(repoPath, [filePath]);
      addToast("success", `已保存并暂存 ${filePath}`);
      onResolved();
    } catch (e) { addToast("error", `保存/暂存失败: ${String(e)}`); }
  };

  if (!versions) return <div className="p-4 text-xs text-[var(--fg-muted)]">正在读取冲突三方内容...</div>;
  if (versions.isBinary) {
    return (
      <div className="p-6 text-xs flex flex-col items-center gap-3">
        <AlertTriangle className="w-8 h-8 text-[var(--git-conflict)]" />
        <p>二进制文件冲突：{filePath}（请选择保留哪一侧版本）</p>
        <div className="flex gap-2">
          <button onClick={() => pickSideWhole("ours")} className="px-3 py-1 rounded bg-blue-600 text-white">保留当前 (ours)</button>
          <button onClick={() => pickSideWhole("theirs")} className="px-3 py-1 rounded bg-emerald-600 text-white">保留传入 (theirs)</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs gap-2">
        <span className="truncate font-medium">冲突合并: {filePath}（剩余 {hunks.length} 处）</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={() => setShowCompare((v) => !v)} className="px-2 py-0.5 rounded border border-[var(--border)] hover:bg-[var(--bg-hover)]">{showCompare ? "回到块合并" : "对比 ours/theirs"}</button>
          <button onClick={() => setText((t) => resolveAllConflictHunks(t, "ours"))} className="px-2 py-0.5 rounded bg-blue-600/80 text-white">全部 ours</button>
          <button onClick={() => setText((t) => resolveAllConflictHunks(t, "theirs"))} className="px-2 py-0.5 rounded bg-emerald-600/80 text-white">全部 theirs</button>
          <button onClick={saveAndStage} disabled={hunks.length > 0} className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-[var(--accent)] text-white disabled:opacity-40"><Check className="w-3.5 h-3.5" />完成并暂存</button>
        </div>
      </div>
      {showCompare ? (
        <DiffViewer tabId={`conflict-cmp:${filePath}`} filePath={filePath} original={versions.ours} modified={versions.theirs} mode="side-by-side" theme={theme} onModeChange={() => {}} />
      ) : (
        <div className="flex-1 overflow-auto p-3 space-y-3 select-text">
          {hunks.length === 0 ? (
            <div className="p-4 text-center text-xs text-[var(--git-added)]">所有冲突标记已处理，点击右上角“完成并暂存”。</div>
          ) : hunks.map((h) => (
            <div key={h.id} className="rounded border border-[var(--border)] overflow-hidden text-xs">
              <div className="flex items-center justify-between px-2.5 py-1 bg-[var(--bg-header)] border-b border-[var(--border)]">
                <span className="font-mono text-[11px]">{h.id}</span>
                <div className="flex gap-1.5">
                  <button onClick={() => applyHunk(h.id, "ours")} className="px-2 py-0.5 rounded bg-blue-600 text-white">接受当前 (ours)</button>
                  <button onClick={() => applyHunk(h.id, "theirs")} className="px-2 py-0.5 rounded bg-emerald-600 text-white">接受传入 (theirs)</button>
                  <button onClick={() => applyHunk(h.id, "both")} className="px-2 py-0.5 rounded bg-purple-600 text-white">保留双方</button>
                </div>
              </div>
              <div className={`grid ${h.base !== null ? "grid-cols-3" : "grid-cols-2"} divide-x divide-[var(--border)] font-mono text-[12px]`}>
                <pre className="p-2 bg-blue-950/30 whitespace-pre-wrap overflow-x-auto"><div className="text-[10px] text-blue-400 mb-1">OURS</div>{h.ours || "(空)"}</pre>
                {h.base !== null && <pre className="p-2 bg-neutral-800/40 whitespace-pre-wrap overflow-x-auto"><div className="text-[10px] text-neutral-400 mb-1">BASE</div>{h.base || "(空)"}</pre>}
                <pre className="p-2 bg-emerald-950/30 whitespace-pre-wrap overflow-x-auto"><div className="text-[10px] text-emerald-400 mb-1">THEIRS</div>{h.theirs || "(空)"}</pre>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
