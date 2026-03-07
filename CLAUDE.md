Default to using Bun instead of Node.js.

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Use `bunx <package> <command>` instead of `npx <package> <command>`
- Bun automatically loads .env, so don't use dotenv.

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Frontend

Use HTML imports with `Bun.serve()`. Don't use `vite`. HTML imports fully support React, CSS, Tailwind.

Server:

```ts#index.ts
import index from "./index.html"

Bun.serve({
  routes: {
    "/": index,
    "/api/users/:id": {
      GET: (req) => {
        return new Response(JSON.stringify({ id: req.params.id }));
      },
    },
  },
  // optional websocket support
  websocket: {
    open: (ws) => {
      ws.send("Hello, world!");
    },
    message: (ws, message) => {
      ws.send(message);
    },
    close: (ws) => {
      // handle close
    }
  },
  development: {
    hmr: true,
    console: true,
  }
})
```

HTML files can import .tsx, .jsx or .js files directly and Bun's bundler will transpile & bundle automatically. `<link>` tags can point to stylesheets and Bun's CSS bundler will bundle.

```html#index.html
<html>
  <body>
    <h1>Hello, world!</h1>
    <script type="module" src="./frontend.tsx"></script>
  </body>
</html>
```

With the following `frontend.tsx`:

```tsx#frontend.tsx
import React from "react";
import { createRoot } from "react-dom/client";

// import .css files directly and it works
import './index.css';

const root = createRoot(document.body);

export default function Frontend() {
  return <h1>Hello, world!</h1>;
}

root.render(<Frontend />);
```

Then, run index.ts

```sh
bun --hot ./index.ts
```

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.mdx`.

## Project: wt (Worktree Manager)

### Architecture
- **Effect TS services** — `ProcessService`, `ConfigService`, `GitWorktreeService`, `SymlinkService`
- Services use `Effect.Service<T>()()` pattern with `sync:` or `effect:` + `dependencies:[]`
- All errors are `Data.TaggedError` classes in `src/errors/index.ts`
- Commands use `Effect.catchAll` for error handling (not `catchTags` — it causes type narrowing issues when error channels don't contain all tags)
- CLI uses `@effect/cli` with `Command.make` + `Command.withSubcommands`
- Entry point: `src/index.ts` — composes `AppLayer` + `BunContext.layer` into `MainLayer`

### Key commands
- `bun run dev` — run CLI directly
- `bun run typecheck` — type check
- `bun run build` — build standalone binary
- `bun run release <patch|minor|major>` — bump version, cross-compile darwin binaries, tag, push, and create GitHub release via `gh`

### Installation
- `bun run link` — source symlink to `~/.local/bin/wt` for development (instant changes)
- `bun run install:global` — compiled binary symlinked to `~/.local/bin/wt`
- `bun run uninstall` — removes `~/.local/bin/wt`
- Both methods target the same path so they are mutually exclusive

### Configuration
- `.wt.toml` in repo root (optional) — uses `smol-toml` for parsing
- Defaults: symlink `node_modules`, `.env`, `.env.local`; worktrees in `.worktrees/`

### TUI
- Ink v6 (React for CLI) — `src/tui/App.tsx` is root component
- Launched when `wt` is called with no subcommand and stdout is TTY
- Falls back to `list` output when piped/non-TTY

### Learnings
- `Bun.spawn()` is preferred over `Bun.$` for Effect service wrapping — gives explicit control over stdout/stderr/exitCode
- `Bun.file().exists()` doesn't work for directories — fallback to `lstat()` from `node:fs/promises`
- `Effect.catchTags` fails type-check if a tag handler is provided for a tag not in the error channel (becomes `never`) — use `Effect.catchAll` with discriminant checks instead
- `Layer.provideMerge` is needed when composing layers so dependent services are also available to command handlers
