// Adapted from Jarvis draft (flow-gitapp-dag-merge-001), audited + added resolveAllConflictHunks.

export type ConflictChoice = "ours" | "theirs" | "both";
type LineEnding = "\n" | "\r\n" | "";

interface RawLine {
  readonly content: string;
  readonly eol: LineEnding;
  readonly start: number;
  readonly end: number;
}

export interface ConflictHunk {
  readonly id: string;
  readonly start: number;
  readonly end: number;
  readonly ours: string;
  readonly base: string | null;
  readonly theirs: string;
  readonly eol: "\n" | "\r\n";
}

const START_MARKER = /^<{7}(?: .*)?$/;
const BASE_MARKER = /^\|{7}(?: .*)?$/;
const SEP_MARKER = /^={7}$/;
const END_MARKER = /^>{7}(?: .*)?$/;

function splitLines(text: string): RawLine[] {
  const lines: RawLine[] = [];
  let i = 0;
  while (i < text.length) {
    const start = i;
    while (i < text.length && text[i] !== "\n" && !(text[i] === "\r" && text[i + 1] === "\n")) {
      i += 1;
    }
    const content = text.slice(start, i);
    let eol: LineEnding = "";
    if (text[i] === "\r" && text[i + 1] === "\n") { eol = "\r\n"; i += 2; }
    else if (text[i] === "\n") { eol = "\n"; i += 1; }
    lines.push({ content, eol, start, end: i });
  }
  return lines;
}

function sliceLines(text: string, lines: readonly RawLine[], from: number, to: number): string {
  if (from >= to) return "";
  const first = lines[from];
  const last = lines[to - 1];
  return first && last ? text.slice(first.start, last.end) : "";
}

export function parseConflictHunks(text: string): ConflictHunk[] {
  const lines = splitLines(text);
  const hunks: ConflictHunk[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line || !START_MARKER.test(line.content)) { i += 1; continue; }
    const startLine = i;
    let j = i + 1;
    while (j < lines.length && !BASE_MARKER.test(lines[j].content) && !SEP_MARKER.test(lines[j].content)) j += 1;
    if (j >= lines.length) { i = startLine + 1; continue; }

    const oursEnd = j;
    let base: string | null = null;
    if (BASE_MARKER.test(lines[j].content)) {
      const baseStart = j + 1;
      j = baseStart;
      while (j < lines.length && !SEP_MARKER.test(lines[j].content)) j += 1;
      if (j >= lines.length) { i = startLine + 1; continue; }
      base = sliceLines(text, lines, baseStart, j);
    }
    if (!SEP_MARKER.test(lines[j].content)) { i = startLine + 1; continue; }

    const theirsStart = j + 1;
    j = theirsStart;
    while (j < lines.length && !END_MARKER.test(lines[j].content)) j += 1;
    if (j >= lines.length) { i = startLine + 1; continue; }

    const endLine = j;
    hunks.push({
      id: `hunk-${hunks.length}`,
      start: lines[startLine].start,
      end: lines[endLine].end,
      ours: sliceLines(text, lines, startLine + 1, oursEnd),
      base,
      theirs: sliceLines(text, lines, theirsStart, endLine),
      eol: lines[startLine].eol === "\r\n" ? "\r\n" : "\n",
    });
    i = endLine + 1;
  }
  return hunks;
}

export function resolveConflictHunk(text: string, hunkId: string, choice: ConflictChoice): string {
  const hunk = parseConflictHunks(text).find((h) => h.id === hunkId);
  if (!hunk) return text;
  let rep: string;
  if (choice === "ours") rep = hunk.ours;
  else if (choice === "theirs") rep = hunk.theirs;
  else {
    const needsEol = hunk.ours.length > 0 && hunk.theirs.length > 0 && !hunk.ours.endsWith("\n") && !hunk.ours.endsWith("\r");
    rep = needsEol ? hunk.ours + hunk.eol + hunk.theirs : hunk.ours + hunk.theirs;
  }
  return text.slice(0, hunk.start) + rep + text.slice(hunk.end);
}

export function resolveAllConflictHunks(text: string, choice: ConflictChoice): string {
  let cur = text;
  for (let guard = 0; guard < 500; guard += 1) {
    const hunks = parseConflictHunks(cur);
    if (hunks.length === 0) break;
    cur = resolveConflictHunk(cur, hunks[0].id, choice);
  }
  return cur;
}
