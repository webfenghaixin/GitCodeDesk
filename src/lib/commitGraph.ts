// Adapted from Jarvis draft (flow-gitapp-dag-merge-001), audited + added maxCol.

export interface CommitInput {
  readonly hash: string;
  readonly parents: readonly string[];
  readonly subject: string;
  readonly refs: readonly string[];
}

export type EdgeKind = "straight" | "fork" | "merge";

export interface GraphPoint {
  readonly row: number;
  readonly col: number;
}

export interface GraphNode {
  readonly hash: string;
  readonly row: number;
  readonly col: number;
  readonly colorIndex: number;
  readonly subject: string;
  readonly refs: readonly string[];
}

export interface GraphEdge {
  readonly id: string;
  readonly fromHash: string;
  readonly toHash: string;
  readonly fromRow: number;
  readonly fromCol: number;
  readonly toRow: number;
  readonly toCol: number;
  readonly kind: EdgeKind;
  readonly colorIndex: number;
  readonly controlPoints: readonly [GraphPoint, GraphPoint] | null;
}

export interface CommitGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly maxCol: number;
}

export const COLOR_COUNT = 8;

function uniqueParents(parents: readonly string[], self: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parents) {
    if (p === self || seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
}

function smallestFree(occupied: ReadonlySet<number>): number {
  let col = 0;
  while (occupied.has(col)) col += 1;
  return col;
}

function curveControls(fr: number, fc: number, tr: number, tc: number): readonly [GraphPoint, GraphPoint] {
  const dy = tr - fr;
  return [
    { row: fr + dy * 0.35, col: fc },
    { row: fr + dy * 0.65, col: tc },
  ];
}

export function computeCommitGraph(commits: readonly CommitInput[]): CommitGraph {
  const rowByHash = new Map<string, number>();
  commits.forEach((c, row) => {
    if (!rowByHash.has(c.hash)) rowByHash.set(c.hash, row);
  });

  const childCount = new Map<string, number>();
  for (const c of commits) {
    for (const p of uniqueParents(c.parents, c.hash)) {
      if (rowByHash.has(p)) childCount.set(p, (childCount.get(p) ?? 0) + 1);
    }
  }

  const pending = new Map<string, number>();
  const occupied = new Set<number>();
  const nodeCol = new Map<string, number>();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const emitted = new Set<string>();
  let maxCol = 0;

  for (let row = 0; row < commits.length; row += 1) {
    const commit = commits[row];
    if (!commit || emitted.has(commit.hash)) continue;
    emitted.add(commit.hash);

    const planned = pending.get(commit.hash);
    const col = planned !== undefined ? planned : smallestFree(occupied);
    if (planned !== undefined) {
      pending.delete(commit.hash);
      occupied.delete(col);
    }
    if (col > maxCol) maxCol = col;
    nodeCol.set(commit.hash, col);
    const colorIndex = col % COLOR_COUNT;
    nodes.push({ hash: commit.hash, row, col, colorIndex, subject: commit.subject, refs: commit.refs });

    const parents = uniqueParents(commit.parents, commit.hash);
    let firstPresent = true;
    for (const parentHash of parents) {
      const parentRow = rowByHash.get(parentHash);
      if (parentRow === undefined || parentRow === row) continue;

      let parentCol: number;
      if (parentRow < row) {
        const existing = nodeCol.get(parentHash);
        if (existing === undefined) continue;
        parentCol = existing;
      } else {
        const plannedParent = pending.get(parentHash);
        if (plannedParent !== undefined) {
          parentCol = plannedParent;
        } else {
          parentCol = firstPresent && !occupied.has(col) ? col : smallestFree(occupied);
          pending.set(parentHash, parentCol);
          occupied.add(parentCol);
        }
      }
      if (parentCol > maxCol) maxCol = parentCol;
      const straight = parentCol === col;
      const kind: EdgeKind = straight
        ? "straight"
        : parents.length > 1
          ? "merge"
          : (childCount.get(parentHash) ?? 0) > 1
            ? "fork"
            : "fork";
      edges.push({
        id: `${commit.hash}->${parentHash}`,
        fromHash: commit.hash,
        toHash: parentHash,
        fromRow: row,
        fromCol: col,
        toRow: parentRow,
        toCol: parentCol,
        kind,
        colorIndex,
        controlPoints: straight ? null : curveControls(row, col, parentRow, parentCol),
      });
      firstPresent = false;
    }
  }
  return { nodes, edges, maxCol };
}
