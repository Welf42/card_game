# What `make setup` does

```make
setup: env certs clean prune
    $(MAKE) up
    # …waits for the DB to be healthy…
    $(MAKE) db-seed
```

- `env` — generates `.env` with fresh random credentials + `BETTER_AUTH_SECRET` (skipped if `.env` already exists)
- `certs` (→ `dirs`) — creates `data/postgres`, `data/avatars`, `nginx/certs`, then generates a self-signed HTTPS cert
- `clean` — `docker compose down -v --remove-orphans`: stops containers, removes **this project's** volumes (including the named `postgres_data` volume — actual Postgres data lives there, not in the `data/postgres` host directory, which is unmounted dead weight, see [`data-directory-layout.md`](data-directory-layout.md))
- `prune` — `docker system prune -a --volumes -f`: wipes **all** unused Docker resources on the machine, not just this project's. Rebuilds everything from scratch, so the first `make setup` after this is slow
- `up` — builds and starts all containers
- `db-seed` — runs `apps/api/prisma/seed.ts`

In short: a full nuke-and-rebuild, safe to run repeatedly. For a faster
non-destructive restart, use `make re` (stop/start, keeps data) or `make
rebuild` (wipes this project's volumes only, skips the system-wide prune).

## If the frontend looks stale after a rebuild

Vite's dev server (used in Docker for local dev) does browser-side module
caching. If a hard refresh (Cmd/Ctrl+Shift+R) doesn't pick up new code after
`make setup`, clear the browser's cache for `localhost:8443` — DevTools →
Application/Storage tab → "Clear site data" covers it in one click. This
project doesn't register a service worker, so there's nothing to unregister;
it's plain HTTP caching.
