# Repo Structure

```
.
├── apps
│   ├── api                  # Fastify + Prisma + Socket.IO backend
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── prisma
│   │   │   ├── schema.prisma
│   │   │   ├── seed.ts
│   │   │   └── migrations
│   │   └── src
│   │       ├── server.ts    # entry point
│   │       ├── auth.ts      # Better Auth config
│   │       ├── routes/
│   │       ├── socket/
│   │       ├── gameManager/
│   │       └── gamelogic/
│   └── web                  # Vite + React + Phaser frontend
│       ├── Dockerfile
│       ├── package.json
│       └── src
├── packages
│   └── shared                # Types shared between apps/api and apps/web
│       └── src                 (plain TS source + path aliases, no build step —
│                                 see the shared-types note in the root README)
├── data                      # Bind-mounted volumes (avatars, postgres) —
│   ├── avatars                 see data-directory-layout.md for why this
│   └── postgres                lives at the root instead of inside apps/api
├── tests                     # Backend integration tests (bash + curl + node)
│   └── backend.sh              run this against a running stack
├── docs
│   └── resources              # This directory
├── nginx
│   ├── certs
│   └── nginx.conf
├── docker-compose.yml
├── Makefile
└── README.md
```

## Toolchain

| Layer | Stack |
|---|---|
| Frontend | Vite + React + TypeScript + Phaser (game canvas) + shadcn/ui |
| Backend | Node.js + Fastify + Prisma + Socket.IO |
| Auth | Better Auth (see [`auth-token-architecture.md`](../architecture/auth-token-architecture.md)) |
| Database | PostgreSQL |
| Reverse Proxy | NGINX (HTTPS + routing for `/`, `/api`, `/socket.io`) |
| Infrastructure | Docker Compose |

## Local URLs

| What | URL |
|---|---|
| App | `https://localhost:8443/` |
| API health | `https://localhost:8443/api/health` |
| DB ping (via Prisma) | `https://localhost:8443/api/db/ping` |

Self-signed cert, so `curl` needs `-k` and the browser needs a one-time
security-warning click-through.
