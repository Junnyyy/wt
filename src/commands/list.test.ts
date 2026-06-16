import { describe, expect, test } from "bun:test"
import { renderWorktreeList } from "./list.ts"
import type { WorktreeInfo } from "../types/index.ts"

const mainWorktree: WorktreeInfo = {
  path: "/repo",
  branch: "main",
  head: "abc123",
  isMain: true,
  isBare: false,
  isDirty: false,
  modifiedCount: 0,
}

const dirtyWorktree: WorktreeInfo = {
  path: "/repo/.worktrees/feature",
  branch: "feature",
  head: "def456",
  isMain: false,
  isBare: false,
  isDirty: true,
  modifiedCount: 2,
}

describe("renderWorktreeList", () => {
  test("renders plain text without ANSI escapes when color is disabled", () => {
    const output = renderWorktreeList([mainWorktree, dirtyWorktree], { color: false }).join("\n")

    expect(output).toContain("Branch")
    expect(output).toContain("main")
    expect(output).toContain("feature")
    expect(output).toContain("dirty (2 files)")
    expect(output).not.toMatch(/\x1b\[[0-9;]*m/)
  })
})
