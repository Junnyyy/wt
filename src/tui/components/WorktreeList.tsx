import React, { useState } from "react"
import { Box, Text, useInput } from "ink"
import type { WorktreeInfo } from "../../types/index.ts"
import { StatusBadge } from "./StatusBadge.tsx"

interface Props {
  worktrees: WorktreeInfo[]
  selectedIndex: number
  onSelect: (index: number) => void
  active: boolean
}

export const WorktreeList: React.FC<Props> = ({ worktrees, selectedIndex, onSelect, active }) => {
  if (worktrees.length === 0) {
    return (
      <Box paddingY={1}>
        <Text dimColor>No worktrees found. Press </Text>
        <Text bold color="cyan">a</Text>
        <Text dimColor> to create one.</Text>
      </Box>
    )
  }

  const maxBranch = Math.max(...worktrees.map((w) => w.branch.length), 6)

  return (
    <Box flexDirection="column">
      {/* Header */}
      <Box gap={1} marginBottom={1}>
        <Text bold>{"  "}{pad("Branch", maxBranch)}</Text>
        <Text bold>Status</Text>
      </Box>

      {/* Rows */}
      {worktrees.map((wt, i) => {
        const isSelected = i === selectedIndex && active
        return (
          <Box key={wt.path} gap={1}>
            <Text color={isSelected ? "cyan" : undefined}>
              {isSelected ? "> " : "  "}
              {wt.isMain ? (
                <Text color="cyan">{pad(wt.branch, maxBranch)}</Text>
              ) : (
                <Text>{pad(wt.branch, maxBranch)}</Text>
              )}
            </Text>
            <StatusBadge worktree={wt} />
          </Box>
        )
      })}
    </Box>
  )
}

function pad(s: string, len: number): string {
  return s.padEnd(len)
}
