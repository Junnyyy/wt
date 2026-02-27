import React from "react"
import { Text } from "ink"
import type { WorktreeInfo } from "../../types/index.ts"

interface Props {
  worktree: WorktreeInfo
}

export const StatusBadge: React.FC<Props> = ({ worktree }) => {
  if (worktree.isBare) {
    return <Text dimColor>bare</Text>
  }
  if (worktree.isDirty) {
    return <Text color="yellow">dirty ({worktree.modifiedCount})</Text>
  }
  return <Text color="green">clean</Text>
}
