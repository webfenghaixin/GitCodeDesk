import type { CommitNode, GitBranch, GitStatus, StashEntry } from "../types";
import type { OpenEditorTab, RepoWorkspace, ShellProfile, TerminalTab } from "../types/workspace";

export interface ToastMsg {
  id: number;
  kind: "info" | "success" | "error" | "warn";
  text: string;
}

export interface RepoGitData {
  status: GitStatus | null;
  branches: GitBranch[];
  commits: CommitNode[];
  stashes: StashEntry[];
  loading: boolean;
}

export interface AppState {
  theme: "dark" | "light";
  fontSize: number;
  workspaces: RepoWorkspace[];
  activeRepoId: string | null;
  gitByRepo: Record<string, RepoGitData>;
  profiles: ShellProfile[];
  trustedPaths: Set<string>;
  recentFolders: string[];
  toasts: ToastMsg[];
  removeRecentFolder: (path: string) => void;
  clearRecentFolders: () => void;
  setTheme: (theme: "dark" | "light") => void;
  setFontSize: (size: number) => void;
  setProfiles: (profiles: ShellProfile[]) => void;
  addToast: (kind: ToastMsg["kind"], text: string) => void;
  removeToast: (id: number) => void;
  openWorkspace: (path: string) => RepoWorkspace;
  closeWorkspace: (repoId: string) => void;
  setActiveRepo: (repoId: string) => void;
  trustWorkspace: (repoId: string) => void;
  updateWorkspace: (repoId: string, patch: Partial<RepoWorkspace>) => void;
  openTab: (repoId: string, tab: OpenEditorTab) => void;
  updateTab: (repoId: string, tabId: string, patch: Partial<OpenEditorTab>) => void;
  closeTab: (repoId: string, tabId: string) => void;
  setGitData: (repoId: string, patch: Partial<RepoGitData>) => void;
  addTerminalTab: (repoId: string, tab: TerminalTab) => void;
  updateTerminalTab: (repoId: string, termId: string, fn: (t: TerminalTab) => TerminalTab) => void;
  closeTerminalTab: (repoId: string, termId: string) => void;
}
