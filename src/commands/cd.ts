import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { WorktreeNotFoundError } from "../errors/index.ts"

export const cdHandler = (branch: string) =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()
    const found = worktrees.find((w) => w.branch === branch)

    if (!found) {
      return yield* new WorktreeNotFoundError({ branch })
    }

    // Only output the path — designed for: cd $(wt cd feature)
    yield* Console.log(found.path)
  }).pipe(
    Effect.catchAll((e) => {
      if ("_tag" in e && e._tag === "WorktreeNotFoundError") {
        return Console.error(`Error: No worktree found for branch '${(e as { branch: string }).branch}'`)
      }
      return Console.error(`Error: ${"message" in e ? e.message : String(e)}`)
    }),
  )
