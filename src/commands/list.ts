import { Console, Effect } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { bold, dim, green, yellow, cyan, padEnd } from "../utils/format.ts"
import { fail } from "../utils/exit.ts"
import type { WorktreeInfo } from "../types/index.ts"

interface RenderOptions {
  color: boolean
}

type Formatter = (s: string) => string

const plain: Formatter = (s) => s

export function renderWorktreeList(
  worktrees: WorktreeInfo[],
  { color }: RenderOptions = { color: process.stdout.isTTY === true },
): string[] {
  if (worktrees.length === 0) {
    return ["No worktrees found."]
  }

  const style = color
    ? { bold, dim, green, yellow, cyan }
    : { bold: plain, dim: plain, green: plain, yellow: plain, cyan: plain }

  const maxBranch = Math.max(...worktrees.map((w) => w.branch.length), 6)
  const maxPath = Math.max(...worktrees.map((w) => w.path.length), 4)
  const lines = [
    `  ${style.bold(padEnd("Branch", maxBranch + 2))} ${style.bold(padEnd("Path", maxPath + 2))} ${style.bold("Status")}`,
  ]

  for (const wt of worktrees) {
    const marker = wt.isMain ? style.cyan("*") : " "
    const branchStr = wt.isMain ? style.cyan(padEnd(wt.branch, maxBranch + 2)) : padEnd(wt.branch, maxBranch + 2)
    const pathStr = style.dim(padEnd(wt.path, maxPath + 2))

    let status: string
    if (wt.isBare) {
      status = style.dim("bare")
    } else if (wt.isDirty) {
      status = style.yellow(`dirty (${wt.modifiedCount} files)`)
    } else {
      status = style.green("clean")
    }

    lines.push(`${marker} ${branchStr} ${pathStr} ${status}`)
  }

  return lines
}

export const listHandler = () =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const worktrees = yield* git.list()

    for (const line of renderWorktreeList(worktrees)) {
      yield* Console.log(line)
    }
  }).pipe(
    Effect.catchAll((e) => fail(`Error: ${"message" in e ? e.message : String(e)}`)),
  )
