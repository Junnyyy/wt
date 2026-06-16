import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { mkdir, writeFile, symlink, lstat, readFile } from "node:fs/promises"
import { join } from "path"
import { createTempDir, cleanupTempDir } from "../src/test-helpers.ts"

const projectRoot = join(import.meta.dir, "..")
const uninstallScript = join(projectRoot, "scripts", "uninstall.sh")

let fakeHome: string
let fakeBinDir: string
let fakeBinPath: string

beforeEach(async () => {
  fakeHome = await createTempDir("wt-uninstall-")
  fakeBinDir = join(fakeHome, ".local", "bin")
  fakeBinPath = join(fakeBinDir, "wt")
})

afterEach(async () => {
  await cleanupTempDir(fakeHome)
})

/** Run uninstall.sh with overridden $HOME */
async function runUninstall(): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(["bash", uninstallScript], {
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

describe("uninstall.sh", () => {
  test("removes symlink", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    // Symlink must point to an existing target so [ -e ] follows it correctly
    const realTarget = join(fakeHome, "wt-binary")
    await writeFile(realTarget, "binary content")
    await symlink(realTarget, fakeBinPath)

    const { exitCode, stdout } = await runUninstall()
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Removed")

    const exists = await lstat(fakeBinPath).catch(() => null)
    expect(exists).toBeNull()
  })

  test("removes dangling symlink", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    await symlink(join(fakeHome, "missing-wt-binary"), fakeBinPath)

    const { exitCode, stdout } = await runUninstall()
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Removed")

    const exists = await lstat(fakeBinPath).catch(() => null)
    expect(exists).toBeNull()
  })

  test("idempotent when nothing exists", async () => {
    const { exitCode, stdout } = await runUninstall()
    expect(exitCode).toBe(0)
    expect(stdout).toContain("Nothing to remove")
  })

  test("SAFETY: refuses to remove non-symlink file", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    await writeFile(fakeBinPath, "#!/bin/sh\necho 'I am another tool'")

    const { exitCode, stdout } = await runUninstall()
    expect(exitCode).toBe(1)
    expect(stdout).toContain("not a symlink")

    // CRITICAL: File must still exist with original content
    const content = await readFile(fakeBinPath, "utf-8")
    expect(content).toBe("#!/bin/sh\necho 'I am another tool'")
  })

  test("SAFETY: refuses to remove non-symlink directory", async () => {
    await mkdir(fakeBinDir, { recursive: true })
    await mkdir(fakeBinPath, { recursive: true })
    await writeFile(join(fakeBinPath, "data.txt"), "important")

    const { exitCode, stdout } = await runUninstall()
    expect(exitCode).toBe(1)

    // CRITICAL: Directory must be untouched
    const stat = await lstat(fakeBinPath)
    expect(stat.isDirectory()).toBe(true)
    const content = await readFile(join(fakeBinPath, "data.txt"), "utf-8")
    expect(content).toBe("important")
  })
})
