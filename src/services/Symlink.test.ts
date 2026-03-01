import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { mkdir, writeFile, symlink, lstat, readlink, readFile } from "node:fs/promises"
import { join } from "path"
import { Effect } from "effect"
import { SymlinkService } from "./Symlink.ts"
import { createTempDir, cleanupTempDir } from "../test-helpers.ts"

let tempDir: string
let mainPath: string
let wtPath: string

beforeEach(async () => {
  tempDir = await createTempDir("wt-sym-")
  mainPath = join(tempDir, "main")
  wtPath = join(tempDir, "worktree")
  await mkdir(mainPath, { recursive: true })
  await mkdir(wtPath, { recursive: true })
})

afterEach(async () => {
  await cleanupTempDir(tempDir)
})

const runSetup = (worktreePath: string, mainPath: string, patterns: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const svc = yield* SymlinkService
      return yield* svc.setup(worktreePath, mainPath, patterns)
    }).pipe(Effect.provide(SymlinkService.Default)),
  )

const runCleanup = (worktreePath: string, patterns: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const svc = yield* SymlinkService
      return yield* svc.cleanup(worktreePath, patterns)
    }).pipe(Effect.provide(SymlinkService.Default)),
  )

describe("SymlinkService.setup", () => {
  test("links a file that exists in main", async () => {
    await writeFile(join(mainPath, ".env"), "SECRET=123")
    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results).toHaveLength(1)
    expect(results[0]!.status).toBe("linked")
    expect(results[0]!.pattern).toBe(".env")

    // Verify symlink was created and points to source
    const stat = await lstat(join(wtPath, ".env"))
    expect(stat.isSymbolicLink()).toBe(true)
    const target = await readlink(join(wtPath, ".env"))
    expect(target).toBe(join(mainPath, ".env"))
  })

  test("links a directory (node_modules)", async () => {
    await mkdir(join(mainPath, "node_modules"), { recursive: true })
    await writeFile(join(mainPath, "node_modules", "test.txt"), "test")

    const results = await runSetup(wtPath, mainPath, ["node_modules"])

    expect(results[0]!.status).toBe("linked")
    const stat = await lstat(join(wtPath, "node_modules"))
    expect(stat.isSymbolicLink()).toBe(true)
  })

  test("skips when source does not exist", async () => {
    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results).toHaveLength(1)
    expect(results[0]!.status).toBe("skipped")
    expect(results[0]!.reason).toBe("source not found")

    // Verify nothing was created at target
    const exists = await lstat(join(wtPath, ".env")).catch(() => null)
    expect(exists).toBeNull()
  })

  test("SAFETY: skips when target is a real file (never overwrites)", async () => {
    // Source exists in main
    await writeFile(join(mainPath, ".env"), "FROM_MAIN")
    // Real file exists at target with different content
    await writeFile(join(wtPath, ".env"), "MY_LOCAL_DATA")

    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results[0]!.status).toBe("skipped")
    expect(results[0]!.reason).toBe("target exists (not a symlink)")

    // CRITICAL: Verify original file content is PRESERVED
    const content = await readFile(join(wtPath, ".env"), "utf-8")
    expect(content).toBe("MY_LOCAL_DATA")
  })

  test("SAFETY: skips when target is a real directory (never overwrites)", async () => {
    // Source exists in main
    await mkdir(join(mainPath, "node_modules"), { recursive: true })
    // Real directory exists at target with content
    await mkdir(join(wtPath, "node_modules"), { recursive: true })
    await writeFile(join(wtPath, "node_modules", "important.txt"), "do not delete")

    const results = await runSetup(wtPath, mainPath, ["node_modules"])

    expect(results[0]!.status).toBe("skipped")
    expect(results[0]!.reason).toBe("target exists (not a symlink)")

    // CRITICAL: Verify directory and its contents are PRESERVED
    const stat = await lstat(join(wtPath, "node_modules"))
    expect(stat.isDirectory()).toBe(true)
    const content = await readFile(join(wtPath, "node_modules", "important.txt"), "utf-8")
    expect(content).toBe("do not delete")
  })

  test("replaces stale symlink pointing to different target", async () => {
    await writeFile(join(mainPath, ".env"), "CORRECT_SOURCE")
    // Create a symlink pointing to a different (stale) target
    await writeFile(join(tempDir, "old-env"), "OLD_SOURCE")
    await symlink(join(tempDir, "old-env"), join(wtPath, ".env"))

    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results[0]!.status).toBe("linked")

    // Verify symlink now points to the correct source
    const stat = await lstat(join(wtPath, ".env"))
    expect(stat.isSymbolicLink()).toBe(true)
    const target = await readlink(join(wtPath, ".env"))
    expect(target).toBe(join(mainPath, ".env"))
  })

  test("replaces dangling stale symlink (target deleted)", async () => {
    await writeFile(join(mainPath, ".env"), "CORRECT_SOURCE")
    // Create a symlink pointing to a path that no longer exists
    await symlink("/tmp/nonexistent-wt-test-path", join(wtPath, ".env"))

    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results[0]!.status).toBe("linked")

    // Verify symlink now points to the correct source
    const stat = await lstat(join(wtPath, ".env"))
    expect(stat.isSymbolicLink()).toBe(true)
    const target = await readlink(join(wtPath, ".env"))
    expect(target).toBe(join(mainPath, ".env"))
  })

  test("skips when already correctly linked", async () => {
    await writeFile(join(mainPath, ".env"), "SECRET=123")
    // Pre-create the correct symlink
    await symlink(join(mainPath, ".env"), join(wtPath, ".env"))

    const results = await runSetup(wtPath, mainPath, [".env"])

    expect(results[0]!.status).toBe("skipped")
    expect(results[0]!.reason).toBe("already linked")
  })

  test("multiple patterns returns array of results", async () => {
    await writeFile(join(mainPath, ".env"), "SECRET=123")
    // .env.local doesn't exist in main, node_modules doesn't exist

    const results = await runSetup(wtPath, mainPath, [".env", ".env.local", "node_modules"])

    expect(results).toHaveLength(3)
    expect(results[0]!.status).toBe("linked")
    expect(results[0]!.pattern).toBe(".env")
    expect(results[1]!.status).toBe("skipped") // source not found
    expect(results[2]!.status).toBe("skipped") // source not found
  })
})

describe("SymlinkService.cleanup", () => {
  test("removes symlink", async () => {
    // Create a symlink to clean up
    await writeFile(join(mainPath, ".env"), "SECRET=123")
    await symlink(join(mainPath, ".env"), join(wtPath, ".env"))

    // Verify symlink exists before cleanup
    const beforeStat = await lstat(join(wtPath, ".env"))
    expect(beforeStat.isSymbolicLink()).toBe(true)

    await runCleanup(wtPath, [".env"])

    // Verify symlink is removed
    const afterExists = await lstat(join(wtPath, ".env")).catch(() => null)
    expect(afterExists).toBeNull()
  })

  test("SAFETY: does NOT remove real file", async () => {
    await writeFile(join(wtPath, ".env"), "MY_LOCAL_DATA")

    await runCleanup(wtPath, [".env"])

    // CRITICAL: File must still exist with original content
    const content = await readFile(join(wtPath, ".env"), "utf-8")
    expect(content).toBe("MY_LOCAL_DATA")
  })

  test("SAFETY: does NOT remove real directory", async () => {
    await mkdir(join(wtPath, "node_modules"), { recursive: true })
    await writeFile(join(wtPath, "node_modules", "important.txt"), "do not delete")

    await runCleanup(wtPath, ["node_modules"])

    // CRITICAL: Directory and contents must still exist
    const stat = await lstat(join(wtPath, "node_modules"))
    expect(stat.isDirectory()).toBe(true)
    const content = await readFile(join(wtPath, "node_modules", "important.txt"), "utf-8")
    expect(content).toBe("do not delete")
  })

  test("no error when target does not exist", async () => {
    // Should not throw when pattern doesn't exist at target
    await runCleanup(wtPath, [".env", "node_modules"])
    // If we get here without error, test passes
  })

  test("handles mix of symlinks and absent targets", async () => {
    // Create one symlink
    await writeFile(join(mainPath, ".env"), "SECRET=123")
    await symlink(join(mainPath, ".env"), join(wtPath, ".env"))

    // .env.local doesn't exist at target
    await runCleanup(wtPath, [".env", ".env.local"])

    // Symlink should be removed
    const envExists = await lstat(join(wtPath, ".env")).catch(() => null)
    expect(envExists).toBeNull()
  })
})
