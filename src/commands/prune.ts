import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { green } from "../utils/format.ts"

export const pruneHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const output = yield* git.prune()

    if (output.trim()) {
      yield* Console.log(output.trim())
    }

    yield* Console.log(`${green("Pruned")} orphaned worktree references.`)
  }).pipe(
    Effect.catchAll((e) => Console.error(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
