#!/usr/bin/env bun
import { BunContext, BunRuntime } from "@effect/platform-bun"
import { ValidationError } from "@effect/cli"
import { Effect, Layer } from "effect"
import { cli } from "./cli.ts"
import { GitWorktreeService } from "./services/GitWorktree.ts"
import { SymlinkService } from "./services/Symlink.ts"
import { ConfigService } from "./services/Config.ts"
import { ProcessService } from "./services/Process.ts"

const AppLayer = Layer.mergeAll(
  GitWorktreeService.Default,
  SymlinkService.Default,
  ConfigService.Default,
).pipe(Layer.provideMerge(ProcessService.Default))

const MainLayer = Layer.merge(AppLayer, BunContext.layer)

cli(process.argv).pipe(
  Effect.provide(MainLayer),
  Effect.catchIf(
    ValidationError.isValidationError,
    (e) =>
      ValidationError.isHelpRequested(e)
        ? Effect.void
        : Effect.sync(() => { process.exitCode = 1 }),
  ),
  BunRuntime.runMain,
)
