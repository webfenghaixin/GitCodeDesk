// Adapted from Jarvis draft (flow-gcd-opt-graph-001), adjusted for {row,col} control points.
import type { CommitGraph, GraphEdge, GraphNode } from "./commitGraph";

export const ROW_H = 28;
export const COL_W = 16;
export const PAD_X = 12;
export const OVERSCAN = 10;

export interface VisibleGraphWindow {
  startRow: number;
  endRow: number;
  offsetY: number;
  windowHeight: number;
  totalHeight: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export function computeVisibleGraphWindow(
  graph: CommitGraph,
  scrollTop: number,
  viewportHeight: number,
  overscan = OVERSCAN,
): VisibleGraphWindow {
  const totalRows = graph.nodes.reduce((max, n) => Math.max(max, n.row + 1), 0);
  const totalHeight = totalRows * ROW_H;
  if (totalRows === 0 || viewportHeight <= 0) {
    return { startRow: 0, endRow: -1, offsetY: 0, windowHeight: 0, totalHeight, nodes: [], edges: [] };
  }
  const top = Math.min(Math.max(scrollTop, 0), Math.max(0, totalHeight - viewportHeight));
  const firstVisible = Math.floor(top / ROW_H);
  const lastVisible = Math.min(totalRows - 1, Math.max(firstVisible, Math.ceil((top + viewportHeight) / ROW_H) - 1));
  const startRow = Math.max(0, firstVisible - overscan);
  const endRow = Math.min(totalRows - 1, lastVisible + overscan);
  const offsetY = startRow * ROW_H;
  const windowHeight = (endRow - startRow + 1) * ROW_H;

  const nodes = graph.nodes.filter((n) => n.row >= startRow && n.row <= endRow);
  const edges = graph.edges.filter((e) => Math.max(e.fromRow, e.toRow) >= startRow && Math.min(e.fromRow, e.toRow) <= endRow);
  return { startRow, endRow, offsetY, windowHeight, totalHeight, nodes, edges };
}

export const colX = (col: number) => PAD_X + col * COL_W;
export const rowCenterY = (row: number) => row * ROW_H + ROW_H / 2;

export function edgePathInWindow(e: GraphEdge, offsetY: number): string {
  const x1 = colX(e.fromCol);
  const y1 = rowCenterY(e.fromRow) - offsetY;
  const x2 = colX(e.toCol);
  const y2 = rowCenterY(e.toRow) - offsetY;
  if (!e.controlPoints) return `M ${x1} ${y1} L ${x2} ${y2}`;
  const [c1, c2] = e.controlPoints;
  return `M ${x1} ${y1} C ${colX(c1.col)} ${rowCenterY(c1.row) - offsetY}, ${colX(c2.col)} ${rowCenterY(c2.row) - offsetY}, ${x2} ${y2}`;
}
