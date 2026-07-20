# card_game

This repo started as **Transcendence** — a real-time multiplayer UNO game built as a 42 school final project. It's now the foundation for a new card game project; the stack below reflects what's actually running today and will keep evolving as that new project takes shape.

---

## The New Game

**Status: tech-stack foundation done, game engine not started yet.** See
[`ROADMAP.md`](ROADMAP.md) for the living progress checklist — that's the
place to check what's actually done vs. still pending.

A two-player, turn-based card game with creatures, resources, and combat —
deliberately starting small (a 5-card MVP pool, no deck building, no
matchmaking) rather than "Magic: The Gathering online." Theme isn't decided
yet. Full ruleset and the intended engine architecture:
[`docs/game-design/rules.md`](docs/game-design/rules.md).

The strategy: reuse this repo's multiplayer/auth/infra plumbing as-is (it
already works — rooms, sessions, reconnect, match history) and build a new
game engine on top of it. The tech-stack work below is that reused
foundation; what's actually new is the game engine itself, which hasn't
been started.

---

## Acknowledgments

The original multiplayer UNO game — auth system, real-time game engine, room/socket layer, and Docker infrastructure — was built collaboratively by **grial**, **ilazar**, **jslusark**, and **wlucke** as part of the 42 school common core. This fork continues development as a solo project, using that work as its foundation.

- Original repository: [42-Hitchhikers-Collective/transcendence](https://github.com/42-Hitchhikers-Collective/transcendence)

---

## Technical Stack

### Architecture

```
Browser ──HTTPS──▶ NGINX ──proxy──▶ Fastify API (:3000)
                         │
                         ├──proxy──▶ Vite Dev Server (:5173)
                         │
                         └──WSS──▶ Socket.IO (via /socket.io/)
                                    │
                                    └──▶ PostgreSQL (:5432)
```

Flow: browser → `https://localhost:8443` → NGINX terminates TLS → proxies REST to `api`, WebSocket upgrades to `api`, static/SPA requests to `web`. `api` queries `db` over the internal Docker network. Nothing except NGINX is reachable from outside the container.

### Frontend

| Technology                | Purpose                                         |
| -------------------------- | ------------------------------------------------ |
| **React 19**               | Component-based library for the SPA               |
| **TypeScript 5**           | Type-safe development                             |
| **Vite 7**                 | Dev server + build tool                           |
| **TailwindCSS 4**          | CSS library                                       |
| **shadcn/ui + Radix UI**   | The one component system — components live in the repo (`shared/components/ui/`), not a black-box package |
| **Lucide React**           | Icons (shadcn's configured default)               |
| **React Router v7**        | Client-side routing                               |
| **Phaser 3.90**            | 2D game canvas (board, cards, drag & drop)        |
| **React Hook Form + Zod**  | Form handling + schema validation                 |
| **Motion**                 | Animations                                        |
| **Sonner**                 | Toast notifications                               |
| **next-themes**            | Dark mode                                         |

### Backend

| Technology               | Purpose                                           |
| ------------------------ | -------------------------------------------------- |
| **Fastify 5**             | HTTP server — high performance, TypeScript-native   |
| **Socket.IO 4**           | Real-time bidirectional communication               |
| **Prisma 6**              | ORM — type-safe database access                     |
| **Better Auth**           | Session-based authentication (email + password) — owns its own Prisma-backed `User`/`Session`/`Account` tables, sets the HttpOnly session cookie |
| **Zod + fastify-type-provider-zod** | Schema validation infra, wired up globally (`server.ts`) — not yet used by any route |
| **sharp**                 | Image processing (avatar validation)                |
| **@fastify/rate-limit**   | Brute-force protection (opt-in per route, e.g. avatar upload) |
| **pino**                  | Structured logging (`app.log` / `src/logger.ts`)    |
| **ESLint + typescript-eslint** | Linting, including `no-floating-promises` for the async/socket-heavy handler layer |

### Database

**PostgreSQL 16** was chosen for:

- ACID compliance (game results must be accurate)
- JSON support (flexible game state storage)
- Strong Prisma ORM support
- Reliability and maturity

### Infrastructure

| Technology         | Purpose                                                  |
| ------------------- | ---------------------------------------------------------- |
| **NGINX**           | Reverse proxy + TLS termination + static file serving       |
| **Docker Compose**  | Container orchestration — 4 services on a bridge network    |
| **OpenSSL**         | Self-signed certificates for local HTTPS                    |

### Major Technical Choices

| Choice                        | Why                                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| **TLS termination at NGINX**   | Single encryption point, backend stays simple (plain HTTP internally)                     |
| **Better Auth over hand-rolled JWT** | Session refresh, HttpOnly+Secure+SameSite cookies, and a path to OAuth/password-reset/2FA later — without building and maintaining that by hand |
| **Shared types via plain TS + path aliases** | `packages/shared` (Socket.IO event maps, domain types) resolved via `@shared/*` by `tsc`, `tsx`, and Vite — no npm/pnpm workspace tooling or build step |
| **In-memory game state**       | A match is ephemeral, no need to persist every move to the DB                             |
| **Phaser canvas (not WebGL)**  | Canvas 2D is sufficient for a card game                                                   |
| **Route-level code-splitting** | `GamePage` (and Phaser) is lazy-loaded — login/profile pages don't pay for the game engine's bundle weight |
| **Prisma migrations**          | Full migration history ensures schema consistency across environments and rollback support |

---

## Docs & Tests

- [`ROADMAP.md`](ROADMAP.md) — living progress checklist for the new game
- [`docs/`](docs/) — game design (`docs/game-design/`), architecture notes (`docs/architecture/`), and local dev/tooling notes (`docs/dev-environment/`)
- [`tests/backend.sh`](tests/backend.sh) — integration test suite (auth, socket auth, room/game flow, chat, leaderboard) against a running stack
