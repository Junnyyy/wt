import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { lstat, writeFile } from "node:fs/promises"
import { join } from "path"
import { cleanupTempDir, createTempGitRepo } from "../test-helpers.ts"

const projectRoot = join(import.meta.dir, "../..")
const cliPath = join(projectRoot, "src/index.ts")

let repoDir: string

beforeEach(async () => {
  repoDir = await createTempGitRepo()
})

afterEach(async () => {
  await cleanupTempDir(repoDir)
})

async function runCli(args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(["bun", "run", cliPath, ...args], {
    cwd: repoDir,
    stdout: "pipe",
    stderr: "pipe",
  })
  const exitCode = await proc.exited
  const stdout = await new Response(proc.stdout).text()
  const stderr = await new Response(proc.stderr).text()
  return { exitCode, stdout, stderr }
}

describe("remove command", () => {
  test("does not run pre_remove hook when dirty worktree removal is rejected", async () => {
    const marker = join(repoDir, "hook-ran")
    await writeFile(
      join(repoDir, ".wt.toml"),
      `[hooks]\npre_remove = "touch ${marker}"\n`,
    )

    await runCli(["add", "dirty"])
    await writeFile(join(repoDir, ".worktrees", "dirty", "dirty.txt"), "uncommitted")

    const result = await runCli(["rm", "dirty"])

    expect(result.exitCode).toBe(1)
    expect(result.stderr).toContain("has uncommitted changes")
    expect(await lstat(marker).catch(() => null)).toBeNull()
    expect((await lstat(join(repoDir, ".worktrees", "dirty"))).isDirectory()).toBe(true)
  })
})
