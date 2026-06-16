import { Args, Command, Options } from "@effect/cli"
import { Console, Effect, Option } from "effect"
import { addHandler } from "./commands/add.ts"
import { listHandler } from "./commands/list.ts"
import { removeHandler } from "./commands/remove.ts"
import { cdHandler } from "./commands/cd.ts"
import { pruneHandler } from "./commands/prune.ts"
import { shellInitHandler } from "./commands/shell-init.ts"
import { tuiHandler } from "./commands/tui.ts"
import pkg from "../package.json"

export function shouldLaunchTui({
  stdoutIsTTY,
  stderrIsTTY,
  forceTui = false,
}: {
  stdoutIsTTY: boolean | undefined
  stderrIsTTY: boolean | undefined
  forceTui?: boolean
}): boolean {
  return stdoutIsTTY === true || (forceTui && stderrIsTTY === true)
}

// --- Arguments & Options ---

const branchArg = Args.text({ name: "branch" })
const forceFlag = Options.boolean("force").pipe(Options.withAlias("f"))
const baseOption = Options.text("base").pipe(Options.optional)

// --- Subcommands ---

const addCommand = Command.make(
  "add",
  { branch: branchArg, base: baseOption },
  ({ branch, base }) => addHandler(branch, base),
)

const listCommand = Command.make(
  "list",
  {},
  () => listHandler(),
)

const lsCommand = Command.make(
  "ls",
  {},
  () => listHandler(),
)

const removeCommand = Command.make(
  "rm",
  { branch: branchArg, force: forceFlag },
  ({ branch, force }) => removeHandler(branch, force),
)

const cdCommand = Command.make(
  "cd",
  { branch: branchArg },
  ({ branch }) => cdHandler(branch),
)

const pruneCommand = Command.make(
  "prune",
  {},
  () => pruneHandler(),
)

const shellInitCommand = Command.make(
  "shell-init",
  {},
  () => shellInitHandler(),
)

// --- Root command ---

const rootCommand = Command.make(
  "wt",
  {},
  () =>
    // If stdout is a TTY, launch interactive TUI; otherwise show list
    shouldLaunchTui({
      stdoutIsTTY: process.stdout.isTTY,
      stderrIsTTY: process.stderr.isTTY,
      forceTui: process.env.WT_TUI === "1",
    })
      ? tuiHandler()
      : listHandler(),
)

const command = rootCommand.pipe(
  Command.withSubcommands([addCommand, listCommand, lsCommand, removeCommand, cdCommand, pruneCommand, shellInitCommand]),
)

// --- Export CLI runner ---

export const cli = Command.run(command, {
  name: "wt",
  version: pkg.version,
})
