# Input Validation & Attack Prevention

How every input in the app is validated, and what attacks it prevents.

Auth (sign-up/sign-in/sign-out) is handled by [Better Auth](https://www.better-auth.com/)
as of the migration off hand-rolled JWTs — see
[`auth-token-architecture.md`](auth-token-architecture.md). Its own validation
and cookie/CSRF handling replaced the custom Fastify-schema + bcrypt approach
described in the old version of this doc; sections 1–2 and 7 below reflect
the current behavior.

---

## Validation Layers

Every user input passes through **two validation layers**:

```
User Input → [Frontend Validation] → [Backend Validation] → Application
```

- **Frontend** — instant feedback for the user (UX), but **never trusted** alone
- **Backend** — the real security gate. Auth endpoints get Better Auth's own
  validation; everything else validates inline in the route handler (no
  Fastify/Zod schema layer is wired up yet — see "Route-level input
  validation" in section 7)

---

## 1. Sign-in (`POST /api/auth/sign-in/email`)

| Layer | Validation |
|-------|-----------|
| **Frontend** | Email format (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), password ≥8 chars, **SQL injection pattern detection** blocks `'`, `"`, `;`, `=`, `\`, comment markers, SQL keywords |
| **Backend** | Better Auth's own request validation (email format, password present). Note: this project's `rateLimitPlugin` (`@fastify/rate-limit`) is registered with `global: false` and only opted into specific routes (e.g. avatar upload) — it does **not** cover `/api/auth/*`. Better Auth ships its own built-in rate limiting, which this project hasn't customized past its defaults |

### Frontend SQL injection detection

Before any form data reaches the server, a `hasSqlInjection()` function checks for:

| Category | Blocked patterns |
|----------|-----------------|
| SQL meta-characters | `'`, `"`, `;`, `=`, `\` |
| Comment markers | `--`, `/*`, `*/`, `#` |
| Tautologies | `OR 1=1`, `'1'='1`, `AND 1=1` |
| SQL keywords | `UNION`, `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`, `TRUNCATE`, `EXEC`, `GRANT`, `DECLARE` |
| System tables | `INFORMATION_SCHEMA`, `PG_CLASS`, `SYSOBJECTS` |
| Encoded injection | `0x...`, `CHAR(`, `CONCAT(`, `LOAD_FILE`, `INTO OUTFILE` |
| Filter evasion | `/**/`, `/*!*/` (comment-between-keywords bypass) |

> Passwords are **excluded** from this check — Better Auth hashes them with
> `scrypt` (Node's built-in `node:crypto`, not bcrypt) before they ever touch
> the database, making SQL injection in a password field meaningless.

### Prevents

| Attack | How |
|--------|-----|
| **SQL Injection** | Frontend blocks injection patterns + Prisma parameterized queries on backend — two-layer defense |
| **Brute Force** | Better Auth's built-in rate limiting (see note above — not this project's own `rateLimitPlugin`) |
| **XSS** | Input never rendered unsanitized; email is a string, not HTML |

---

## 2. Sign-up (`POST /api/auth/sign-up/email`)

| Layer | Validation |
|-------|-----------|
| **Frontend** | Email format, password ≥8 chars, username 1-20 chars, confirm password must match, **same SQL injection detection as sign-in** (excluding password) |
| **Backend** | Better Auth: `email` format, `password` ≥8 chars (`minPasswordLength: 8` in `auth.ts` — no complexity requirement beyond length). Duplicate email rejected (422). `username`/`avatarUrl` aren't Better Auth fields — a `databaseHooks.user.create.after` hook creates the app's own `Profile` row right after, see [`auth-token-architecture.md`](auth-token-architecture.md) |

### Prevents

| Attack | How |
|--------|-----|
| **Weak Passwords** | Minimum length only (≥8 chars) — Better Auth's default `emailAndPassword` config here doesn't require digit/upper/lowercase mix like the old Fastify schema did |
| **Email Enumeration** | Sign-in gives a generic "Invalid email or password" (doesn't reveal whether the email exists). Sign-up is the opposite by design — it explicitly returns "User already exists" on a duplicate email, which is standard behavior for this kind of endpoint, not a bug |
| **XSS in Username** | **Not backend-enforced** — there's no character whitelist on `Profile.username` server-side anymore (the old regex lived in the now-deleted Fastify schema). Protection is entirely React's JSX auto-escaping when rendering `{username}`, which is real and sufficient against *stored* XSS, but a username like `<script>` is accepted and stored as-is — it just never executes because React never treats it as HTML |

---

## 3. Avatar Upload (`POST /api/profiles/me/avatar`)

| Layer | Validation |
|-------|-----------|
| **Frontend** | Only accepts `image/jpeg`, `image/png`, `image/webp`, max 2 MB |
| **Backend** | Auth required, rate limit 5/5min, MIME type check, 2 MB size limit, **image content validation via Sharp** (rejects non-images renamed to `.jpg`), filename derived from userId (prevents path traversal) |

### Prevents

| Attack | How |
|--------|-----|
| **Malicious File Upload** | MIME check + Sharp content validation — a `.php` file renamed to `.jpg` is rejected |
| **Path Traversal** | Filename is always `${userId}.${ext}` — no user-controlled path segments |
| **DoS via Large Uploads** | 2 MB limit + Nginx 5 MB global cap |
| **Brute Force Uploads** | Rate limit: 5 per 5 minutes per user |

---

## 4. Chat Messages (Socket: `send_msg`)

| Layer | Validation |
|-------|-----------|
| **Frontend** | `trim()` removes whitespace; empty messages aren't sent |
| **Backend** | Length check: 1–200 characters (`MAX_MSG_LENGTH`). Messages are in-memory only (no database) |

### Prevents

| Attack | How |
|--------|-----|
| **DoS (Message Flood)** | 200-char max per message prevents memory exhaustion |
| **SQL Injection** | Not applicable — messages never touch the database |
| **XSS** | React JSX auto-escapes `{msg.msg}`; system messages use predefined enum values, never raw user input |

---

## 5. Room Names (Socket: `create_room` / `join_room`)

| Layer | Validation |
|-------|-----------|
| **Frontend** | Regex `/^[\w-]{1,20}$/` (alphanumeric, underscores, hyphens, 1-20 chars) |
| **Backend** | Empty check, maxLength 20, duplicate check, regex `/^[a-zA-Z0-9\-_!?.]+$/` |

### Prevents

| Attack | How |
|--------|-----|
| **Injection in Room Names** | Strict character whitelist — no special chars that could be used for injection |
| **Resource Exhaustion** | 20-char limit prevents oversized room names |
| **Duplicate Room Names** | Backend deduplication check |

---

## 6. Game Events (Socket: `play_card`, `select_wild_color`)

| Event | Validation |
|-------|-----------|
| `play_card` | `cardIndex` must be a non-negative integer |
| `select_wild_color` | `color` must be one of `["red", "blue", "green", "yellow"]` |

### Prevents

| Attack | How |
|--------|-----|
| **Game State Corruption** | Invalid `cardIndex` rejected before reaching game logic |
| **Invalid Color Injection** | Only valid UNO colors accepted |
| **Prototype Pollution** | Type checking (`typeof cardIndex !== "number"`) prevents object injection |

---

## 7. All Routes — Global Protections

### Session Cookie Authentication (Better Auth)

Actual `Set-Cookie` header from a real sign-in (`curl -D -`):

```
set-cookie: __Secure-better-auth.session_token=...; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax
```

| Protection | How |
|-----------|-----|
| **Token Theft via XSS** | `HttpOnly` — JavaScript cannot read the cookie |
| **Token Interception** | `Secure` + the `__Secure-` name prefix — browsers refuse to even set this cookie over a non-HTTPS origin |
| **CSRF** | `SameSite=Lax` (not `Strict` — Better Auth's default) *plus* an explicit `Origin`-header check against `trustedOrigins` (configured in `auth.ts`) on state-changing requests. A request with a missing/wrong `Origin` gets a 403 regardless of the cookie — verified directly: `curl` without an `Origin` header gets `{"message":"Missing or null Origin"}` on sign-out |

`SameSite=Lax` alone is weaker than `Strict` against some cross-site GET
requests, which is why Better Auth backs it up with the `Origin` check rather
than relying on the cookie flag alone.

### Route-level input validation

`fastify-type-provider-zod` is registered globally (`server.ts`) but **no
route currently uses it** — same for Fastify's own `schema:` blocks, which
the old JWT-based auth routes used and this project's current routes don't.
Right now, non-auth routes (`routes/users.ts`, `routes/profiles.ts`) validate
inline (e.g. `if (!payload.sub) return reply.code(401)...`, MIME/size checks
in the avatar handler) rather than through a schema. Auth input validation is
Better Auth's own job (see section 1–2 above). Adding Zod schemas to
non-trivial routes as they're built is on `todo.md`.

### Prisma Parameterized Queries

All database queries use Prisma's ORM, which parameterizes inputs. Example:

```ts
// Safe — Prisma sends: SELECT * FROM "User" WHERE email = $1
await app.prisma.user.findUnique({ where: { email: input.email } });

// Dangerous (never do this):
// await app.prisma.$queryRaw`SELECT * FROM "User" WHERE email = '${input.email}'`;
```

---

## Attack Coverage Summary

| Attack | Prevented By |
|--------|-------------|
| SQL Injection | Prisma parameterized queries (all routes) |
| XSS (Stored) | React JSX auto-escaping + chat messages never stored in DB |
| XSS (Reflected) | Fastify JSON responses — no HTML rendering |
| CSRF | `SameSite=Lax` cookie + Better Auth's `Origin`-header check against `trustedOrigins` |
| Brute Force (auth) | Better Auth's built-in rate limiting (defaults, not customized here) |
| Brute Force (uploads) | This project's own rate limit: 5 req / 5 min per user (`profiles.ts`) |
| Path Traversal | Filename derived from userId, not user input |
| Malicious File Upload | MIME check + Sharp image validation |
| DoS (large payloads) | Nginx 5MB global cap + per-route size limits |
| Prototype Pollution | Type checks on socket event params |
| Game State Tampering | Parameter validation on all game events |
| Weak Passwords | Minimum length only (≥8 chars) — no complexity rule currently configured |

---

## Additional Protections

### CSRF Protection (cookie-based)

CSRF (Cross-Site Request Forgery) is an attack where `evil.com` tricks your browser into sending authenticated requests to our app — for example, a hidden `<form>` that POSTs to `/api/profiles/me/avatar`.

Better Auth's session cookie uses `SameSite=Lax`: a real cross-site `<form>` POST from `evil.com` still won't carry the cookie for most request types, but `Lax` is looser than `Strict` (some top-level GET navigations do still attach the cookie). Better Auth compensates with a second, explicit check — every state-changing request's `Origin` header is validated against `trustedOrigins` (configured in `auth.ts`), independent of the cookie's `SameSite` behavior:

```ts
// apps/api/src/auth.ts
trustedOrigins: [process.env.BETTER_AUTH_URL ?? "https://localhost:8443"],
```

Verified directly against the running server: a sign-out request with no `Origin` header gets `403 {"message":"Missing or null Origin"}`, regardless of whether the session cookie is valid.

**Coverage:**
- ✅ `SameSite=Lax` blocks the cookie on cross-site `POST`/form-based CSRF (the common case)
- ✅ The `Origin` check closes the gap `Lax` leaves open, independent of cookie behavior entirely
- ✅ Browser support for both mechanisms is universal (Chrome, Firefox, Safari, Edge)
- ✅ httpOnly cookies prevent token theft via XSS, which is the only scenario `sameSite` doesn't cover
- ⚠️ A dedicated CSRF token (header-based) would add defense-in-depth but is not required given the above

---

### Request Size Protection

Large request bodies can be used for denial-of-service attacks by exhausting server memory or bandwidth.

**Coverage:**
- ✅ **Nginx 5 MB cap** — `client_max_body_size 5m;` on all `/api/` routes rejects oversized payloads at the reverse proxy before they reach Fastify
- ✅ **Fastify 1 MB default** — JSON body parser enforces a 1 MB limit for all non-upload endpoints
- ✅ **Avatar-specific 2 MB limit** — explicit size check in `/profiles/me/avatar` handler
- ⚠️ Per-route `client_max_body_size` in Nginx would allow finer-grained control, but the existing cascade (2 MB → 1 MB → 5 MB) covers all current use cases
