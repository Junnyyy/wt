import { describe, expect, test } from "bun:test"
import { shouldLaunchTui } from "./cli.ts"

describe("shouldLaunchTui", () => {
  test("falls back to list when stdout is piped even if stderr is a TTY", () => {
    expect(shouldLaunchTui({ stdoutIsTTY: false, stderrIsTTY: true })).toBe(false)
  })

  test("launches TUI for shell integration when explicitly requested", () => {
    expect(shouldLaunchTui({ stdoutIsTTY: false, stderrIsTTY: true, forceTui: true })).toBe(true)
  })

  test("launches TUI only when stdout is a TTY", () => {
    expect(shouldLaunchTui({ stdoutIsTTY: true, stderrIsTTY: true })).toBe(true)
    expect(shouldLaunchTui({ stdoutIsTTY: undefined, stderrIsTTY: true })).toBe(false)
  })
})
