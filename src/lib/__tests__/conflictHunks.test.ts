import { describe, expect, it } from "vitest";
import { parseConflictHunks, resolveAllConflictHunks, resolveConflictHunk } from "../conflictHunks";

describe("conflictHunks", () => {
  it("handles standard LF conflict with empty ours", () => {
    const raw = "<<<<<<< HEAD\n=======\ntheirs\n>>>>>>> side\n";
    const hunks = parseConflictHunks(raw);
    expect(hunks).toHaveLength(1);
    expect(hunks[0].ours).toBe("");
    expect(hunks[0].base).toBeNull();
    expect(hunks[0].theirs).toBe("theirs\n");
    expect(resolveConflictHunk(raw, "hunk-0", "ours")).toBe("");
    expect(resolveConflictHunk(raw, "hunk-0", "both")).toBe("theirs\n");
  });

  it("preserves CRLF and distinguishes empty diff3 base from null", () => {
    const raw = "a\r\n<<<<<<< HEAD\r\nours\r\n||||||| base\r\n=======\r\ntheirs\r\n>>>>>>> side\r\nafter\r\n";
    const hunks = parseConflictHunks(raw);
    expect(hunks).toHaveLength(1);
    expect(hunks[0].base).toBe("");
    expect(hunks[0].ours).toBe("ours\r\n");
    expect(hunks[0].theirs).toBe("theirs\r\n");
    expect(resolveConflictHunk(raw, "hunk-0", "both")).toBe("a\r\nours\r\ntheirs\r\nafter\r\n");
  });

  it("resolves only targeted hunk and ignores unknown id", () => {
    const raw = "<<<<<<< A\n1\n=======\n2\n>>>>>>> B\nmid\n<<<<<<< A\n3\n=======\n4\n>>>>>>> B\n";
    const partial = resolveConflictHunk(raw, "hunk-1", "theirs");
    expect(partial).toContain("<<<<<<< A\n1\n=======\n2\n>>>>>>> B\nmid\n4\n");
    expect(resolveConflictHunk(raw, "missing", "ours")).toBe(raw);
    expect(resolveAllConflictHunks(raw, "ours")).toBe("1\nmid\n3\n");
  });
});
