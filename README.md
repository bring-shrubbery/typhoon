<h1 align="center">🌀 Typhoon</h1>

<p align="center">
  <b>The batteries-included, end-to-end typesafe framework for Go + TypeScript.</b><br>
  Go backend. Vite + TypeScript frontend. Postgres & Redis on day one.<br>
  <i>The Next.js + tRPC experience — for Go.</i>
</p>

---

Typhoon lets you write plain Go functions and call them from TypeScript with full
type safety and autocomplete — no IDL, no manual type syncing, no REST boilerplate.
Change a Go struct and your frontend stops compiling until you fix it.

```
npx create-typhoon-app my-app
cd my-app
npm run dev
```

That's it. You get a running full-stack todo app with:

- **Go backend** with typed RPC handlers (`typhoon.Query` / `typhoon.Exec`)
- **React + Vite frontend** with a generated, fully-typed client
- **Postgres** via `sqlc` + `pgx` — write SQL, get typed Go, get typed TS
- **Redis** for caching and real-time invalidation
- **Docker Compose** for Postgres + Redis — one command, zero config
- **Hot reload** across Go and TypeScript, with build errors in the browser

## Why Typhoon?

| | Typhoon |
|---|---|
| **Types** | One source of truth: your Go structs → TypeScript, automatically |
| **Wire** | Standard HTTP/JSON. Debuggable with `curl`. No custom protocol. |
| **Data** | Postgres (sqlc/pgx) + Redis wired in, migrations included |
| **DX** | Single `npm run dev`, hot reload both sides, typed client, real-time sync |
| **Client** | Tiny proxy-based client (<3KB). No per-endpoint codegen. |

Typhoon is a **fork of [tygor](https://github.com/ahimsalabs/tygor)** — it takes
tygor's excellent type-safe Go↔TS RPC core and wraps it in an opinionated,
batteries-included distribution: a scaffolding CLI, a production-shaped template,
and a data layer that works out of the box.

## Repository layout

```
typhoon/
├── typhoon/                  # Go runtime: App, Service, Query/Exec/Stream, LiveValue
├── typhoongen/               # Go → TypeScript generator
├── cmd/typhoon/              # `typhoon` CLI (gen / check / dev)
├── middleware/               # net/http middleware (CORS, logging)
├── internal/                 # discovery, runner, generator plumbing
├── packages/
│   ├── client/               # @typhoon/client — the TS runtime client
│   └── vite-plugin/          # @typhoon/vite-plugin — hot reload + devtools
├── create-typhoon-app/       # the `npx create-typhoon-app` scaffolder
└── templates/                # app templates (default: postgres + redis todo)
```

## Requirements

- **Go** 1.25+
- **Node** 18+
- **Docker** (for the Postgres + Redis dev services)

## Develop & validate

Working on Typhoon itself? One command validates the entire product — it builds
the packages, runs the Go tests, scaffolds a fresh app, and smoke-tests it
against real Postgres + Redis:

```bash
./scripts/e2e.sh     # or: make e2e   (needs Go, Node, Docker)
```

See [`AGENTS.md`](./AGENTS.md) for the full development workflow and `make help`
for individual targets.

## Documentation

- [`AGENTS.md`](./AGENTS.md) — how coding agents (and humans) build, run, and
  validate Typhoon and the apps it scaffolds.
- [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md)

## Status

Pre-release and evolving. Built on tygor, which is itself pre-release.

## License

MIT. Fork of [tygor](https://github.com/ahimsalabs/tygor) (© Ahimsa Labs).
Tiger/typhoon lineage acknowledged with thanks.
