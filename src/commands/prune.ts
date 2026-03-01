import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { green } from "../utils/format.ts"
import { fail } from "../utils/exit.ts"

export const pruneHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const output = yield* git.prune()

    if (output.trim()) {
      yield* Console.log(output.trim())
    }

    yield* Console.log(`${green("Pruned")} orphaned worktree references.`)
  }).pipe(
    Effect.catchAll((e) => fail(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
