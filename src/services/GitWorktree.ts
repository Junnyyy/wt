import { Effect } from "effect"
import { appendFile, mkdir, readFile } from "node:fs/promises"
import { dirname, isAbsolute, join, relative } from "path"
import { GitError, WorktreeNotFoundError, WorktreeExistsError, DirtyWorktreeError } from "../errors/index.ts"
import { ProcessService } from "./Process.ts"
import { resolveWorktreePath } from "../utils/paths.ts"
import type { WorktreeInfo } from "../types/index.ts"

export class GitWorktreeService extends Effect.Service<GitWorktreeService>()("GitWorktreeService", {
  effect: Effect.gen(function* () {
    const proc = yield* ProcessService

    const getRepoRoot = (): Effect.Effect<string, GitError> =>
      proc.exec(["git", "rev-parse", "--show-toplevel"]).pipe(
        Effect.map((s) => s.trim()),
        Effect.mapError((e) => new GitError({ message: "Not a git repository", command: "git rev-parse", cause: e })),
      )

    /** List worktrees without status enrichment (fast — no per-worktree git calls). */
    const listBasic = (): Effect.Effect<WorktreeInfo[], GitError> =>
      proc.exec(["git", "worktree", "list", "--porcelain"]).pipe(
        Effect.map(parseWorktreeList),
        Effect.mapError((e) => new GitError({ message: "Failed to list worktrees", command: "git worktree list", cause: e })),
      )

    /** List worktrees enriched with dirty status (runs git status per worktree). */
    const list = (): Effect.Effect<WorktreeInfo[], GitError> =>
      Effect.gen(function* () {
        const worktrees = yield* listBasic()

        const enriched = yield* Effect.forEach(worktrees, (wt) =>
          wt.isBare
            ? Effect.succeed(wt)
            : getStatus(wt.path).pipe(
                Effect.map(({ isDirty, modifiedCount }) => ({ ...wt, isDirty, modifiedCount })),
                Effect.catchAll(() => Effect.succeed(wt)),
              ),
        )
        return enriched
      })

    const add = (branch: string, baseBranch?: string, worktreeDir?: string): Effect.Effect<WorktreeInfo, GitError | WorktreeExistsError> =>
      Effect.gen(function* () {
        const root = yield* getRepoRoot()
        const wtPath = resolveWorktreePath(root, branch, worktreeDir)

        // Check if worktree already exists for this branch
        const existing = yield* listBasic()
        const found = existing.find((w) => w.branch === branch)
        if (found) {
          return yield* new WorktreeExistsError({ branch, path: found.path })
        }

        // Check if this is an existing branch or new
        const branchExists = yield* proc
          .exec(["git", "rev-parse", "--verify", `refs/heads/${branch}`])
          .pipe(
            Effect.map(() => true),
            Effect.catchAll(() => Effect.succeed(false)),
          )

        yield* ensureWorktreeDirExcluded(root, wtPath, proc)

        const args = branchExists
          ? ["git", "worktree", "add", wtPath, branch]
          : ["git", "worktree", "add", "-b", branch, wtPath, ...(baseBranch ? [baseBranch] : [])]

        yield* proc.exec(args).pipe(
          Effect.mapError((e) => new GitError({ message: `Failed to create worktree for '${branch}'`, command: args.join(" "), cause: e })),
        )

        return {
          path: wtPath,
          branch,
          head: "",
          isMain: false,
          isBare: false,
          isDirty: false,
          modifiedCount: 0,
        }
      })

    const remove = (branch: string, force: boolean = false): Effect.Effect<void, GitError | WorktreeNotFoundError | DirtyWorktreeError> =>
      Effect.gen(function* () {
        const worktrees = yield* list()
        const found = worktrees.find((w) => w.branch === branch)
        if (!found) {
          return yield* new WorktreeNotFoundError({ branch })
        }
        if (found.isMain) {
          return yield* new GitError({ message: "Cannot remove the main worktree" })
        }
        if (found.isDirty && !force) {
          return yield* new DirtyWorktreeError({ branch, path: found.path })
        }

        const args = ["git", "worktree", "remove", found.path, ...(force ? ["--force"] : [])]
        yield* proc.exec(args).pipe(
          Effect.mapError((e) => new GitError({ message: `Failed to remove worktree '${branch}'`, command: args.join(" "), cause: e })),
        )
      })

    const prune = (): Effect.Effect<string, GitError> =>
      proc.exec(["git", "worktree", "prune", "-v"]).pipe(
        Effect.mapError((e) => new GitError({ message: "Failed to prune worktrees", command: "git worktree prune", cause: e })),
      )

    const getStatus = (path: string): Effect.Effect<{ isDirty: boolean; modifiedCount: number }, GitError> =>
      proc.execInDir(path, ["git", "status", "--porcelain"]).pipe(
        Effect.map((output) => {
          const lines = output.trim().split("\n").filter((l) => l.length > 0)
          return { isDirty: lines.length > 0, modifiedCount: lines.length }
        }),
        Effect.mapError((e) => new GitError({ message: "Failed to get status", command: "git status", cause: e })),
      )

    return {
      getRepoRoot,
      listBasic,
      list,
      add,
      remove,
      prune,
      getStatus,
    }
  }),
  dependencies: [ProcessService.Default],
}) {}

function ensureWorktreeDirExcluded(root: string, wtPath: string, proc: ProcessService): Effect.Effect<void, GitError> {
  const worktreeDir = relative(root, dirname(wtPath)).replace(/\\/g, "/")
  if (!worktreeDir || worktreeDir.startsWith("..") || isAbsolute(worktreeDir)) {
    return Effect.void
  }

  const pattern = worktreeDir.endsWith("/") ? worktreeDir : `${worktreeDir}/`

  return Effect.gen(function* () {
    const excludePath = yield* proc.execInDir(root, ["git", "rev-parse", "--git-path", "info/exclude"]).pipe(
      Effect.map((path) => {
        const trimmed = path.trim()
        return isAbsolute(trimmed) ? trimmed : join(root, trimmed)
      }),
      Effect.mapError((cause) =>
        new GitError({
          message: "Failed to resolve git exclude path",
          command: "git rev-parse --git-path info/exclude",
          cause,
        }),
      ),
    )

    yield* Effect.tryPromise({
      try: async () => {
        await mkdir(dirname(excludePath), { recursive: true })
        const existing = await readFile(excludePath, "utf-8").catch(() => "")
        const lines = existing.split(/\r?\n/)
        if (lines.includes(pattern)) return

        const prefix = existing.length === 0 || existing.endsWith("\n") ? "" : "\n"
        await appendFile(excludePath, `${prefix}${pattern}\n`)
      },
      catch: (cause) =>
        new GitError({
          message: `Failed to exclude managed worktree directory '${pattern}'`,
          command: "git info exclude",
          cause,
        }),
    })
  })
}

export function parseWorktreeList(output: string): WorktreeInfo[] {
  if (!output.trim()) return []

  const blocks = output.trim().split("\n\n")
  let isFirst = true

  return blocks.map((block) => {
    const lines = block.split("\n")
    const path = lines.find((l) => l.startsWith("worktree "))?.slice(9) ?? ""
    const head = lines.find((l) => l.startsWith("HEAD "))?.slice(5) ?? ""
    const branchLine = lines.find((l) => l.startsWith("branch "))
    const branch = branchLine?.slice(7).replace("refs/heads/", "") ?? "(detached)"
    const isBare = lines.some((l) => l === "bare")
    const isMain = isFirst
    isFirst = false

    return { path, head, branch, isMain, isBare, isDirty: false, modifiedCount: 0 }
  })
}
