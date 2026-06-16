import { Console, Effect, Option } from "effect"
import { GitWorktreeService } from "../services/GitWorktree.ts"
import { SymlinkService } from "../services/Symlink.ts"
import { ConfigService } from "../services/Config.ts"
import { ProcessService } from "../services/Process.ts"
import { green, dim, bold, yellow } from "../utils/format.ts"
import { fail } from "../utils/exit.ts"
import { addGitInfoExcludePatterns } from "../utils/git-exclude.ts"

export const addHandler = (branch: string, base: Option.Option<string>) =>
  Effect.gen(function* () {
    const git = yield* GitWorktreeService
    const symlinks = yield* SymlinkService
    const config = yield* ConfigService
    const proc = yield* ProcessService

    const root = yield* git.getRepoRoot()
    const cfg = yield* config.load(root)
    const baseBranch = Option.getOrUndefined(base)

    yield* Console.log(`Creating worktree for branch ${bold(branch)}...`)

    const wt = yield* git.add(branch, baseBranch, cfg.worktree.dir)

    yield* addGitInfoExcludePatterns(wt.path, cfg.symlinks.patterns, proc)

    // Setup symlinks
    const results = yield* symlinks.setup(wt.path, root, cfg.symlinks.patterns)
    for (const r of results) {
      if (r.status === "linked") {
        yield* Console.log(`  ${green("+")} symlinked ${r.pattern}`)
      } else if (r.status === "skipped" && r.reason !== "source not found") {
        yield* Console.log(`  ${yellow("-")} skipped ${r.pattern}: ${r.reason}`)
      }
    }

    // Run post-create hook
    if (cfg.hooks.postCreate) {
      yield* Console.log(`  Running: ${dim(cfg.hooks.postCreate)}`)
      yield* proc.execInDir(wt.path, ["sh", "-c", cfg.hooks.postCreate]).pipe(
        Effect.catchAll((e) => Console.log(`  ${yellow("!")} post-create hook failed: ${e}`)),
      )
    }

    yield* Console.log(`\n${green("Created")} ${bold(branch)} at ${dim(wt.path)}`)
  }).pipe(
    Effect.catchAll((e: { message?: string; branch?: string }) =>
      fail(`Error: ${e.message ?? (e.branch ? `Worktree for '${e.branch}' already exists` : String(e))}`),
    ),
  )
