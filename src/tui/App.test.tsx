import { test, expect, describe } from "bun:test"
import React from "react"
import { render } from "ink-testing-library"
import { App } from "./App.tsx"
import type { WorktreeInfo, RemoveResult } from "../types/index.ts"

const mainWorktree: WorktreeInfo = {
  path: "/repo",
  branch: "main",
  head: "abc123",
  isMain: true,
  isBare: false,
  isDirty: false,
  modifiedCount: 0,
}

const featureWorktree: WorktreeInfo = {
  path: "/repo/.worktrees/feature",
  branch: "feature",
  head: "def456",
  isMain: false,
  isBare: false,
  isDirty: false,
  modifiedCount: 0,
}

const dirtyWorktree: WorktreeInfo = {
  path: "/repo/.worktrees/dirty",
  branch: "dirty-branch",
  head: "ghi789",
  isMain: false,
  isBare: false,
  isDirty: true,
  modifiedCount: 3,
}

const noop = () => {}
const noopRemove = async (): Promise<RemoveResult> => ({ ok: true, worktrees: [] })

function wait(ms: number = 50): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

describe("App", () => {
  test("renders worktree list", () => {
    const { lastFrame } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={noopRemove}
        onNavigate={noop}
      />,
    )
    const frame = lastFrame()
    expect(frame).toContain("main")
    expect(frame).toContain("feature")
  })

  test("d key on non-main worktree shows confirm dialog", async () => {
    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={noopRemove}
        onNavigate={noop}
      />,
    )
    // Move to feature worktree
    stdin.write("j")
    await wait()
    // Press d to remove
    stdin.write("d")
    await wait()

    const frame = lastFrame()
    expect(frame).toContain("Remove worktree 'feature'")
  })

  test("dirty worktree shows prominent warning in confirm dialog", async () => {
    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, dirtyWorktree]}
        onRemove={noopRemove}
        onNavigate={noop}
      />,
    )
    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()

    const frame = lastFrame()
    expect(frame).toContain("WARNING")
    expect(frame).toContain("uncommitted changes that will be permanently lost")
  })

  test("confirming remove calls onRemove and updates list", async () => {
    let removedBranch = ""
    let removedForce = false

    const onRemove = async (branch: string, force: boolean): Promise<RemoveResult> => {
      removedBranch = branch
      removedForce = force
      return { ok: true, worktrees: [mainWorktree] }
    }

    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    // Select feature worktree and trigger remove
    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    expect(removedBranch).toBe("feature")
    expect(removedForce).toBe(false)

    const frame = lastFrame()
    // Feature should be gone from the list
    expect(frame).not.toContain("feature")
    expect(frame).toContain("main")
  })

  test("confirming remove on dirty worktree passes force: true", async () => {
    let removedForce = false

    const onRemove = async (_branch: string, force: boolean): Promise<RemoveResult> => {
      removedForce = force
      return { ok: true, worktrees: [mainWorktree] }
    }

    const { stdin } = render(
      <App
        initialWorktrees={[mainWorktree, dirtyWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    expect(removedForce).toBe(true)
  })

  test("failed remove shows error message", async () => {
    const onRemove = async (): Promise<RemoveResult> => {
      return { ok: false, error: "Worktree has uncommitted changes" }
    }

    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    const frame = lastFrame()
    expect(frame).toContain("Worktree has uncommitted changes")
    expect(frame).toContain("Press any key to continue")
  })

  test("pressing any key dismisses error and returns to list", async () => {
    const onRemove = async (): Promise<RemoveResult> => {
      return { ok: false, error: "Some error" }
    }

    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    // Verify error is shown
    expect(lastFrame()).toContain("Some error")

    // Dismiss error
    stdin.write("x")
    await wait()

    const frame = lastFrame()
    expect(frame).not.toContain("Some error")
    expect(frame).toContain("feature")
  })

  test("cancelling remove returns to list", async () => {
    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={noopRemove}
        onNavigate={noop}
      />,
    )

    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()

    expect(lastFrame()).toContain("Remove worktree")

    stdin.write("n")
    await wait()

    const frame = lastFrame()
    expect(frame).not.toContain("Remove worktree")
    expect(frame).toContain("feature")
  })

  test("d key on main worktree does nothing", async () => {
    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={noopRemove}
        onNavigate={noop}
      />,
    )

    // Selected index starts at 0 (main)
    stdin.write("d")
    await wait()

    const frame = lastFrame()
    expect(frame).not.toContain("Remove worktree")
    expect(frame).not.toContain("WARNING")
  })

  test("selectedIndex clamps after removing last item", async () => {
    const onRemove = async (): Promise<RemoveResult> => {
      return { ok: true, worktrees: [mainWorktree] }
    }

    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    // Select feature (index 1) and remove it
    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    // Should still render without crashing — index clamped to 0
    const frame = lastFrame()
    expect(frame).toContain("main")
    expect(frame).not.toContain("feature")
  })

  test("onRemove rejection recovers to error mode instead of freezing", async () => {
    const onRemove = async (): Promise<RemoveResult> => {
      throw new Error("Effect defect: fiber interrupted")
    }

    const { lastFrame, stdin } = render(
      <App
        initialWorktrees={[mainWorktree, featureWorktree]}
        onRemove={onRemove}
        onNavigate={noop}
      />,
    )

    stdin.write("j")
    await wait()
    stdin.write("d")
    await wait()
    stdin.write("y")
    await wait()

    const frame = lastFrame()
    expect(frame).toContain("Effect defect: fiber interrupted")
    expect(frame).toContain("Press any key to continue")

    // Dismiss error — should return to list, not be frozen
    stdin.write("x")
    await wait()

    const recovered = lastFrame()
    expect(recovered).not.toContain("Effect defect")
    expect(recovered).toContain("feature")
  })
})
