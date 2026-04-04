import React from "react"
import { render } from "ink"
import { Console, Effect, Runtime } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { App } from "../tui/App.tsx"
import { fail } from "../utils/exit.ts"
import { shellHint } from "../utils/shell-hint.ts"
import type { RemoveResult } from "../types/index.ts"

export const tuiHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()
    const rt = yield* Effect.runtime<GitWorktreeService>()

    let selectedPath: string | null = null

    const onRemove = async (branch: string, force: boolean): Promise<RemoveResult> => {
      const program = Effect.gen(function* () {
        const g = yield* GitWorktreeService
        yield* g.remove(branch, force)
        return yield* g.list()
      }).pipe(
        Effect.map((worktrees): RemoveResult => ({ ok: true, worktrees })),
        Effect.catchAll((e): Effect.Effect<RemoveResult> => {
          if (e._tag === "DirtyWorktreeError") {
            return Effect.succeed({
              ok: false,
              error: `Worktree '${e.branch}' has uncommitted changes at ${e.path}. Try again or use the CLI: wt rm --force ${e.branch}`,
            })
          }
          if (e._tag === "WorktreeNotFoundError") {
            return Effect.succeed({ ok: false, error: `No worktree found for branch '${e.branch}'` })
          }
          if (e._tag === "GitError") {
            return Effect.succeed({ ok: false, error: e.message })
          }
          return Effect.succeed({ ok: false, error: `Unexpected error: ${String(e)}` })
        }),
      )

      return await Runtime.runPromise(rt)(program)
    }

    // Bridge to React/Ink — run until user exits
    // Render to stderr so stdout stays clean for path output
    yield* Effect.async<void, never>((resume) => {
      try {
        const { waitUntilExit } = render(
          React.createElement(App, {
            initialWorktrees: worktrees,
            onRemove,
            onNavigate: (path: string) => {
              selectedPath = path
            },
          }),
          { stdout: process.stderr, stdin: process.stdin, stderr: process.stderr, patchConsole: false },
        )

        waitUntilExit().then(
          () => resume(Effect.void),
          () => resume(Effect.void),
        )
      } catch (err) {
        process.stderr.write(`TUI error: ${err}\n`)
        resume(Effect.void)
      }
    })

    // Write selected path to stdout after Ink exits
    // The shell function captures this via $() for cd
    if (selectedPath) {
      yield* Console.log(selectedPath)

      const hint = shellHint(process.stdout.isTTY ?? false)
      if (hint) {
        process.stderr.write(hint + "\n")
      }
    }
  }).pipe(
    Effect.catchAll((e) => fail(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
