import { Effect } from "effect"
import { appendFile, mkdir, readFile } from "node:fs/promises"
import { dirname, isAbsolute, join } from "path"
import { GitError } from "../errors/index.ts"
import type { ProcessService } from "../services/Process.ts"

export function addGitInfoExcludePatterns(
  repoPath: string,
  patterns: string[],
  proc: ProcessService,
): Effect.Effect<void, GitError> {
  const uniquePatterns = [...new Set(patterns.filter((pattern) => pattern.length > 0))]
  if (uniquePatterns.length === 0) return Effect.void

  return Effect.gen(function* () {
    const excludePath = yield* proc.execInDir(repoPath, ["git", "rev-parse", "--git-path", "info/exclude"]).pipe(
      Effect.map((path) => {
        const trimmed = path.trim()
        return isAbsolute(trimmed) ? trimmed : join(repoPath, trimmed)
      }),
      Effect.mapError((cause) =>
        new GitError({
          message: "Failed to resolve git exclude path",
          command: "git rev-parse --git-path info/exclude",
          cause,
        }),
      ),
    )

    yield* Effect.tryPromise({
      try: async () => {
        await mkdir(dirname(excludePath), { recursive: true })
        const existing = await readFile(excludePath, "utf-8").catch(() => "")
        const lines = new Set(existing.split(/\r?\n/))
        const missing = uniquePatterns.filter((pattern) => !lines.has(pattern))
        if (missing.length === 0) return

        const prefix = existing.length === 0 || existing.endsWith("\n") ? "" : "\n"
        await appendFile(excludePath, `${prefix}${missing.join("\n")}\n`)
      },
      catch: (cause) =>
        new GitError({
          message: "Failed to update git exclude patterns",
          command: "git info exclude",
          cause,
        }),
    })
  })
}
