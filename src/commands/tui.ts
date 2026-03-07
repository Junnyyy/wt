import React from "react"
import { render } from "ink"
import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { App } from "../tui/App.tsx"
import { fail } from "../utils/exit.ts"
import { shellHint } from "../utils/shell-hint.ts"

export const tuiHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()

    let selectedPath: string | null = null

    // Bridge to React/Ink — run until user exits
    // Render to stderr so stdout stays clean for path output
    yield* Effect.async<void, never>((resume) => {
      try {
        const { waitUntilExit } = render(
          React.createElement(App, {
            worktrees,
            onRemove: (branch: string) => {
              process.stderr.write(`\nTo remove: wt rm ${branch}\n`)
            },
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
