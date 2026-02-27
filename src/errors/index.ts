import { Data } from "effect"

export class GitError extends Data.TaggedError("GitError")<{
  message: string
  command?: string
  exitCode?: number
  cause?: unknown
}> {}

export class ProcessError extends Data.TaggedError("ProcessError")<{
  command: string
  cause: unknown
}> {}

export class SymlinkError extends Data.TaggedError("SymlinkError")<{
  message: string
  source?: string
  target?: string
}> {}

export class ConfigError extends Data.TaggedError("ConfigError")<{
  message: string
  path?: string
}> {}

export class WorktreeNotFoundError extends Data.TaggedError("WorktreeNotFoundError")<{
  branch: string
}> {}

export class DirtyWorktreeError extends Data.TaggedError("DirtyWorktreeError")<{
  branch: string
  path: string
}> {}

export class WorktreeExistsError extends Data.TaggedError("WorktreeExistsError")<{
  branch: string
  path: string
}> {}
