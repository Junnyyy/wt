import { test, expect } from "bun:test"

test("shell-init output contains the shell function wrapper", async () => {
  const proc = Bun.spawn(["bun", "run", "dev", "--", "shell-init"], {
    cwd: import.meta.dir + "/../..",
    stdout: "pipe",
    stderr: "pipe",
  })
  const output = await new Response(proc.stdout).text()
  await proc.exited

  expect(output).toContain("command wt")
  expect(output).toContain('cd "$dir"')
})

test("shell-init output contains comment header", async () => {
  const proc = Bun.spawn(["bun", "run", "dev", "--", "shell-init"], {
    cwd: import.meta.dir + "/../..",
    stdout: "pipe",
    stderr: "pipe",
  })
  const output = await new Response(proc.stdout).text()
  await proc.exited

  expect(output).toMatch(/\.(zshrc|bashrc)/)
})

test("shell-init output is valid shell syntax", async () => {
  const initProc = Bun.spawn(["bun", "run", "dev", "--", "shell-init"], {
    cwd: import.meta.dir + "/../..",
    stdout: "pipe",
    stderr: "pipe",
  })
  const output = await new Response(initProc.stdout).text()
  await initProc.exited

  const checkProc = Bun.spawn(["sh", "-n"], {
    stdin: new TextEncoder().encode(output),
    stdout: "pipe",
    stderr: "pipe",
  })
  const exitCode = await checkProc.exited
  expect(exitCode).toBe(0)
})

test("shell-init output handles wt cd, bare wt, and passthrough cases", async () => {
  const proc = Bun.spawn(["bun", "run", "dev", "--", "shell-init"], {
    cwd: import.meta.dir + "/../..",
    stdout: "pipe",
    stderr: "pipe",
  })
  const output = await new Response(proc.stdout).text()
  await proc.exited

  // wt cd <branch> case
  expect(output).toContain('"$1" = "cd"')
  // bare wt case
  expect(output).toContain("$# -eq 0")
  expect(output).toContain("WT_TUI=1 command wt")
  // passthrough case
  expect(output).toContain('command wt "$@"')
})
