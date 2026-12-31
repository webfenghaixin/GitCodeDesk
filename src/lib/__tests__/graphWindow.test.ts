import { describe, expect, it } from "vitest";
import { computeCommitGraph } from "../commitGraph";
import { computeVisibleGraphWindow, edgePathInWindow, ROW_H } from "../graphWindow";

describe("computeVisibleGraphWindow", () => {
  const commits = Array.from({ length: 120 }, (_, i) => ({
    hash: `c${i}`,
    parents: i < 119 ? [`c${i + 1}`] : [],
    subject: `commit ${i}`,
    refs: [],
  }));
  // Add a long-spanning edge across the viewport.
  commits[0].parents.push("c100");
  const graph = computeCommitGraph(commits);

  it("clips nodes to overscan window and keeps spanning edges", () => {
    const win = computeVisibleGraphWindow(graph, 50 * ROW_H, 10 * ROW_H, 5);
    expect(win.startRow).toBe(45);
    expect(win.endRow).toBe(64);
    expect(win.offsetY).toBe(45 * ROW_H);
    expect(win.windowHeight).toBe(20 * ROW_H);
    expect(win.nodes.length).toBe(20);
    expect(win.edges.some((e) => e.id === "c0->c100")).toBe(true);
    const path = edgePathInWindow(win.edges.find((e) => e.id === "c0->c100")!, win.offsetY);
    expect(path).toContain("M ");
  });

  it("returns empty window for empty graph", () => {
    const win = computeVisibleGraphWindow({ nodes: [], edges: [], maxCol: 0 }, 0, 300);
    expect(win.windowHeight).toBe(0);
    expect(win.nodes).toEqual([]);
    expect(win.edges).toEqual([]);
  });
});
