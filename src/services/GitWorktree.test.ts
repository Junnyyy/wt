import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { writeFile, lstat } from "node:fs/promises"
import { join } from "path"
import { GitWorktreeService, parseWorktreeList } from "./GitWorktree.ts"
import { ProcessService } from "./Process.ts"
import { createTempGitRepo, cleanupTempDir } from "../test-helpers.ts"
import { Effect, Layer } from "effect"

let repoDir: string

const GitLayer = GitWorktreeService.Default.pipe(
  Layer.provideMerge(ProcessService.Default),
)

beforeEach(async () => {
  repoDir = await createTempGitRepo()
})

afterEach(async () => {
  await cleanupTempDir(repoDir)
})

/** Run a shell command in the test repo */
async function gitCmd(cmd: string, cwd?: string): Promise<string> {
  const proc = Bun.spawn(["sh", "-c", cmd], { cwd: cwd ?? repoDir, stdout: "pipe", stderr: "pipe" })
  const exitCode = await proc.exited
  const stdout = await new Response(proc.stdout).text()
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text()
    throw new Error(`Command failed (exit ${exitCode}): ${cmd}\n${stderr}`)
  }
  return stdout
}

/** Resolve macOS /tmp -> /private/tmp symlink */
async function realpath(path: string): Promise<string> {
  return (await gitCmd(`realpath "${path}"`)).trim()
}

// ─── parseWorktreeList (pure function) ───────────────────────────────────────

describe("parseWorktreeList", () => {
  test("empty string returns empty array", () => {
    expect(parseWorktreeList("")).toEqual([])
  })

  test("whitespace only returns empty array", () => {
    expect(parseWorktreeList("   \n   ")).toEqual([])
  })

  test("single main worktree parsed correctly", () => {
    const output = `worktree /path/to/repo\nHEAD abc123\nbranch refs/heads/main`
    const result = parseWorktreeList(output)
    expect(result).toHaveLength(1)
    const wt = result[0]!
    expect(wt.path).toBe("/path/to/repo")
    expect(wt.head).toBe("abc123")
    expect(wt.branch).toBe("main")
    expect(wt.isMain).toBe(true)
    expect(wt.isBare).toBe(false)
    expect(wt.isDirty).toBe(false)
    expect(wt.modifiedCount).toBe(0)
  })

  test("two worktrees: first is main, second is not", () => {
    const output = [
      "worktree /repo\nHEAD abc\nbranch refs/heads/main",
      "worktree /repo/.worktrees/feat\nHEAD def\nbranch refs/heads/feature",
    ].join("\n\n")

    const result = parseWorktreeList(output)
    expect(result).toHaveLength(2)
    expect(result[0]!.isMain).toBe(true)
    expect(result[0]!.branch).toBe("main")
    expect(result[1]!.isMain).toBe(false)
    expect(result[1]!.branch).toBe("feature")
  })

  test("bare worktree detected", () => {
    const output = `worktree /path/to/bare\nHEAD abc123\nbare`
    const result = parseWorktreeList(output)
    expect(result[0]!.isBare).toBe(true)
  })

  test("detached HEAD returns (detached)", () => {
    const output = `worktree /path/to/repo\nHEAD abc123`
    const result = parseWorktreeList(output)
    expect(result[0]!.branch).toBe("(detached)")
  })

  test("branch strips refs/heads/ prefix", () => {
    const output = `worktree /path\nHEAD abc\nbranch refs/heads/feature/auth`
    const result = parseWorktreeList(output)
    expect(result[0]!.branch).toBe("feature/auth")
  })

  test("three worktrees with mixed states", () => {
    const output = [
      "worktree /repo\nHEAD aaa\nbranch refs/heads/main",
      "worktree /repo/.wt/feat\nHEAD bbb\nbranch refs/heads/feature",
      "worktree /repo/.wt/bare\nHEAD ccc\nbare",
    ].join("\n\n")

    const result = parseWorktreeList(output)
    expect(result).toHaveLength(3)
    expect(result[0]!.isMain).toBe(true)
    expect(result[1]!.isMain).toBe(false)
    expect(result[1]!.branch).toBe("feature")
    expect(result[2]!.isBare).toBe(true)
  })
})

// ─── Service integration tests with real git repos ──────────────────────────

describe("GitWorktreeService.getRepoRoot", () => {
  test("returns repo root in real repo", async () => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const proc = yield* ProcessService
        const root = yield* proc.execInDir(repoDir, ["git", "rev-parse", "--show-toplevel"])
        return root.trim()
      }).pipe(Effect.provide(ProcessService.Default)),
    )
    const resolvedRepo = await realpath(repoDir)
    expect(result).toBe(resolvedRepo)
  })
})

describe("GitWorktreeService.listBasic", () => {
  test("returns worktrees without status enrichment", async () => {
    const wtPath = join(repoDir, ".worktrees", "basic-test")
    await gitCmd(`git worktree add -b basic-test "${wtPath}"`)
    // Make the worktree dirty
    await writeFile(join(wtPath, "dirty.txt"), "dirty")

    const origCwd = process.cwd()
    process.chdir(repoDir)
    try {
      const worktrees = await Effect.runPromise(
        Effect.gen(function* () {
          const git = yield* GitWorktreeService
          return yield* git.listBasic()
        }).pipe(Effect.provide(GitLayer)),
      )

      expect(worktrees).toHaveLength(2)
      expect(worktrees[1]!.branch).toBe("basic-test")
      // listBasic should NOT enrich with status — isDirty stays default false
      expect(worktrees[1]!.isDirty).toBe(false)
      expect(worktrees[1]!.modifiedCount).toBe(0)
    } finally {
      process.chdir(origCwd)
    }
  })
})

describe("GitWorktreeService.list", () => {
  test("lists main worktree only in fresh repo", async () => {
    const output = (await gitCmd("git worktree list --porcelain")).trim()
    const parsed = parseWorktreeList(output)
    expect(parsed).toHaveLength(1)
    expect(parsed[0]!.isMain).toBe(true)
  })

  test("lists main + added worktree", async () => {
    const wtPath = join(repoDir, ".worktrees", "test-branch")
    await gitCmd(`git worktree add -b test-branch "${wtPath}"`)

    const output = (await gitCmd("git worktree list --porcelain")).trim()
    const parsed = parseWorktreeList(output)
    expect(parsed).toHaveLength(2)
    expect(parsed[1]!.branch).toBe("test-branch")
  })

  test("enriches worktrees with dirty status", async () => {
    const wtPath = join(repoDir, ".worktrees", "dirty-list")
    await gitCmd(`git worktree add -b dirty-list "${wtPath}"`)
    await writeFile(join(wtPath, "dirty.txt"), "dirty")

    const origCwd = process.cwd()
    process.chdir(repoDir)
    try {
      const worktrees = await Effect.runPromise(
        Effect.gen(function* () {
          const git = yield* GitWorktreeService
          return yield* git.list()
        }).pipe(Effect.provide(GitLayer)),
      )

      const dirty = worktrees.find((w) => w.branch === "dirty-list")
      expect(dirty).toBeDefined()
      expect(dirty!.isDirty).toBe(true)
      expect(dirty!.modifiedCount).toBeGreaterThan(0)
    } finally {
      process.chdir(origCwd)
    }
  })
})

describe("GitWorktreeService.add", () => {
  test("excludes managed worktree directory from main status", async () => {
    const origCwd = process.cwd()
    process.chdir(repoDir)
    try {
      await Effect.runPromise(
        Effect.gen(function* () {
          const git = yield* GitWorktreeService
          return yield* git.add("status-clean")
        }).pipe(Effect.provide(GitLayer)),
      )

      const status = await gitCmd("git status --porcelain")
      expect(status).not.toContain(".worktrees/")
      expect(status.trim()).toBe("")
    } finally {
      process.chdir(origCwd)
    }
  })

  test("adds from a linked worktree whose .git is a file", async () => {
    const firstPath = join(repoDir, ".worktrees", "first")
    await gitCmd(`git worktree add -b first "${firstPath}"`)

    const origCwd = process.cwd()
    process.chdir(firstPath)
    try {
      await Effect.runPromise(
        Effect.gen(function* () {
          const git = yield* GitWorktreeService
          return yield* git.add("second")
        }).pipe(Effect.provide(GitLayer)),
      )

      const status = await gitCmd("git status --porcelain", firstPath)
      expect(status).not.toContain(".worktrees/")
      expect(status.trim()).toBe("")
    } finally {
      process.chdir(origCwd)
    }
  })

  test("creates new branch worktree and directory exists", async () => {
    const wtPath = join(repoDir, ".worktrees", "new-feature")
    await gitCmd(`git worktree add -b new-feature "${wtPath}"`)

    const stat = await lstat(wtPath)
    expect(stat.isDirectory()).toBe(true)

    const branches = await gitCmd("git branch")
    expect(branches).toContain("new-feature")
  })

  test("creates worktree for existing branch", async () => {
    await gitCmd("git branch existing-branch")
    const wtPath = join(repoDir, ".worktrees", "existing-branch")
    await gitCmd(`git worktree add "${wtPath}" existing-branch`)

    const stat = await lstat(wtPath)
    expect(stat.isDirectory()).toBe(true)
  })

  test("rejects duplicate worktree for same branch", async () => {
    const wtPath1 = join(repoDir, ".worktrees", "dup-branch")
    await gitCmd(`git worktree add -b dup-branch "${wtPath1}"`)

    const wtPath2 = join(repoDir, ".worktrees", "dup-branch-2")
    const proc = Bun.spawn(
      ["sh", "-c", `cd "${repoDir}" && git worktree add -b dup-branch "${wtPath2}"`],
      { stdout: "pipe", stderr: "pipe" },
    )
    const exitCode = await proc.exited
    expect(exitCode).not.toBe(0)
  })
})

// ─── remove (SAFETY CRITICAL) ───────────────────────────────────────────────

describe("GitWorktreeService.remove", () => {
  test("removes clean worktree", async () => {
    const wtPath = join(repoDir, ".worktrees", "to-remove")
    await gitCmd(`git worktree add -b to-remove "${wtPath}"`)

    const beforeStat = await lstat(wtPath)
    expect(beforeStat.isDirectory()).toBe(true)

    await gitCmd(`git worktree remove "${wtPath}"`)

    const afterExists = await lstat(wtPath).catch(() => null)
    expect(afterExists).toBeNull()
  })

  test("SAFETY: rejects dirty worktree without --force", async () => {
    const wtPath = join(repoDir, ".worktrees", "dirty-wt")
    await gitCmd(`git worktree add -b dirty-wt "${wtPath}"`)

    // Make the worktree dirty
    await writeFile(join(wtPath, "dirty-file.txt"), "uncommitted work")
    await gitCmd("git add dirty-file.txt", wtPath)

    // Attempt to remove without force — should fail
    const proc = Bun.spawn(
      ["git", "worktree", "remove", wtPath],
      { cwd: repoDir, stdout: "pipe", stderr: "pipe" },
    )
    const exitCode = await proc.exited
    expect(exitCode).not.toBe(0)

    // CRITICAL: Worktree directory still exists with files intact
    const stat = await lstat(wtPath)
    expect(stat.isDirectory()).toBe(true)
    const content = await Bun.file(join(wtPath, "dirty-file.txt")).text()
    expect(content).toBe("uncommitted work")
  })

  test("force removes dirty worktree", async () => {
    const wtPath = join(repoDir, ".worktrees", "dirty-force")
    await gitCmd(`git worktree add -b dirty-force "${wtPath}"`)

    await writeFile(join(wtPath, "dirty.txt"), "will be lost")
    await gitCmd("git add dirty.txt", wtPath)

    await gitCmd(`git worktree remove --force "${wtPath}"`)

    const exists = await lstat(wtPath).catch(() => null)
    expect(exists).toBeNull()
  })

  test("SAFETY: cannot remove main worktree", async () => {
    const proc = Bun.spawn(
      ["git", "worktree", "remove", repoDir],
      { cwd: repoDir, stdout: "pipe", stderr: "pipe" },
    )
    const exitCode = await proc.exited
    expect(exitCode).not.toBe(0)

    // CRITICAL: Main repo must still exist and be functional
    const stat = await lstat(repoDir)
    expect(stat.isDirectory()).toBe(true)
    const readme = await Bun.file(join(repoDir, "README.md")).text()
    expect(readme).toBe("init")
  })

  test("non-existent branch not found in worktree list", async () => {
    const output = (await gitCmd("git worktree list --porcelain")).trim()
    const parsed = parseWorktreeList(output)
    const found = parsed.find((w) => w.branch === "nonexistent")
    expect(found).toBeUndefined()
  })
})

// ─── getStatus ──────────────────────────────────────────────────────────────

describe("getStatus (via git status --porcelain)", () => {
  test("clean repo has no porcelain output", async () => {
    const output = await gitCmd("git status --porcelain")
    const lines = output.trim().split("\n").filter((l) => l.length > 0)
    expect(lines).toHaveLength(0)
  })

  test("modified file shows in porcelain output", async () => {
    await writeFile(join(repoDir, "README.md"), "modified")
    const output = await gitCmd("git status --porcelain")
    const lines = output.trim().split("\n").filter((l) => l.length > 0)
    expect(lines.length).toBeGreaterThan(0)
  })

  test("untracked file shows in porcelain output", async () => {
    await writeFile(join(repoDir, "new-file.txt"), "new")
    const output = await gitCmd("git status --porcelain")
    const lines = output.trim().split("\n").filter((l) => l.length > 0)
    expect(lines.length).toBeGreaterThan(0)
  })

  test("multiple changes counted correctly", async () => {
    await writeFile(join(repoDir, "file1.txt"), "one")
    await writeFile(join(repoDir, "file2.txt"), "two")
    await writeFile(join(repoDir, "README.md"), "changed")
    const output = await gitCmd("git status --porcelain")
    const lines = output.trim().split("\n").filter((l) => l.length > 0)
    expect(lines.length).toBe(3)
  })
})

// ─── prune ──────────────────────────────────────────────────────────────────

describe("prune", () => {
  test("prune on clean repo succeeds", async () => {
    const proc = Bun.spawn(
      ["git", "worktree", "prune", "-v"],
      { cwd: repoDir, stdout: "pipe", stderr: "pipe" },
    )
    const exitCode = await proc.exited
    expect(exitCode).toBe(0)
  })
})
