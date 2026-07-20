# Docs

## [`game-design/`](game-design/)

The new game's actual design — not infrastructure. See
[`../ROADMAP.md`](../ROADMAP.md) for progress against this.

| Doc | Covers |
|---|---|
| [`rules.md`](game-design/rules.md) | Match setup, turn phases, resources, the MVP card pool, combat, and the intended engine architecture |

## [`architecture/`](architecture/)

How the app's code actually works.

| Doc | Covers |
|---|---|
| [`auth-token-architecture.md`](architecture/auth-token-architecture.md) | Better Auth setup: sessions, the Profile-creation hook, socket auth |
| [`api-concepts.md`](architecture/api-concepts.md) | Language/framework building blocks used in every route file (TS, Fastify, Prisma, Socket.IO) |
| [`frontend-routing.md`](architecture/frontend-routing.md) | Route table, `AuthGuard`, the `/game?room=` flow |
| [`input-validation.md`](architecture/input-validation.md) | What's validated where, and what attack each check actually prevents |
| [`secure-connections.md`](architecture/secure-connections.md) | Why TLS terminates at nginx, port mapping |

## [`dev-environment/`](dev-environment/)

Local dev setup and tooling — not application code.

| Doc | Covers |
|---|---|
| [`repo-structure.md`](dev-environment/repo-structure.md) | Directory layout, toolchain, local URLs |
| [`data-directory-layout.md`](dev-environment/data-directory-layout.md) | Why `data/` (avatars, postgres) lives at the repo root |
| [`make-and-docker-caching.md`](dev-environment/make-and-docker-caching.md) | What `make setup` actually does, browser cache gotchas |
| [`docker-relocate.md`](dev-environment/docker-relocate.md) | Moving Docker's data root to `goinfre` (school machines only) |
| [`testing-on-other-devices.md`](dev-environment/testing-on-other-devices.md) | Reaching the local stack from a phone/tablet on the same network |
