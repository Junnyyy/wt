import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { bold, dim, green, yellow, cyan, padEnd } from "../utils/format.ts"
import { fail } from "../utils/exit.ts"

export const listHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()

    if (worktrees.length === 0) {
      yield* Console.log("No worktrees found.")
      return
    }

    // Calculate column widths
    const maxBranch = Math.max(...worktrees.map((w) => w.branch.length), 6)
    const maxPath = Math.max(...worktrees.map((w) => w.path.length), 4)

    // Header
    yield* Console.log(
      `  ${bold(padEnd("Branch", maxBranch + 2))} ${bold(padEnd("Path", maxPath + 2))} ${bold("Status")}`,
    )

    // Rows
    for (const wt of worktrees) {
      const marker = wt.isMain ? cyan("*") : " "
      const branchStr = wt.isMain ? cyan(padEnd(wt.branch, maxBranch + 2)) : padEnd(wt.branch, maxBranch + 2)
      const pathStr = dim(padEnd(wt.path, maxPath + 2))

      let status: string
      if (wt.isBare) {
        status = dim("bare")
      } else if (wt.isDirty) {
        status = yellow(`dirty (${wt.modifiedCount} files)`)
      } else {
        status = green("clean")
      }

      yield* Console.log(`${marker} ${branchStr} ${pathStr} ${status}`)
    }
  }).pipe(
    Effect.catchAll((e) => fail(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
