import { describe, expect, it } from "vitest";
import type { GitFileStatus } from "../../types";
import { buildGitFileTree } from "../gitFileTree";

const mk = (path: string): GitFileStatus => ({
  path,
  xy: "M ",
  staged: true,
  unstaged: false,
  kind: "modified",
});

describe("buildGitFileTree", () => {
  it("compacts single-child folder chains and sorts folders before files", () => {
    const tree = buildGitFileTree([
      mk("README.md"),
      mk("src/components/ui/Button.tsx"),
      mk("src/components/ui/Input.tsx"),
    ]);
    expect(tree).toHaveLength(2);
    expect(tree[0].kind).toBe("folder");
    expect(tree[0].label).toBe("src/components/ui");
    if (tree[0].kind === "folder") {
      expect(tree[0].children.map((c) => c.label)).toEqual(["Button.tsx", "Input.tsx"]);
    }
    expect(tree[1]).toMatchObject({ kind: "file", label: "README.md" });
  });

  it("handles empty list cleanly", () => {
    expect(buildGitFileTree([])).toEqual([]);
  });
});
