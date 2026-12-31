export interface ShellProfile {
  id: "powershell" | "cmd" | "git-bash" | "wsl";
  label: string;
  command: string;
  args: string[];
  available: boolean;
  pathStyle: "windows" | "posix-git" | "wsl";
}

export interface TerminalTab {
  id: string;
  title: string;
  profileId: ShellProfile["id"];
  panes: TerminalPane[];
  splitDirection: "horizontal" | "vertical";
  activePaneId: string;
}

export interface TerminalPane {
  id: string;
  ptyId: string;
  profileId: ShellProfile["id"];
  title: string;
  exited?: boolean;
  exitCode?: number;
}

export interface OpenEditorTab {
  id: string;
  kind: "file" | "diff" | "conflict" | "graph";
  title: string;
  path?: string;
  gitRoot?: string;
  staged?: boolean;
  commitHash?: string;
  content?: string;
  savedContent?: string;
  dirty?: boolean;
  externalChanged?: boolean;
  diffOriginal?: string;
  diffModified?: string;
  diffMode?: "side-by-side" | "inline";
  isBinary?: boolean;
  isTruncated?: boolean;
}

export interface RepoWorkspace {
  id: string;
  name: string;
  path: string;
  trusted: boolean;
  sidebarTab: "files" | "git";
  gitSubTab: "changes" | "graph" | "stash" | "branches";
  openTabs: OpenEditorTab[];
  activeTabId: string | null;
  terminalTabs: TerminalTab[];
  activeTerminalTabId: string | null;
  terminalOpen: boolean;
  discoveredRepos: import("./index").DiscoveredRepo[];
  hiddenRepoPaths: string[];
  selectedGitPath: string | null;
}
