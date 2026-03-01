import { Effect } from "effect"
import { symlink, lstat, readlink, unlink } from "node:fs/promises"
import { join } from "path"
import { SymlinkError } from "../errors/index.ts"

export type SymlinkResult = {
  pattern: string
  status: "linked" | "skipped" | "error"
  reason?: string
}

export class SymlinkService extends Effect.Service<SymlinkService>()("SymlinkService", {
  sync: () => ({
    setup: (worktreePath: string, mainPath: string, patterns: string[]): Effect.Effect<SymlinkResult[], SymlinkError> =>
      Effect.forEach(patterns, (pattern) => setupOne(worktreePath, mainPath, pattern)),

    cleanup: (worktreePath: string, patterns: string[]): Effect.Effect<void, SymlinkError> =>
      Effect.forEach(
        patterns,
        (pattern) => {
          const target = join(worktreePath, pattern)
          return Effect.tryPromise({
            try: async () => {
              const stat = await lstat(target).catch(() => null)
              if (stat?.isSymbolicLink()) {
                await unlink(target)
              }
            },
            catch: () => new SymlinkError({ message: `Failed to clean symlink: ${target}`, target }),
          })
        },
        { discard: true },
      ),
  }),
}) {}

function setupOne(worktreePath: string, mainPath: string, pattern: string): Effect.Effect<SymlinkResult, SymlinkError> {
  const source = join(mainPath, pattern)
  const target = join(worktreePath, pattern)

  return Effect.gen(function* () {
    // Check if source exists in main worktree
    // Bun.file().exists() returns false for directories (not an error),
    // so we fall back to lstat when it returns false.
    const sourceExists = yield* Effect.tryPromise({
      try: async () => {
        const fileExists = await Bun.file(source).exists()
        if (fileExists) return true
        const stat = await lstat(source).catch(() => null)
        return stat !== null
      },
      catch: () => new SymlinkError({ message: `Cannot check source: ${source}`, source }),
    })

    if (!sourceExists) {
      return { pattern, status: "skipped" as const, reason: "source not found" }
    }

    // Check target state
    const targetStat = yield* Effect.tryPromise({
      try: () => lstat(target).catch(() => null),
      catch: () => new SymlinkError({ message: `Cannot stat target: ${target}`, target }),
    })

    if (targetStat?.isSymbolicLink()) {
      const linkTarget = yield* Effect.tryPromise({
        try: () => readlink(target),
        catch: () => new SymlinkError({ message: `Cannot read symlink: ${target}`, target }),
      })
      if (linkTarget === source) {
        return { pattern, status: "skipped" as const, reason: "already linked" }
      }
      // Stale symlink pointing to a different target — remove before recreating
      yield* Effect.tryPromise({
        try: () => unlink(target),
        catch: () => new SymlinkError({ message: `Failed to remove stale symlink: ${target}`, target }),
      })
    }

    if (targetStat && !targetStat.isSymbolicLink()) {
      return { pattern, status: "skipped" as const, reason: "target exists (not a symlink)" }
    }

    // Create symlink
    yield* Effect.tryPromise({
      try: () => symlink(source, target),
      catch: () => new SymlinkError({ message: `Failed to create symlink`, source, target }),
    })

    return { pattern, status: "linked" as const }
  })
}
