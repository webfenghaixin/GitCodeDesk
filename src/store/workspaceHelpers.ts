import type { OpenEditorTab, RepoWorkspace, ShellProfile, TerminalTab } from "../types/workspace";
import { basename, uid } from "../lib/path";

const TRUST_KEY = "gitcodedesk.trustedPaths.v1";
const FILTER_KEY = "gitcodedesk.repoFilter.v1";

export interface SavedRepoFilter {
  hidden: string[];
  selectedGitPath: string | null;
}

export function loadRepoFilter(rootPath: string): SavedRepoFilter {
  try {
    const raw = localStorage.getItem(FILTER_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, SavedRepoFilter>) : {};
    return all[rootPath.toLowerCase()] ?? { hidden: [], selectedGitPath: null };
  } catch {
    return { hidden: [], selectedGitPath: null };
  }
}

export function saveRepoFilter(rootPath: string, filter: SavedRepoFilter): void {
  try {
    const raw = localStorage.getItem(FILTER_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, SavedRepoFilter>) : {};
    all[rootPath.toLowerCase()] = filter;
    localStorage.setItem(FILTER_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export function loadTrustedPaths(): Set<string> {
  try {
    const raw = localStorage.getItem(TRUST_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function saveTrustedPaths(paths: Set<string>): void {
  try {
    localStorage.setItem(TRUST_KEY, JSON.stringify([...paths]));
  } catch {
    // ignore storage errors
  }
}

export function makeWorkspace(path: string, trusted: boolean): RepoWorkspace {
  const saved = loadRepoFilter(path);
  return {
    id: uid("repo"),
    name: basename(path) || path,
    path,
    trusted,
    sidebarTab: "git",
    gitSubTab: "changes",
    openTabs: [],
    activeTabId: null,
    terminalTabs: [],
    activeTerminalTabId: null,
    terminalOpen: true,
    discoveredRepos: [],
    hiddenRepoPaths: saved.hidden,
    selectedGitPath: saved.selectedGitPath,
  };
}

export function makeTerminalTab(
  profileId: ShellProfile["id"],
  ptyId: string,
  label: string,
): TerminalTab {
  const paneId = uid("pane");
  return {
    id: uid("term"),
    title: label,
    profileId,
    splitDirection: "horizontal",
    activePaneId: paneId,
    panes: [{ id: paneId, ptyId, profileId, title: label }],
  };
}

export function upsertEditorTab(
  tabs: OpenEditorTab[],
  incoming: OpenEditorTab,
): { openTabs: OpenEditorTab[]; activeTabId: string } {
  const existing = tabs.find((t) => t.id === incoming.id);
  if (existing) {
    const merged = tabs.map((t) => (t.id === incoming.id ? { ...t, ...incoming } : t));
    return { openTabs: merged, activeTabId: incoming.id };
  }
  return { openTabs: [...tabs, incoming], activeTabId: incoming.id };
}

const RECENT_KEY = "gitcodedesk.recentFolders.v1";
const MAX_RECENT = 15;

export function loadRecentFolders(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === "string" && p.length > 0) : [];
  } catch {
    return [];
  }
}

export function saveRecentFolders(list: string[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)));
  } catch {
    // ignore storage errors
  }
}

export function addRecentFolderList(current: string[], path: string): string[] {
  const norm = path.toLowerCase();
  return [path, ...current.filter((p) => p.toLowerCase() !== norm)].slice(0, MAX_RECENT);
}

const FONT_SIZE_KEY = "gitcodedesk.fontSize.v1";
export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 22;
export const DEFAULT_FONT_SIZE = 15;

export function clampFontSize(size: number): number {
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(size)));
}

export function loadFontSize(): number {
  try {
    const raw = Number(localStorage.getItem(FONT_SIZE_KEY));
    return Number.isFinite(raw) && raw > 0 ? clampFontSize(raw) : DEFAULT_FONT_SIZE;
  } catch {
    return DEFAULT_FONT_SIZE;
  }
}

export function saveFontSize(size: number): void {
  try {
    localStorage.setItem(FONT_SIZE_KEY, String(clampFontSize(size)));
  } catch {
    // ignore storage errors
  }
}
