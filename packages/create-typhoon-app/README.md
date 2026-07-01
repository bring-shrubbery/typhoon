# create-typhoon-app

Scaffold a new [Typhoon](../../README.md) app — a Go backend and a Vite +
TypeScript frontend with end-to-end type safety, Postgres and Redis included.

```bash
npx create-typhoon-app my-app
cd my-app
npm run db:up   # Postgres + Redis (Docker)
npm run dev     # Go + Vite, hot reload
```

## What it does

1. Copies a template (default: `postgres-redis`).
2. Wires the Go module to the typhoon runtime and the frontend to the
   `@typhoon/*` packages.
3. Runs `npm install`, builds the `typhoon` CLI, and generates the typed client.
4. Initializes a git repository.

## Options

| Flag | Description |
|---|---|
| `--template <t>` | Template to use (default: `postgres-redis`) |
| `--no-install` | Skip `npm install` |
| `--no-gen` | Skip generating the typed client |
| `--no-git` | Skip `git init` |
| `-h`, `--help` | Show help |

## Requirements

Go 1.25+, Node 18+, Docker. Currently runs from a typhoon monorepo checkout;
published distribution is on the way.
