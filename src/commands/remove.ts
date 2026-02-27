import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { ConfigService } from "../services/Config.ts"
import { ProcessService } from "../services/Process.ts"
import { bold, dim, green, yellow } from "../utils/format.ts"

export const removeHandler = (branch: string, force: boolean) =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const config = yield* ConfigService
    const proc = yield* ProcessService

    const root = yield* git.getRepoRoot()
    const cfg = yield* config.load(root)

    // Run pre-remove hook
    if (cfg.hooks.preRemove) {
      const worktrees = yield* git.list()
      const found = worktrees.find((w) => w.branch === branch)
      if (found) {
        yield* Console.log(`Running: ${dim(cfg.hooks.preRemove)}`)
        yield* proc.execInDir(found.path, ["sh", "-c", cfg.hooks.preRemove]).pipe(
          Effect.catchAll((e) => Console.log(`${yellow("!")} pre-remove hook failed: ${e}`)),
        )
      }
    }

    yield* git.remove(branch, force)
    yield* Console.log(`${green("Removed")} worktree ${bold(branch)}`)
  }).pipe(
    Effect.catchAll((e) => {
      if ("_tag" in e && e._tag === "DirtyWorktreeError") {
        const de = e as { branch: string; path: string }
        return Console.error(
          `Error: Worktree '${de.branch}' has uncommitted changes at ${de.path}\n` +
            `Use ${bold("--force")} to remove anyway.`,
        )
      }
      if ("_tag" in e && e._tag === "WorktreeNotFoundError") {
        return Console.error(`Error: No worktree found for branch '${(e as { branch: string }).branch}'`)
      }
      return Console.error(`Error: ${"message" in e ? e.message : String(e)}`)
    }),
  )
