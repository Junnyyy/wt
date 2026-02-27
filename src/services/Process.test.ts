import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { Effect, Exit } from "effect"
import { ProcessService } from "./Process.ts"
import { createTempDir, cleanupTempDir } from "../test-helpers.ts"

let tempDir: string

beforeEach(async () => {
  tempDir = await createTempDir("wt-proc-")
})

afterEach(async () => {
  await cleanupTempDir(tempDir)
})

const runExec = (args: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const proc = yield* ProcessService
      return yield* proc.exec(args)
    }).pipe(Effect.provide(ProcessService.Default)),
  )

const runExecExit = (args: string[]) =>
  Effect.runPromiseExit(
    Effect.gen(function* () {
      const proc = yield* ProcessService
      return yield* proc.exec(args)
    }).pipe(Effect.provide(ProcessService.Default)),
  )

const runExecInDir = (dir: string, args: string[]) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const proc = yield* ProcessService
      return yield* proc.execInDir(dir, args)
    }).pipe(Effect.provide(ProcessService.Default)),
  )

const runExecInDirExit = (dir: string, args: string[]) =>
  Effect.runPromiseExit(
    Effect.gen(function* () {
      const proc = yield* ProcessService
      return yield* proc.execInDir(dir, args)
    }).pipe(Effect.provide(ProcessService.Default)),
  )

describe("ProcessService.exec", () => {
  test("successful command returns stdout", async () => {
    const result = await runExec(["echo", "hello"])
    expect(result.trim()).toBe("hello")
  })

  test("failed command yields ProcessError", async () => {
    const exit = await runExecExit(["false"])
    expect(exit._tag).toBe("Failure")
  })

  test("multi-word stdout captured correctly", async () => {
    const result = await runExec(["echo", "hello world"])
    expect(result.trim()).toBe("hello world")
  })

  test("stderr captured in error cause", async () => {
    const exit = await runExecExit(["sh", "-c", "echo err >&2; exit 1"])
    expect(exit._tag).toBe("Failure")
    if (Exit.isFailure(exit) && exit.cause._tag === "Fail") {
      const err = exit.cause.error as { _tag: string; command: string; cause: { stderr: string } }
      expect(err._tag).toBe("ProcessError")
      expect(err.cause.stderr).toContain("err")
    }
  })
})

describe("ProcessService.execInDir", () => {
  test("runs in specified directory", async () => {
    // Use realpath to resolve macOS /tmp -> /private/tmp symlink
    const resolvedTempDir = (
      await new Response(Bun.spawn(["realpath", tempDir], { stdout: "pipe" }).stdout).text()
    ).trim()
    const result = await runExecInDir(tempDir, ["pwd"])
    expect(result.trim()).toBe(resolvedTempDir)
  })

  test("error includes dir in command field", async () => {
    const exit = await runExecInDirExit(tempDir, ["false"])
    expect(exit._tag).toBe("Failure")
    if (Exit.isFailure(exit) && exit.cause._tag === "Fail") {
      const err = exit.cause.error as { command: string }
      expect(err.command).toContain(`(in ${tempDir})`)
    }
  })
})
