import React, { useState, useCallback } from "react"
import { Box, Text, useInput, useApp } from "ink"
import type { WorktreeInfo, RemoveResult } from "../types/index.ts"
import { WorktreeList } from "./components/WorktreeList.tsx"
import { ActionBar } from "./components/ActionBar.tsx"
import { ConfirmDialog } from "./components/ConfirmDialog.tsx"

type Mode = "list" | "confirm-remove" | "removing" | "error"

export interface Props {
  initialWorktrees: WorktreeInfo[]
  onRemove: (branch: string, force: boolean) => Promise<RemoveResult>
  onNavigate: (path: string) => void
}

const actions = [
  { key: "j/k", label: "navigate" },
  { key: "enter", label: "cd" },
  { key: "d", label: "remove" },
  { key: "q", label: "quit" },
]

export const App: React.FC<Props> = ({ initialWorktrees, onRemove, onNavigate }) => {
  const { exit } = useApp()
  const [worktrees, setWorktrees] = useState<WorktreeInfo[]>(initialWorktrees)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [mode, setMode] = useState<Mode>("list")
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const selected = worktrees[selectedIndex]

  useInput((input, key) => {
    // Dismiss error on any key
    if (mode === "error") {
      setErrorMessage(null)
      setMode("list")
      return
    }

    // Ignore all input while removing
    if (mode !== "list") return

    if (input === "q" || (input === "c" && key.ctrl)) {
      exit()
      return
    }

    if (key.upArrow || input === "k") {
      setSelectedIndex((i) => Math.max(0, i - 1))
    }
    if (key.downArrow || input === "j") {
      setSelectedIndex((i) => Math.min(worktrees.length - 1, i + 1))
    }

    if (key.return && selected) {
      onNavigate(selected.path)
      exit()
    }

    if (input === "d" && selected && !selected.isMain) {
      setMode("confirm-remove")
    }
  })

  const handleConfirmRemove = useCallback(async () => {
    if (!selected) return
    setMode("removing")

    try {
      const result = await onRemove(selected.branch, selected.isDirty)

      if (result.ok) {
        setWorktrees(result.worktrees)
        setSelectedIndex((i) => Math.min(i, Math.max(0, result.worktrees.length - 1)))
        setMode("list")
      } else {
        setErrorMessage(result.error)
        setMode("error")
      }
    } catch (e: unknown) {
      setErrorMessage(`Unexpected error: ${e instanceof Error ? e.message : String(e)}`)
      setMode("error")
    }
  }, [selected, onRemove])

  const handleCancelRemove = useCallback(() => {
    setMode("list")
  }, [])

  return (
    <Box flexDirection="column" paddingX={1}>
      <Box marginBottom={1}>
        <Text bold>wt</Text>
        <Text dimColor> - worktree manager</Text>
      </Box>

      <WorktreeList
        worktrees={worktrees}
        selectedIndex={selectedIndex}
        onSelect={setSelectedIndex}
        active={mode === "list"}
      />

      {mode === "confirm-remove" && selected && (
        <ConfirmDialog
          message={selected.isDirty
            ? `WARNING: '${selected.branch}' has uncommitted changes that will be permanently lost. Force remove?`
            : `Remove worktree '${selected.branch}'?`
          }
          onConfirm={handleConfirmRemove}
          onCancel={handleCancelRemove}
        />
      )}

      {mode === "removing" && selected && (
        <Box marginTop={1}>
          <Text color="yellow">Removing '{selected.branch}'...</Text>
        </Box>
      )}

      {mode === "error" && errorMessage && (
        <Box marginTop={1} flexDirection="column">
          <Text color="red">{errorMessage}</Text>
          <Text dimColor>Press any key to continue</Text>
        </Box>
      )}

      {selected && mode === "list" && (
        <Box marginTop={1}>
          <Text dimColor>{selected.path}</Text>
        </Box>
      )}

      <ActionBar actions={actions} />
    </Box>
  )
}
