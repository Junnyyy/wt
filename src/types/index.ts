export interface WorktreeInfo {
  path: string
  branch: string
  head: string
  isMain: boolean
  isBare: boolean
  isDirty: boolean
  modifiedCount: number
}

export type RemoveResult =
  | { ok: true; worktrees: WorktreeInfo[] }
  | { ok: false; error: string }

export interface WtConfig {
  symlinks: {
    patterns: string[]
  }
  worktree: {
    dir: string
  }
  hooks: {
    postCreate: string
    preRemove: string
  }
}

export const defaultConfig: WtConfig = {
  symlinks: {
    patterns: ["node_modules", ".env", ".env.local"],
  },
  worktree: {
    dir: ".worktrees",
  },
  hooks: {
    postCreate: "",
    preRemove: "",
  },
}
