import React from "react"
import { render } from "ink"
import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { App } from "../tui/App.tsx"

export const tuiHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()

    // Bridge to React/Ink — run until user exits
    yield* Effect.async<void, never>((resume) => {
      const { waitUntilExit } = render(
        React.createElement(App, {
          worktrees,
          onRemove: (branch: string) => {
            console.log(`\nTo remove: wt rm ${branch}`)
          },
          onNavigate: (path: string) => {
            console.log(path)
          },
        }),
      )

      waitUntilExit().then(() => {
        resume(Effect.void)
      })
    })
  }).pipe(
    Effect.catchAll((e) => Console.error(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
