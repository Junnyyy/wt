import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdir, writeFile } from "node:fs/promises"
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

async function gitCmd(cmd: string, cwd: string = repoDir): Promise<string> {
  const proc = Bun.spawn(["sh", "-c", cmd], { cwd, stdout: "pipe", stderr: "pipe" })
  const exitCode = await proc.exited
  const stdout = await new Response(proc.stdout).text()
  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text()
    throw new Error(`Command failed (exit ${exitCode}): ${cmd}\n${stderr}`)
  }
  return stdout
}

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

describe("add command", () => {
  test("symlinked default patterns do not make the new worktree dirty", async () => {
    await writeFile(join(repoDir, ".gitignore"), ".env\n.env.local\nnode_modules/\n")
    await mkdir(join(repoDir, "node_modules"), { recursive: true })
    await writeFile(join(repoDir, ".env"), "SECRET=1")
    await gitCmd("git add .gitignore && git commit -m ignore-default-symlinks")

    const result = await runCli(["add", "feature"])

    expect(result.exitCode).toBe(0)
    expect(await gitCmd("git status --porcelain", join(repoDir, ".worktrees", "feature"))).toBe("")
  })
})
