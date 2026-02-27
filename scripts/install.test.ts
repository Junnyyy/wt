import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { mkdir, writeFile, lstat, readlink, readFile, readdir } from "node:fs/promises"
import { join } from "path"
import { createTempDir, cleanupTempDir } from "../src/test-helpers.ts"

const projectRoot = join(import.meta.dir, "..")
const installScript = join(projectRoot, "scripts", "install.sh")

let fakeHome: string
let fakeBinDir: string
let fakeBinPath: string

beforeEach(async () => {
  fakeHome = await createTempDir("wt-install-")
  fakeBinDir = join(fakeHome, ".local", "bin")
  fakeBinPath = join(fakeBinDir, "wt")
})

afterEach(async () => {
  await cleanupTempDir(fakeHome)
})

/** Run install.sh with overridden $HOME */
async function runInstall(mode: string = "link"): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(["bash", installScript, mode], {
    cwd: projectRoot,
    env: { ...process.env, HOME: fakeHome },
    stdout: "pipe",
    stderr: "pipe",
  })
  const exitCode = await proc.exited
  const stdout = await new Response(proc.stdout).text()
  const stderr = await new Response(proc.stderr).text()
  return { exitCode, stdout, stderr }
}

describe("install.sh", () => {
  test("link mode creates symlink at ~/.local/bin/wt", async () => {
    const { exitCode, stdout } = await runInstall("link")
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Linked")

    // Verify symlink exists and points to src/index.ts
    const stat = await lstat(fakeBinPath)
    expect(stat.isSymbolicLink()).toBe(true)

    const target = await readlink(fakeBinPath)
    expect(target).toContain("src/index.ts")
  })

  test("creates ~/.local/bin directory if absent", async () => {
    // fakeHome starts empty — no .local/bin
    const beforeExists = await lstat(fakeBinDir).catch(() => null)
    expect(beforeExists).toBeNull()

    await runInstall("link")

    const afterStat = await lstat(fakeBinDir)
    expect(afterStat.isDirectory()).toBe(true)
  })

  test("overwrites existing symlink (idempotent)", async () => {
    // Create initial symlink
    await mkdir(fakeBinDir, { recursive: true })
    const { writeFile: wf } = await import("node:fs/promises")
    const { symlink } = await import("node:fs/promises")
    await symlink("/tmp/old-target", fakeBinPath)

    const { exitCode } = await runInstall("link")
    expect(exitCode).toBe(0)

    // Symlink should be updated
    const target = await readlink(fakeBinPath)
    expect(target).toContain("src/index.ts")
  })

  test("SAFETY: refuses to overwrite non-symlink file", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    await writeFile(fakeBinPath, "#!/bin/sh\necho 'I am another tool'")

    const { exitCode, stdout } = await runInstall("link")
    expect(exitCode).toBe(1)
    expect(stdout).toContain("not a symlink")

    // CRITICAL: File must be untouched with original content
    const content = await readFile(fakeBinPath, "utf-8")
    expect(content).toBe("#!/bin/sh\necho 'I am another tool'")
  })

  test("SAFETY: refuses to overwrite non-symlink directory", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    await mkdir(fakeBinPath, { recursive: true })
    await writeFile(join(fakeBinPath, "data.txt"), "important")

    const { exitCode, stdout } = await runInstall("link")
    expect(exitCode).toBe(1)
    expect(stdout).toContain("not a symlink")

    // CRITICAL: Directory must be untouched
    const stat = await lstat(fakeBinPath)
    expect(stat.isDirectory()).toBe(true)
    const content = await readFile(join(fakeBinPath, "data.txt"), "utf-8")
    expect(content).toBe("important")
  })

  test("invalid mode prints usage and exits 1", async () => {
    const { exitCode, stdout } = await runInstall("invalid")
    expect(exitCode).toBe(1)
    expect(stdout).toContain("Usage")
  })
})
