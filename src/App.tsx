import { useEffect, useState } from "react";
import { FolderOpen, GitBranch, ShieldAlert, Sun, Moon, Terminal, X, Plus, History, Trash2 } from "lucide-react";
import { useAppStore } from "./store/useAppStore";
import { DEFAULT_FONT_SIZE, MAX_FONT_SIZE, MIN_FONT_SIZE } from "./store/workspaceHelpers";
import { api } from "./lib/ipc";
import { basename } from "./lib/path";
import { WorkspaceView } from "./components/WorkspaceView";
import { ToastBar } from "./components/ToastBar";
import { WindowControls } from "./components/WindowControls";
import { getCurrentWindow } from "@tauri-apps/api/window";

export default function App() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const fontSize = useAppStore((s) => s.fontSize);
  const setFontSize = useAppStore((s) => s.setFontSize);
  const workspaces = useAppStore((s) => s.workspaces);
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const setActiveRepo = useAppStore((s) => s.setActiveRepo);
  const openWorkspace = useAppStore((s) => s.openWorkspace);
  const closeWorkspace = useAppStore((s) => s.closeWorkspace);
  const trustWorkspace = useAppStore((s) => s.trustWorkspace);
  const updateWorkspace = useAppStore((s) => s.updateWorkspace);
  const setProfiles = useAppStore((s) => s.setProfiles);
  const recentFolders = useAppStore((s) => s.recentFolders);
  const removeRecentFolder = useAppStore((s) => s.removeRecentFolder);
  const clearRecentFolders = useAppStore((s) => s.clearRecentFolders);
  const addToast = useAppStore((s) => s.addToast);
  const [ready, setReady] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);

  useEffect(() => {
    setTheme(theme);
    setFontSize(fontSize);
    const latest = useAppStore.getState().recentFolders[0];
    let openedId: string | null = null;
    let openedPath: string | null = null;
    if (latest && useAppStore.getState().workspaces.length === 0) {
      const ws = openWorkspace(latest);
      openedId = ws.id;
      openedPath = ws.path;
    }
    setReady(true);
    // Reveal window only after the first painted dark/light frame so Windows never flashes white.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        getCurrentWindow().show().catch(() => {});
      });
    });
    // Defer non-visual probes & watcher registration past first paint.
    const t = window.setTimeout(() => {
      api.shellProfiles().then(setProfiles).catch(() => {});
      if (openedId && openedPath) api.watchStart(openedId, openedPath).catch(() => {});
    }, 60);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        setFontSize(useAppStore.getState().fontSize + 1);
      } else if (e.key === "-") {
        e.preventDefault();
        setFontSize(useAppStore.getState().fontSize - 1);
      } else if (e.key === "0") {
        e.preventDefault();
        setFontSize(DEFAULT_FONT_SIZE);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setFontSize]);

  useEffect(() => {
    api.watchSetActive(activeRepoId).catch(() => {});
    api.ptySetActiveRepo(activeRepoId).catch(() => {});
  }, [activeRepoId]);

  const openPath = (path: string) => {
    const ws = openWorkspace(path);
    api.watchStart(ws.id, ws.path).catch(() => {});
    setRecentOpen(false);
  };

  const handleOpenFolder = async () => {
    try {
      const selected = await api.pickFolder();
      if (typeof selected === "string" && selected) openPath(selected);
    } catch (e) {
      addToast("error", `打开目录失败: ${String(e)}`);
    }
  };

  const handleCloseRepo = (id: string) => {
    const ws = workspaces.find((w) => w.id === id);
    ws?.terminalTabs.forEach((t) => t.panes.forEach((p) => api.ptyKill(p.ptyId).catch(() => {})));
    api.watchStop(id).catch(() => {});
    closeWorkspace(id);
  };

  const activeWs = workspaces.find((w) => w.id === activeRepoId) ?? null;

  return (
    <div className="h-screen w-screen flex flex-col bg-[var(--bg-base)] text-[var(--fg-base)] border border-[var(--border-strong)] overflow-hidden">
      <header
        data-tauri-drag-region
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          getCurrentWindow().toggleMaximize().catch(() => {});
        }}
        className="h-11 shrink-0 flex items-center justify-between px-3 apple-glass border-b border-[var(--border)] gap-2 relative z-30"
      >
        <div data-tauri-drag-region className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1">
          <WindowControls />
          <div data-tauri-drag-region className="flex items-center gap-1.5 px-2 font-semibold text-xs shrink-0 tracking-tight text-[var(--fg-base)]">
            <GitBranch className="w-4 h-4 text-[var(--accent)] pointer-events-none" /><span data-tauri-drag-region>GitCodeDesk</span>
          </div>
          {workspaces.map((w) => (
            <div key={w.id} onClick={() => setActiveRepo(w.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs cursor-pointer shrink-0 transition-colors ${
                w.id === activeRepoId ? "bg-[var(--bg-active)] text-[var(--accent)] font-medium border border-[var(--accent)]/30" : "hover:bg-[var(--bg-hover)] text-[var(--fg-muted)]"
              }`}>
              <span className="max-w-40 truncate">{w.name}</span>
              <button onClick={(e) => { e.stopPropagation(); handleCloseRepo(w.id); }} className="opacity-55 hover:opacity-100"><X className="w-3 h-3" /></button>
            </div>
          ))}
          <button onClick={handleOpenFolder} title="打开仓库文件夹" className="p-1.5 rounded-full hover:bg-[var(--bg-hover)] shrink-0 transition-colors"><Plus className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative shrink-0">
            <button onClick={() => setRecentOpen((v) => !v)} title="最近打开的文件夹" className={`p-1.5 rounded-full transition-colors ${recentOpen ? "bg-[var(--bg-active)] text-[var(--accent)]" : "hover:bg-[var(--bg-hover)]"}`}><History className="w-3.5 h-3.5" /></button>
            {recentOpen && (
              <div onMouseLeave={() => setRecentOpen(false)} className="absolute top-9 right-0 z-50 w-80 max-h-80 overflow-auto rounded-2xl apple-popover p-1 text-xs">
                <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-[var(--border)] text-[11px] text-[var(--fg-muted)]">
                  <span>最近打开 ({recentFolders.length})</span>
                  {recentFolders.length > 0 && <button onClick={clearRecentFolders} className="hover:text-[var(--git-deleted)]">清空</button>}
                </div>
                {recentFolders.length === 0 ? (
                  <div className="px-3 py-3 text-center text-[var(--fg-muted)]">暂无历史记录</div>
                ) : recentFolders.map((p) => (
                  <div key={p} className="group flex items-center gap-1 px-2.5 py-1.5 hover:bg-[var(--bg-hover)]">
                    <button onClick={() => openPath(p)} className="flex-1 min-w-0 text-left">
                      <div className="font-medium truncate">{basename(p)}</div>
                      <div className="text-[10px] text-[var(--fg-muted)] truncate">{p}</div>
                    </button>
                    <button onClick={() => removeRecentFolder(p)} title="移除记录" className="opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5"><Trash2 className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center rounded-full border border-[var(--border)] bg-[var(--bg-input)] overflow-hidden text-[11px] shrink-0" title="字体大小（Ctrl+- / Ctrl+= / Ctrl+0）">
            <button onClick={() => setFontSize(fontSize - 1)} disabled={fontSize <= MIN_FONT_SIZE} className="px-2 py-0.5 hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors">A-</button>
            <button onClick={() => setFontSize(DEFAULT_FONT_SIZE)} className="px-2 py-0.5 border-x border-[var(--border)] hover:bg-[var(--bg-hover)] font-mono transition-colors">{fontSize}</button>
            <button onClick={() => setFontSize(fontSize + 1)} disabled={fontSize >= MAX_FONT_SIZE} className="px-2 py-0.5 hover:bg-[var(--bg-hover)] disabled:opacity-30 transition-colors">A+</button>
          </div>
          {activeWs && (
            <button onClick={() => updateWorkspace(activeWs.id, { terminalOpen: !activeWs.terminalOpen })}
              title="显示/隐藏终端" className={`p-1.5 rounded-full transition-colors ${activeWs.terminalOpen ? "bg-[var(--bg-active)] text-[var(--accent)]" : "hover:bg-[var(--bg-hover)]"}`}>
              <Terminal className="w-3.5 h-3.5" />
            </button>
          )}
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} title="切换主题" className="p-1.5 rounded-full hover:bg-[var(--bg-hover)] transition-colors">
            {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>
      {activeWs && !activeWs.trusted && (
        <div className="flex items-center justify-between px-3 py-1.5 bg-amber-900/40 border-b border-amber-500/40 text-xs shrink-0">
          <span className="flex items-center gap-1.5"><ShieldAlert className="w-4 h-4 text-amber-400" />未信任仓库 <b>{activeWs.path}</b>：终端已禁用，确认信任后可启动 Shell。</span>
          <button onClick={() => trustWorkspace(activeWs.id)} className="px-2.5 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white">信任此仓库</button>
        </div>
      )}
      <main className="flex-1 min-h-0 relative">
        {!ready || workspaces.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-5 text-[var(--fg-muted)] p-8">
            <div className="w-16 h-16 rounded-2xl bg-[var(--accent)]/12 border border-[var(--accent)]/25 flex items-center justify-center">
              <FolderOpen className="w-8 h-8 text-[var(--accent)]" />
            </div>
            <div className="text-center space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-[var(--fg-base)]">GitCodeDesk</h1>
              <p className="text-sm">轻量级 Git 管理、代码预览与终端工作台</p>
            </div>
            <button onClick={handleOpenFolder} className="px-5 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium shadow-md transition-colors">
              打开项目文件夹
            </button>
            {recentFolders.length > 0 && (
              <div className="w-full max-w-md mt-2 rounded-2xl border border-[var(--border)] bg-[var(--bg-sidebar)] overflow-hidden text-xs">
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border)] text-[11px]">
                  <span className="flex items-center gap-1"><History className="w-3.5 h-3.5" />最近打开</span>
                  <button onClick={clearRecentFolders} className="hover:text-[var(--git-deleted)]">清空历史</button>
                </div>
                <div className="max-h-56 overflow-auto divide-y divide-[var(--border)]/40">
                  {recentFolders.map((p) => (
                    <div key={p} className="group flex items-center gap-2 px-3 py-2 hover:bg-[var(--bg-hover)]">
                      <button onClick={() => openPath(p)} className="flex-1 min-w-0 text-left">
                        <div className="font-medium text-[var(--fg-base)] truncate">{basename(p)}</div>
                        <div className="text-[10px] truncate">{p}</div>
                      </button>
                      <button onClick={() => removeRecentFolder(p)} title="移除记录" className="opacity-0 group-hover:opacity-70 hover:!opacity-100 p-1"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          workspaces.map((w) => (
            <div key={w.id} className={`absolute inset-0 ${w.id === activeRepoId ? "" : "invisible pointer-events-none"}`}>
              <WorkspaceView workspace={w} active={w.id === activeRepoId} />
            </div>
          ))
        )}
      </main>
      <ToastBar />
    </div>
  );
}
