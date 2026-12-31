import type { GitFileStatus } from "../types";

export interface GitTreeFolder {
  kind: "folder";
  key: string;
  label: string;
  children: GitTreeNode[];
}

export interface GitTreeFile {
  kind: "file";
  key: string;
  label: string;
  file: GitFileStatus;
}

export type GitTreeNode = GitTreeFolder | GitTreeFile;

interface RawDir {
  folders: Map<string, RawDir>;
  files: GitFileStatus[];
}

function makeRaw(): RawDir {
  return { folders: new Map(), files: [] };
}

function compress(name: string, dir: RawDir, prefix: string): GitTreeFolder {
  let label = name;
  let cur = dir;
  let key = prefix;
  // Compact single-child folder chains (e.g. src/components) like VS Code.
  while (cur.files.length === 0 && cur.folders.size === 1) {
    const [childName, childDir] = [...cur.folders.entries()][0];
    label = `${label}/${childName}`;
    key = `${key}/${childName}`;
    cur = childDir;
  }
  const children: GitTreeNode[] = [];
  const subFolders = [...cur.folders.entries()].sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
  for (const [subName, subDir] of subFolders) {
    children.push(compress(subName, subDir, `${key}/${subName}`));
  }
  const sortedFiles = [...cur.files].sort((a, b) => a.path.toLowerCase().localeCompare(b.path.toLowerCase()));
  for (const f of sortedFiles) {
    const parts = f.path.replace(/\\/g, "/").split("/");
    children.push({ kind: "file", key: f.path, label: parts[parts.length - 1], file: f });
  }
  return { kind: "folder", key, label, children };
}

export function buildGitFileTree(files: readonly GitFileStatus[]): GitTreeNode[] {
  const root = makeRaw();
  for (const f of files) {
    const parts = f.path.replace(/\\/g, "/").split("/").filter(Boolean);
    if (parts.length <= 1) {
      root.files.push(f);
      continue;
    }
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      let next = cur.folders.get(seg);
      if (!next) {
        next = makeRaw();
        cur.folders.set(seg, next);
      }
      cur = next;
    }
    cur.files.push(f);
  }
  const out: GitTreeNode[] = [];
  const topFolders = [...root.folders.entries()].sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()));
  for (const [name, dir] of topFolders) out.push(compress(name, dir, name));
  const topFiles = [...root.files].sort((a, b) => a.path.toLowerCase().localeCompare(b.path.toLowerCase()));
  for (const f of topFiles) out.push({ kind: "file", key: f.path, label: f.path, file: f });
  return out;
}
