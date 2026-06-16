import { Console, Effect } from "effect"

const SHELL_FUNCTION = `# wt shell integration — add to .zshrc or .bashrc
wt() {
  if [ "$1" = "cd" ]; then
    local dir
    dir=$(command wt cd "$2" 2>/dev/null)
    if [ -n "$dir" ]; then
      cd "$dir"
    else
      command wt cd "$2"
    fi
  elif [ $# -eq 0 ]; then
    local dir
    dir=$(WT_TUI=1 command wt)
    if [ -n "$dir" ] && [ -d "$dir" ]; then
      cd "$dir"
    fi
  else
    command wt "$@"
  fi
}`

export const shellInitHandler = () =>
  Effect.gen(function* () {
    const shell = process.env.SHELL ?? ""
    const rcFile = shell.endsWith("/zsh") ? ".zshrc" : ".bashrc"

    const output = SHELL_FUNCTION.replace(
      "add to .zshrc or .bashrc",
      `add to ${rcFile}`,
    )

    yield* Console.log(output)
  })
