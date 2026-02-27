import { test, expect, describe } from "bun:test"
import {
  GitError,
  ProcessError,
  SymlinkError,
  ConfigError,
  WorktreeNotFoundError,
  DirtyWorktreeError,
  WorktreeExistsError,
} from "./index.ts"

describe("GitError", () => {
  test("has correct _tag", () => {
    const err = new GitError({ message: "fail" })
    expect(err._tag).toBe("GitError")
    expect(err.message).toBe("fail")
  })

  test("carries optional fields", () => {
    const err = new GitError({ message: "fail", command: "git x", exitCode: 1, cause: "boom" })
    expect(err.command).toBe("git x")
    expect(err.exitCode).toBe(1)
    expect(err.cause).toBe("boom")
  })
})

describe("ProcessError", () => {
  test("has correct _tag", () => {
    const err = new ProcessError({ command: "git status", cause: "boom" })
    expect(err._tag).toBe("ProcessError")
    expect(err.command).toBe("git status")
    expect(err.cause).toBe("boom")
  })
})

describe("SymlinkError", () => {
  test("has correct _tag", () => {
    const err = new SymlinkError({ message: "fail" })
    expect(err._tag).toBe("SymlinkError")
    expect(err.message).toBe("fail")
  })

  test("carries optional source/target", () => {
    const err = new SymlinkError({ message: "fail", source: "/a", target: "/b" })
    expect(err.source).toBe("/a")
    expect(err.target).toBe("/b")
  })
})

describe("ConfigError", () => {
  test("has correct _tag", () => {
    const err = new ConfigError({ message: "fail", path: "/x" })
    expect(err._tag).toBe("ConfigError")
    expect(err.path).toBe("/x")
  })
})

describe("WorktreeNotFoundError", () => {
  test("has correct _tag and branch", () => {
    const err = new WorktreeNotFoundError({ branch: "feat" })
    expect(err._tag).toBe("WorktreeNotFoundError")
    expect(err.branch).toBe("feat")
  })
})

describe("DirtyWorktreeError", () => {
  test("has correct _tag and fields", () => {
    const err = new DirtyWorktreeError({ branch: "feat", path: "/x" })
    expect(err._tag).toBe("DirtyWorktreeError")
    expect(err.branch).toBe("feat")
    expect(err.path).toBe("/x")
  })
})

describe("WorktreeExistsError", () => {
  test("has correct _tag and fields", () => {
    const err = new WorktreeExistsError({ branch: "feat", path: "/x" })
    expect(err._tag).toBe("WorktreeExistsError")
    expect(err.branch).toBe("feat")
    expect(err.path).toBe("/x")
  })
})
