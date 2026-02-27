import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "os"
import { join } from "path"
import { Effect, Exit, Layer } from "effect"
import { ProcessService } from "./services/Process.ts"
import { GitWorktreeService } from "./services/GitWorktree.ts"
import { SymlinkService } from "./services/Symlink.ts"
import { ConfigService } from "./services/Config.ts"

// Full real layer for integration tests
export const TestLayer = Layer.mergeAll(
  GitWorktreeService.Default,
  SymlinkService.Default,
  ConfigService.Default,
).pipe(Layer.provideMerge(ProcessService.Default))

// Run an effect with the full test layer
export const runWithLayer = <A, E>(
  effect: Effect.Effect<A, E, GitWorktreeService | SymlinkService | ConfigService | ProcessService>,
) => Effect.runPromise(effect.pipe(Effect.provide(TestLayer)))

// Run an effect and get Exit for error assertions
export const runWithLayerExit = <A, E>(
  effect: Effect.Effect<A, E, GitWorktreeService | SymlinkService | ConfigService | ProcessService>,
) => Effect.runPromiseExit(effect.pipe(Effect.provide(TestLayer)))

/**
 * Create a temp git repo with an initial commit.
 * Returns the repo directory path.
 */
export async function createTempGitRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "wt-test-"))
  const run = async (cmd: string) => {
    const proc = Bun.spawn(["sh", "-c", cmd], { cwd: dir, stdout: "pipe", stderr: "pipe" })
    const exitCode = await proc.exited
    if (exitCode !== 0) {
      const stderr = await new Response(proc.stderr).text()
      throw new Error(`Command failed: ${cmd}\n${stderr}`)
    }
  }
  await run("git init")
  await run("git config user.email test@test.com")
  await run("git config user.name Test")
  await writeFile(join(dir, "README.md"), "init")
  await run("git add .")
  await run("git commit -m init")
  return dir
}

/**
 * Create a temp directory for non-git tests.
 */
export async function createTempDir(prefix: string = "wt-tmp-"): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix))
}

/**
 * Clean up a temp directory.
 */
export async function cleanupTempDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true })
}

/**
 * Assert that an Exit is a failure with a specific _tag.
 */
export function expectFailureTag<A, E>(exit: Exit.Exit<A, E>, tag: string): void {
  if (!Exit.isFailure(exit)) {
    throw new Error(`Expected failure with tag "${tag}" but got success`)
  }
  const error = extractError(exit)
  if (!error || typeof error !== "object" || !("_tag" in error)) {
    throw new Error(`Expected failure with tag "${tag}" but error has no _tag`)
  }
  if ((error as { _tag: string })._tag !== tag) {
    throw new Error(`Expected failure tag "${tag}" but got "${(error as { _tag: string })._tag}"`)
  }
}

/**
 * Extract the error value from a failed Exit.
 */
function extractError<A, E>(exit: Exit.Exit<A, E>): E | undefined {
  if (Exit.isFailure(exit)) {
    let error: E | undefined
    // Walk the cause to find the error
    const cause = exit.cause
    if ("_tag" in cause && cause._tag === "Fail") {
      error = (cause as { error: E }).error
    }
    return error
  }
  return undefined
}
