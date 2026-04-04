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
        const updated = yield* g.list()
        return updated
      })

      try {
        const updated = await Runtime.runPromise(rt)(program)
        return { ok: true, worktrees: updated }
      } catch (e: unknown) {
        if (e !== null && typeof e === "object" && "_tag" in e) {
          const tagged = e as { _tag: string; branch?: string; path?: string; message?: string }
          switch (tagged._tag) {
            case "DirtyWorktreeError":
              return {
                ok: false,
                error: `Worktree '${tagged.branch}' has uncommitted changes at ${tagged.path}. Use 'wt rm --force' to remove anyway.`,
              }
            case "WorktreeNotFoundError":
              return { ok: false, error: `No worktree found for branch '${tagged.branch}'` }
            case "GitError":
              return { ok: false, error: tagged.message ?? "Git operation failed" }
          }
        }
        return { ok: false, error: `Unexpected error: ${String(e)}` }
      }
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
