import { describe, expect, it } from "vitest";
import { computeCommitGraph } from "../commitGraph";

describe("computeCommitGraph", () => {
  it("lays out multi-parent merge commit cleanly", () => {
    const g = computeCommitGraph([
      { hash: "M", parents: ["A", "B"], subject: "merge", refs: ["HEAD -> main"] },
      { hash: "A", parents: [], subject: "base A", refs: [] },
      { hash: "B", parents: [], subject: "branch B", refs: [] },
    ]);
    expect(g.nodes.map((n) => [n.hash, n.row, n.col])).toEqual([
      ["M", 0, 0],
      ["A", 1, 0],
      ["B", 2, 1],
    ]);
    expect(g.maxCol).toBe(1);
    const eA = g.edges.find((e) => e.id === "M->A")!;
    const eB = g.edges.find((e) => e.id === "M->B")!;
    expect(eA.kind).toBe("straight");
    expect(eA.controlPoints).toBeNull();
    expect(eB.kind).toBe("merge");
    expect(eB.controlPoints).not.toBeNull();
  });

  it("handles multiple root commits without edges or lane leak", () => {
    const g = computeCommitGraph([
      { hash: "R1", parents: [], subject: "root 1", refs: [] },
      { hash: "R2", parents: [], subject: "root 2", refs: [] },
    ]);
    expect(g.edges).toEqual([]);
    expect(g.nodes.map((n) => n.col)).toEqual([0, 0]);
    expect(g).toEqual(
      computeCommitGraph([
        { hash: "R1", parents: [], subject: "root 1", refs: [] },
        { hash: "R2", parents: [], subject: "root 2", refs: [] },
      ]),
    );
  });

  it("ignores missing parents (shallow clone / pagination)", () => {
    const g = computeCommitGraph([
      { hash: "C", parents: ["missing"], subject: "cut", refs: [] },
      { hash: "D", parents: [], subject: "other", refs: [] },
    ]);
    expect(g.edges).toEqual([]);
    expect(g.nodes.map((n) => [n.hash, n.col])).toEqual([
      ["C", 0],
      ["D", 0],
    ]);
  });
});
