export function shellHint(isTTY: boolean): string | null {
  if (!isTTY) return null
  return [
    "hint: wt cd prints the path but can't change your directory directly.",
    "      Run `wt shell-init` to set up your shell, or use: cd $(wt cd <branch>)",
  ].join("\n")
}
