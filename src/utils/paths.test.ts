import { test, expect, describe } from "bun:test"
import { sanitizeBranchName, resolveWorktreePath } from "./paths.ts"

describe("sanitizeBranchName", () => {
  test("simple branch name passes through", () => {
    expect(sanitizeBranchName("main")).toBe("main")
  })

  test("strips refs/heads/ prefix", () => {
    expect(sanitizeBranchName("refs/heads/feature")).toBe("feature")
  })

  test("replaces / with -", () => {
    expect(sanitizeBranchName("feature/auth")).toBe("feature-auth")
  })

  test("handles nested slashes", () => {
    expect(sanitizeBranchName("feature/auth/login")).toBe("feature-auth-login")
  })

  test("strips prefix AND replaces slashes", () => {
    expect(sanitizeBranchName("refs/heads/feature/auth")).toBe("feature-auth")
  })

  test("empty string returns empty", () => {
    expect(sanitizeBranchName("")).toBe("")
  })

  test("preserves dots and underscores", () => {
    expect(sanitizeBranchName("fix/v1.2_patch")).toBe("fix-v1.2_patch")
  })

  test("preserves hyphens", () => {
    expect(sanitizeBranchName("my-feature")).toBe("my-feature")
  })
})

describe("resolveWorktreePath", () => {
  test("uses default .worktrees dir", () => {
    expect(resolveWorktreePath("/repo", "feat")).toBe("/repo/.worktrees/feat")
  })

  test("uses custom dir", () => {
    expect(resolveWorktreePath("/repo", "feat", "wts")).toBe("/repo/wts/feat")
  })

  test("sanitizes branch with slashes", () => {
    expect(resolveWorktreePath("/repo", "feature/auth")).toBe("/repo/.worktrees/feature-auth")
  })

  test("custom dir with slashed branch", () => {
    expect(resolveWorktreePath("/repo", "feature/auth", "trees")).toBe("/repo/trees/feature-auth")
  })
})
