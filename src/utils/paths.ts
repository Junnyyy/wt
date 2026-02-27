import { join } from "path"

/**
 * Sanitize a branch name into a safe directory name.
 * e.g. "feature/auth" -> "feature-auth"
 */
export const sanitizeBranchName = (branch: string): string =>
  branch
    .replace(/^refs\/heads\//, "")
    .replace(/\//g, "-")

/**
 * Resolve the full path for a new worktree.
 * Pattern: <repo-root>/<worktreeDir>/<sanitized-branch>
 */
export const resolveWorktreePath = (
  repoRoot: string,
  branch: string,
  worktreeDir: string = ".worktrees",
): string => join(repoRoot, worktreeDir, sanitizeBranchName(branch))
