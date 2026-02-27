import { Effect } from "effect"
import { parse as parseToml } from "smol-toml"
import { join } from "path"
import { ConfigError } from "../errors/index.ts"
import { type WtConfig, defaultConfig } from "../types/index.ts"

export class ConfigService extends Effect.Service<ConfigService>()("ConfigService", {
  sync: () => ({
    load: (repoRoot: string): Effect.Effect<WtConfig, ConfigError> =>
      Effect.gen(function* () {
        const configPath = join(repoRoot, ".wt.toml")
        const file = Bun.file(configPath)
        const exists = yield* Effect.promise(() => file.exists())

        if (!exists) {
          return defaultConfig
        }

        const content = yield* Effect.tryPromise({
          try: () => file.text(),
          catch: () => new ConfigError({ message: "Failed to read config file", path: configPath }),
        })

        const parsed = yield* Effect.try({
          try: () => parseToml(content) as Record<string, unknown>,
          catch: () => new ConfigError({ message: "Failed to parse TOML config", path: configPath }),
        })

        return mergeConfig(parsed)
      }),

    getDefault: () => defaultConfig,
  }),
}) {}

export function mergeConfig(parsed: Record<string, unknown>): WtConfig {
  const symlinks = parsed["symlinks"] as Record<string, unknown> | undefined
  const worktree = parsed["worktree"] as Record<string, unknown> | undefined
  const hooks = parsed["hooks"] as Record<string, unknown> | undefined

  const basePatterns = (symlinks?.["patterns"] as string[] | undefined) ?? defaultConfig.symlinks.patterns
  const exclude = (symlinks?.["exclude"] as string[] | undefined) ?? []
  const patterns = exclude.length > 0
    ? basePatterns.filter((p) => !exclude.includes(p))
    : basePatterns

  return {
    symlinks: { patterns },
    worktree: {
      dir: (worktree?.["dir"] as string | undefined) ?? defaultConfig.worktree.dir,
    },
    hooks: {
      postCreate: (hooks?.["post_create"] as string | undefined) ?? defaultConfig.hooks.postCreate,
      preRemove: (hooks?.["pre_remove"] as string | undefined) ?? defaultConfig.hooks.preRemove,
    },
  }
}
