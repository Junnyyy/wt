import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { WorktreeNotFoundError } from "../errors/index.ts"
import { fail } from "../utils/exit.ts"
import { shellHint } from "../utils/shell-hint.ts"

export const cdHandler = (branch: string) =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.listBasic()
    const found = worktrees.find((w) => w.branch === branch)

    if (!found) {
      return yield* new WorktreeNotFoundError({ branch })
    }

    // Only output the path — designed for: cd $(wt cd feature)
    yield* Console.log(found.path)

    const hint = shellHint(process.stdout.isTTY ?? false)
    if (hint) {
      process.stderr.write(hint + "\n")
    }
  }).pipe(
    Effect.catchAll((e) => {
      if ("_tag" in e && e._tag === "WorktreeNotFoundError") {
        return fail(`Error: No worktree found for branch '${(e as { branch: string }).branch}'`)
      }
      return fail(`Error: ${"message" in e ? e.message : String(e)}`)
    }),
  )
