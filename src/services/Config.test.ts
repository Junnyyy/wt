import { test, expect, describe, beforeEach, afterEach } from "bun:test"
import { writeFile } from "node:fs/promises"
import { join } from "path"
import { Effect } from "effect"
import { ConfigService, mergeConfig } from "./Config.ts"
import { defaultConfig } from "../types/index.ts"
import { createTempDir, cleanupTempDir } from "../test-helpers.ts"

let tempDir: string

beforeEach(async () => {
  tempDir = await createTempDir("wt-cfg-")
})

afterEach(async () => {
  await cleanupTempDir(tempDir)
})

const runLoad = (repoRoot: string) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const config = yield* ConfigService
      return yield* config.load(repoRoot)
    }).pipe(Effect.provide(ConfigService.Default)),
  )

const runLoadExit = (repoRoot: string) =>
  Effect.runPromiseExit(
    Effect.gen(function* () {
      const config = yield* ConfigService
      return yield* config.load(repoRoot)
    }).pipe(Effect.provide(ConfigService.Default)),
  )

describe("mergeConfig", () => {
  test("empty object returns defaults", () => {
    expect(mergeConfig({})).toEqual(defaultConfig)
  })

  test("overrides patterns only", () => {
    const result = mergeConfig({ symlinks: { patterns: ["dist"] } })
    expect(result.symlinks.patterns).toEqual(["dist"])
    expect(result.worktree.dir).toBe(defaultConfig.worktree.dir)
    expect(result.hooks).toEqual(defaultConfig.hooks)
  })

  test("overrides worktree dir only", () => {
    const result = mergeConfig({ worktree: { dir: "trees" } })
    expect(result.worktree.dir).toBe("trees")
    expect(result.symlinks.patterns).toEqual(defaultConfig.symlinks.patterns)
  })

  test("maps snake_case post_create to camelCase postCreate", () => {
    const result = mergeConfig({ hooks: { post_create: "bun install" } })
    expect(result.hooks.postCreate).toBe("bun install")
    expect(result.hooks.preRemove).toBe("")
  })

  test("maps snake_case pre_remove to camelCase preRemove", () => {
    const result = mergeConfig({ hooks: { pre_remove: "echo bye" } })
    expect(result.hooks.preRemove).toBe("echo bye")
    expect(result.hooks.postCreate).toBe("")
  })

  test("unknown sections are ignored", () => {
    const result = mergeConfig({ unknown: { foo: "bar" } })
    expect(result).toEqual(defaultConfig)
  })

  test("exclude removes patterns from defaults", () => {
    const result = mergeConfig({ symlinks: { exclude: ["node_modules"] } })
    expect(result.symlinks.patterns).toEqual([".env", ".env.local"])
  })

  test("exclude removes patterns from explicit patterns", () => {
    const result = mergeConfig({
      symlinks: { patterns: ["node_modules", ".env", "dist"], exclude: [".env"] },
    })
    expect(result.symlinks.patterns).toEqual(["node_modules", "dist"])
  })

  test("exclude with no matching patterns changes nothing", () => {
    const result = mergeConfig({ symlinks: { exclude: ["nonexistent"] } })
    expect(result.symlinks.patterns).toEqual(defaultConfig.symlinks.patterns)
  })

  test("exclude all patterns results in empty array", () => {
    const result = mergeConfig({
      symlinks: { exclude: ["node_modules", ".env", ".env.local"] },
    })
    expect(result.symlinks.patterns).toEqual([])
  })

  test("empty exclude array changes nothing", () => {
    const result = mergeConfig({ symlinks: { exclude: [] } })
    expect(result.symlinks.patterns).toEqual(defaultConfig.symlinks.patterns)
  })
})

describe("ConfigService.load", () => {
  test("no .wt.toml returns defaults", async () => {
    const result = await runLoad(tempDir)
    expect(result).toEqual(defaultConfig)
  })

  test("valid full config parses all sections", async () => {
    await writeFile(
      join(tempDir, ".wt.toml"),
      `[symlinks]
patterns = ["dist", ".env"]

[worktree]
dir = "my-trees"

[hooks]
post_create = "bun install"
pre_remove = "echo bye"
`,
    )
    const result = await runLoad(tempDir)
    expect(result.symlinks.patterns).toEqual(["dist", ".env"])
    expect(result.worktree.dir).toBe("my-trees")
    expect(result.hooks.postCreate).toBe("bun install")
    expect(result.hooks.preRemove).toBe("echo bye")
  })

  test("partial config overrides only specified sections", async () => {
    await writeFile(
      join(tempDir, ".wt.toml"),
      `[symlinks]
patterns = ["dist"]
`,
    )
    const result = await runLoad(tempDir)
    expect(result.symlinks.patterns).toEqual(["dist"])
    expect(result.worktree.dir).toBe(defaultConfig.worktree.dir)
    expect(result.hooks).toEqual(defaultConfig.hooks)
  })

  test("invalid TOML yields ConfigError", async () => {
    await writeFile(join(tempDir, ".wt.toml"), "[broken\n")
    const exit = await runLoadExit(tempDir)
    expect(exit._tag).toBe("Failure")
  })

  test("empty file returns defaults", async () => {
    await writeFile(join(tempDir, ".wt.toml"), "")
    const result = await runLoad(tempDir)
    expect(result).toEqual(defaultConfig)
  })

  test("unknown sections are ignored", async () => {
    await writeFile(
      join(tempDir, ".wt.toml"),
      `[unknown]
foo = "bar"
`,
    )
    const result = await runLoad(tempDir)
    expect(result).toEqual(defaultConfig)
  })

  test("exclude filters default patterns via TOML", async () => {
    await writeFile(
      join(tempDir, ".wt.toml"),
      `[symlinks]\nexclude = ["node_modules"]\n`,
    )
    const result = await runLoad(tempDir)
    expect(result.symlinks.patterns).toEqual([".env", ".env.local"])
  })

  test("exclude with explicit patterns via TOML", async () => {
    await writeFile(
      join(tempDir, ".wt.toml"),
      `[symlinks]\npatterns = ["node_modules", ".env", "dist"]\nexclude = ["node_modules"]\n`,
    )
    const result = await runLoad(tempDir)
    expect(result.symlinks.patterns).toEqual([".env", "dist"])
  })
})
