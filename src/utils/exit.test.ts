import { test, expect, describe, afterEach } from "bun:test"
import { Effect } from "effect"
import { fail } from "./exit.ts"

describe("fail", () => {
  afterEach(() => {
    process.exitCode = 0
  })

  test("sets process.exitCode to 1", async () => {
    await Effect.runPromise(fail("something went wrong"))
    expect(process.exitCode).toBe(1)
  })

  test("returns a successful Effect (error is handled, not propagated)", async () => {
    const result = await Effect.runPromiseExit(fail("handled error"))
    expect(result._tag).toBe("Success")
  })
})
