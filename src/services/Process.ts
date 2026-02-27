import { Effect } from "effect"
import { ProcessError } from "../errors/index.ts"

export class ProcessService extends Effect.Service<ProcessService>()("ProcessService", {
  sync: () => ({
    exec: (args: string[]) =>
      Effect.tryPromise({
        try: async () => {
          const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" })
          const exitCode = await proc.exited
          const stdout = await new Response(proc.stdout).text()
          const stderr = await new Response(proc.stderr).text()
          if (exitCode !== 0) {
            throw { exitCode, stderr, stdout }
          }
          return stdout
        },
        catch: (e) =>
          new ProcessError({
            command: args.join(" "),
            cause: e,
          }),
      }),

    execInDir: (dir: string, args: string[]) =>
      Effect.tryPromise({
        try: async () => {
          const proc = Bun.spawn(args, { cwd: dir, stdout: "pipe", stderr: "pipe" })
          const exitCode = await proc.exited
          const stdout = await new Response(proc.stdout).text()
          const stderr = await new Response(proc.stderr).text()
          if (exitCode !== 0) {
            throw { exitCode, stderr, stdout }
          }
          return stdout
        },
        catch: (e) =>
          new ProcessError({
            command: `(in ${dir}) ${args.join(" ")}`,
            cause: e,
          }),
      }),
  }),
}) {}
