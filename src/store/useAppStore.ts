import { create } from "zustand";
import type { AppState, RepoGitData } from "./appStoreTypes";
import { addRecentFolderList, clampFontSize, loadFontSize, loadRecentFolders, loadTrustedPaths, makeWorkspace, saveFontSize, saveRecentFolders, saveTrustedPaths, upsertEditorTab } from "./workspaceHelpers";

const emptyGit = (): RepoGitData => ({
  status: null,
  branches: [],
  commits: [],
  stashes: [],
  loading: false,
});

const savedTheme = ((): "dark" | "light" => {
  try {
    return localStorage.getItem("gitcodedesk.theme") === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
})();

let nextToastId = 1;

export const useAppStore = create<AppState>((set, get) => ({
  theme: savedTheme,
  fontSize: loadFontSize(),
  workspaces: [],
  activeRepoId: null,
  gitByRepo: {},
  profiles: [],
  trustedPaths: loadTrustedPaths(),
  recentFolders: loadRecentFolders(),
  toasts: [],
  removeRecentFolder: (path) =>
    set((s) => {
      const next = s.recentFolders.filter((p) => p.toLowerCase() !== path.toLowerCase());
      saveRecentFolders(next);
      return { recentFolders: next };
    }),
  clearRecentFolders: () => {
    saveRecentFolders([]);
    set({ recentFolders: [] });
  },
  setTheme: (theme) => {
    document.documentElement.classList.toggle("light", theme === "light");
    document.documentElement.classList.toggle("dark", theme === "dark");
    try { localStorage.setItem("gitcodedesk.theme", theme); } catch { /* ignore */ }
    set({ theme });
  },
  setFontSize: (size) => {
    const next = clampFontSize(size);
    saveFontSize(next);
    // Base rem scales Tailwind text-xs / text-sm proportionally around default 14px -> 16px root.
    document.documentElement.style.fontSize = `${Math.round((next / 14) * 160) / 10}px`;
    document.body.style.fontSize = `${next}px`;
    set({ fontSize: next });
  },
  setProfiles: (profiles) => set({ profiles }),
  addToast: (kind, text) => {
    const id = nextToastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, kind, text }] }));
    setTimeout(() => get().removeToast(id), kind === "error" ? 6000 : 3200);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openWorkspace: (path) => {
    const nextRecent = addRecentFolderList(get().recentFolders, path);
    saveRecentFolders(nextRecent);
    const existing = get().workspaces.find((w) => w.path.toLowerCase() === path.toLowerCase());
    if (existing) {
      set({ activeRepoId: existing.id, recentFolders: nextRecent });
      return existing;
    }
    const ws = makeWorkspace(path, get().trustedPaths.has(path.toLowerCase()));
    set((s) => ({
      workspaces: [...s.workspaces, ws],
      activeRepoId: ws.id,
      recentFolders: nextRecent,
      gitByRepo: { ...s.gitByRepo, [ws.id]: emptyGit() },
    }));
    return ws;
  },
  closeWorkspace: (repoId) =>
    set((s) => {
      const workspaces = s.workspaces.filter((w) => w.id !== repoId);
      const activeRepoId = s.activeRepoId === repoId ? (workspaces[workspaces.length - 1]?.id ?? null) : s.activeRepoId;
      const gitByRepo = { ...s.gitByRepo };
      delete gitByRepo[repoId];
      return { workspaces, activeRepoId, gitByRepo };
    }),
  setActiveRepo: (repoId) => set({ activeRepoId: repoId }),
  trustWorkspace: (repoId) =>
    set((s) => {
      const ws = s.workspaces.find((w) => w.id === repoId);
      if (!ws) return s;
      const trustedPaths = new Set(s.trustedPaths);
      trustedPaths.add(ws.path.toLowerCase());
      saveTrustedPaths(trustedPaths);
      return {
        trustedPaths,
        workspaces: s.workspaces.map((w) => (w.id === repoId ? { ...w, trusted: true } : w)),
      };
    }),
  updateWorkspace: (repoId, patch) =>
    set((s) => ({ workspaces: s.workspaces.map((w) => (w.id === repoId ? { ...w, ...patch } : w)) })),
  openTab: (repoId, tab) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => (w.id === repoId ? { ...w, ...upsertEditorTab(w.openTabs, tab) } : w)),
    })),
  updateTab: (repoId, tabId, patch) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) =>
        w.id === repoId ? { ...w, openTabs: w.openTabs.map((t) => (t.id === tabId ? { ...t, ...patch } : t)) } : w,
      ),
    })),
  closeTab: (repoId, tabId) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => {
        if (w.id !== repoId) return w;
        const openTabs = w.openTabs.filter((t) => t.id !== tabId);
        const activeTabId = w.activeTabId === tabId ? (openTabs[openTabs.length - 1]?.id ?? null) : w.activeTabId;
        return { ...w, openTabs, activeTabId };
      }),
    })),
  setGitData: (repoId, patch) =>
    set((s) => ({
      gitByRepo: { ...s.gitByRepo, [repoId]: { ...(s.gitByRepo[repoId] ?? emptyGit()), ...patch } },
    })),
  addTerminalTab: (repoId, tab) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) =>
        w.id === repoId ? { ...w, terminalTabs: [...w.terminalTabs, tab], activeTerminalTabId: tab.id, terminalOpen: true } : w,
      ),
    })),
  updateTerminalTab: (repoId, termId, fn) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) =>
        w.id === repoId ? { ...w, terminalTabs: w.terminalTabs.map((t) => (t.id === termId ? fn(t) : t)) } : w,
      ),
    })),
  closeTerminalTab: (repoId, termId) =>
    set((s) => ({
      workspaces: s.workspaces.map((w) => {
        if (w.id !== repoId) return w;
        const terminalTabs = w.terminalTabs.filter((t) => t.id !== termId);
        const activeTerminalTabId =
          w.activeTerminalTabId === termId ? (terminalTabs[terminalTabs.length - 1]?.id ?? null) : w.activeTerminalTabId;
        return { ...w, terminalTabs, activeTerminalTabId };
      }),
    })),
}));
