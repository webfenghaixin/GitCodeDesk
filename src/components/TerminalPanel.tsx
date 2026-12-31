import { Plus, Columns2, Rows2, X, Terminal as TermIcon } from "lucide-react";
import type { RepoWorkspace } from "../types/workspace";
import { useAppStore } from "../store/useAppStore";
import { makeTerminalTab } from "../store/workspaceHelpers";
import { api } from "../lib/ipc";
import { uid } from "../lib/path";
import { TerminalPaneView } from "./TerminalPaneView";

interface Props {
  workspace: RepoWorkspace;
  repoActive: boolean;
}

export function TerminalPanel({ workspace, repoActive }: Props) {
  const profiles = useAppStore((s) => s.profiles);
  const theme = useAppStore((s) => s.theme);
  const addTerminalTab = useAppStore((s) => s.addTerminalTab);
  const updateTerminalTab = useAppStore((s) => s.updateTerminalTab);
  const closeTerminalTab = useAppStore((s) => s.closeTerminalTab);
  const updateWorkspace = useAppStore((s) => s.updateWorkspace);
  const addToast = useAppStore((s) => s.addToast);

  const available = profiles.filter((p) => p.available);
  const activeTab = workspace.terminalTabs.find((t) => t.id === workspace.activeTerminalTabId) ?? null;

  const spawnTab = async (profileId: string) => {
    if (!workspace.trusted) { addToast("warn", "请先信任此仓库再启动终端"); return; }
    try {
      const prof = profiles.find((p) => p.id === profileId);
      const ptyId = await api.ptySpawn(workspace.id, workspace.path, profileId, 100, 24);
      addTerminalTab(workspace.id, makeTerminalTab(profileId as never, ptyId, prof?.label ?? profileId));
    } catch (e) { addToast("error", `启动终端失败: ${String(e)}`); }
  };

  const splitActive = async (dir: "horizontal" | "vertical") => {
    if (!activeTab || !workspace.trusted) return;
    if (activeTab.panes.length >= 4) { addToast("warn", "单个标签最多分 4 屏"); return; }
    try {
      const profId = activeTab.profileId;
      const prof = profiles.find((p) => p.id === profId);
      const ptyId = await api.ptySpawn(workspace.id, workspace.path, profId, 80, 20);
      const paneId = uid("pane");
      updateTerminalTab(workspace.id, activeTab.id, (t) => ({
        ...t,
        splitDirection: dir,
        activePaneId: paneId,
        panes: [...t.panes, { id: paneId, ptyId, profileId: profId, title: prof?.label ?? profId }],
      }));
    } catch (e) { addToast("error", `分屏失败: ${String(e)}`); }
  };

  const closeTab = (termId: string) => {
    const tab = workspace.terminalTabs.find((t) => t.id === termId);
    tab?.panes.forEach((p) => api.ptyKill(p.ptyId).catch(() => {}));
    closeTerminalTab(workspace.id, termId);
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-[var(--bg-panel)]">
      <div className="flex items-center justify-between px-2 py-1 border-b border-[var(--border)] bg-[var(--bg-sidebar)] text-xs gap-2">
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          <TermIcon className="w-3.5 h-3.5 shrink-0 text-[var(--fg-muted)] mr-1" />
          {workspace.terminalTabs.map((t) => (
            <div
              key={t.id}
              onClick={() => updateWorkspace(workspace.id, { activeTerminalTabId: t.id })}
              className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer shrink-0 ${
                t.id === workspace.activeTerminalTabId ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)] text-[var(--fg-muted)]"
              }`}
            >
              <span>{t.title}</span>
              <button onClick={(e) => { e.stopPropagation(); closeTab(t.id); }} className="opacity-60 hover:opacity-100">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {available.map((p) => (
            <button key={p.id} onClick={() => spawnTab(p.id)} className="flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-[var(--bg-hover)]" title={`新建 ${p.label}`}>
              <Plus className="w-3 h-3" /><span>{p.label}</span>
            </button>
          ))}
          <button onClick={() => splitActive("horizontal")} disabled={!activeTab} title="左右分屏" className="p-1 rounded hover:bg-[var(--bg-hover)] disabled:opacity-30"><Columns2 className="w-3.5 h-3.5" /></button>
          <button onClick={() => splitActive("vertical")} disabled={!activeTab} title="上下分屏" className="p-1 rounded hover:bg-[var(--bg-hover)] disabled:opacity-30"><Rows2 className="w-3.5 h-3.5" /></button>
        </div>
      </div>
      <div className="flex-1 min-h-0 relative">
        {workspace.terminalTabs.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[var(--fg-muted)]">
            {workspace.trusted ? "点击右上角 Shell 按钮新建终端标签" : "仓库未受信任，确认信任后可启动终端"}
          </div>
        ) : (
          workspace.terminalTabs.map((t) => {
            const visible = t.id === workspace.activeTerminalTabId;
            return (
              <div
                key={t.id}
                className={`absolute inset-0 flex gap-px bg-[var(--border)] ${
                  t.splitDirection === "vertical" ? "flex-col" : "flex-row"
                } ${visible ? "" : "invisible pointer-events-none"}`}
              >
                {t.panes.map((p) => (
                  <div key={p.id} className="flex-1 min-w-0 min-h-0 bg-[var(--bg-panel)]">
                    <TerminalPaneView
                      ptyId={p.ptyId}
                      active={repoActive && visible}
                      theme={theme}
                      onFocus={() => updateTerminalTab(workspace.id, t.id, (cur) => ({ ...cur, activePaneId: p.id }))}
                    />
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
