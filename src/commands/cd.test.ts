import { test, expect } from "bun:test"
import { shellHint } from "../utils/shell-hint.ts"

test("shellHint returns hint message when isTTY is true", () => {
  const result = shellHint(true)
  expect(result).not.toBeNull()
  expect(result).toContain("wt shell-init")
  expect(result).toContain("can't change your directory directly")
})

test("shellHint returns null when isTTY is false", () => {
  const result = shellHint(false)
  expect(result).toBeNull()
})
