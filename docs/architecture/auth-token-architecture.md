# Auth Architecture

> **Last updated**: 2026-07-19 — migrated from a hand-rolled JWT/cookie system to [Better Auth](https://www.better-auth.com/).

Authentication is handled by **Better Auth**, a library that owns session/credential
storage, cookie issuance, and verification end-to-end. The app no longer signs or
verifies its own JWTs — it just asks Better Auth "is this request authenticated?"
and reads `session.user.id` from the answer.

Sessions are still HttpOnly cookies under the hood (same XSS/CSRF properties as
before), but the cookie name, rotation, and expiry are all managed by the library.

---

## 1. Backend — `src/auth.ts`

The `betterAuth()` instance is the single source of truth for the auth system:

```ts
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  secret: process.env.BETTER_AUTH_SECRET, // required — throws at import time if missing
  baseURL: process.env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  databaseHooks: {
    user: { create: { after: /* creates the app's Profile row */ } },
  },
});
```

- **`secret`** is read from `BETTER_AUTH_SECRET` at module-evaluation time — unlike
  the old JWT setup, it's a real `.env` value, not regenerated per container start.
  This means sessions now survive `make rebuild`, unlike before.
- **`emailAndPassword`** is the only sign-in method enabled. OAuth providers can be
  added later as additional Better Auth plugins/config without touching call sites.
- **`autoSignIn: true`** means `signUp.email` also logs the user in — no separate
  login call needed after registration.
- **`databaseHooks.user.create.after`** — Better Auth's `User` model only has
  `email`/`password`/`name`. The app's own `Profile` table (`username`,
  `avatarUrl`) is a separate concern, so a hook creates the `Profile` row right
  after Better Auth creates the `User`, using `name` as the initial `username`.
  This runs for every sign-up, real or seeded — everything downstream (socket
  auth, leaderboard, avatar upload) assumes a `Profile` exists for every `User`.

Better Auth owns its own `PrismaClient` instance here, kept separate from
`app.prisma` (`plugins/prisma.ts`) so auth bootstrap doesn't depend on Fastify
plugin registration order.

## 2. Backend — mounting Better Auth in Fastify (`plugins/auth.ts`)

Better Auth ships its own HTTP handler (`toNodeHandler`) that expects the raw,
unconsumed Node request stream — Fastify's default JSON body parser would
otherwise drain it first. The plugin is split in two so this override stays
scoped to just the auth routes:

```ts
async function authRoutesPlugin(app: FastifyInstance) {
  const authHandler = toNodeHandler(auth);
  app.addContentTypeParser("application/json", (_req, _payload, done) => done(null));
  app.all("/api/auth/*", async (request, reply) => {
    await authHandler(request.raw, reply.raw);
    reply.hijack();
  });
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest("user", undefined);
  await app.register(authRoutesPlugin); // NOT wrapped in fp() — stays encapsulated
  app.decorate("auth", async (request, reply) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) return reply.code(401).send({ error: "unauthorized" });
    request.user = { sub: session.user.id };
  });
});
```

`authRoutesPlugin` is registered as a plain (non-`fp`) sub-plugin, so its
`addContentTypeParser` override only applies inside that plugin's own
encapsulation context — sibling routes registered elsewhere still get normal
JSON body parsing.

Every protected route still uses the same `preHandler: [app.auth]` pattern as
before, and `request.user` is kept shaped like the old JWT payload
(`{ sub: userId }`) specifically so no route handler needed to change:

```ts
app.get("/me", { preHandler: [app.auth] }, async (request, reply) => {
  const payload = request.user as { sub?: string };
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  return reply.send({ user });
});
```

Everything under `/api/auth/*` (sign-up, sign-in, sign-out, session lookup,
cookie handling) is Better Auth's own routes — the app defines none of it.

## 3. Backend — Socket.IO auth (`socket/middleware/auth.ts`)

Same idea as the REST `auth` decorator, adapted for a raw socket handshake
instead of a Fastify request:

```ts
const session = await auth.api.getSession({
  headers: fromNodeHeaders(socket.handshake.headers),
});
if (!session) return next(new Error("unauthorized"));

const profile = await app.prisma.profile.findUnique({ where: { userId: session.user.id } });
if (!profile) return next(new Error("unauthorized"));

socket.userId = session.user.id;
socket.userName = profile.username;
socket.avatarUrl = profile.avatarUrl ?? "/avatars/default.png";
```

`fromNodeHeaders` adapts the raw handshake headers object into the `Headers`
shape Better Auth's API expects — no manual `Cookie` header parsing needed
(that was the old system's job; Better Auth's session lookup takes care of it
internally).

## 4. Frontend — `auth-client.ts`

```ts
export const authClient = createAuthClient();
```

No `baseURL`/`basePath` override: the app is same-origin (served through
nginx), and Better Auth's client already defaults to `/api/auth`, matching the
server's `basePath`.

## 5. Frontend — `AuthContext.tsx`

The context's public shape (`user`, `isAuthenticated`, `login`, `signup`,
`logout`, `refreshUser`) is unchanged from before — only the internals swapped
from raw `fetch()` calls to `authClient` methods:

```ts
await authClient.signIn.email({ email, password });   // login
await authClient.signUp.email({ email, password, name: username }); // signup
await authClient.signOut();                            // logout
```

`fetchUser()` still calls the app's own `GET /api/users/me` (not a Better Auth
endpoint) — that's the app-specific route that joins `User` + `Profile` +
leaderboard stats into the shape the frontend actually renders. Socket
connect/disconnect is still driven reactively off `isAuthenticated`, unchanged.

---

## 6. Files involved

| Layer | File | Role |
|---|---|---|
| **BE** | `apps/api/src/auth.ts` | `betterAuth()` config, Profile-creation hook |
| **BE** | `apps/api/src/plugins/auth.ts` | Mounts `/api/auth/*`, `app.auth` preHandler decorator |
| **BE** | `apps/api/src/socket/middleware/auth.ts` | Socket handshake auth via `auth.api.getSession` |
| **BE** | `apps/api/prisma/schema.prisma` | `User`/`Session`/`Account`/`Verification` models (Better Auth-owned) + app's `Profile` |
| **BE** | `.env.example` / `docker-compose.yml` | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` |
| **FE** | `apps/web/src/app/auth/auth-client.ts` | `createAuthClient()` instance |
| **FE** | `apps/web/src/app/auth/AuthContext.tsx` | Auth state, login/signup/logout, socket lifecycle |
| **FE** | `apps/web/src/socket/Socket.ts` | Socket.IO client, cookie sent via `withCredentials: true` |
