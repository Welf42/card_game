# Roadmap

Living progress tracker for the new card game. Check items off as they land.
See [`docs/game-design/rules.md`](docs/game-design/rules.md) for the actual
ruleset these slices build toward, and the `game` file at the repo root for
the fuller design-strategy notes this roadmap was distilled from.

The core strategy: **reuse the existing multiplayer/auth/infra plumbing,
build a brand-new game engine on top of it.** A lot of what Slices 2 and 3
below need (multiplayer transport, accounts, persistence, reconnect) is
already done — inherited from the codebase this project started as. What's
actually new work is almost entirely the game engine and its rules.

---

## Already have (inherited foundation)

- [x] Docker Compose + NGINX + TLS local dev environment
- [x] Fastify + Socket.IO server, Vite + React + Phaser client
- [x] Accounts: sign-up/sign-in/sign-out, sessions (Better Auth)
- [x] Room creation/joining over Socket.IO, server-authoritative rooms
- [x] Reconnect handling (drop timer, auto-rejoin on reconnect)
- [x] Match history persistence (`Game`/`GamePlayer` — schema currently
      N-player/placement-shaped from Uno, needs a 1v1 redesign, see below)
- [x] Shared types package (`packages/shared`) with typed Socket.IO events
- [x] Backend integration test suite (`tests/backend.sh`)
- [x] Code-split frontend bundle (Phaser only loads once a game starts)

## Slice 1 — Local deterministic engine (no network yet) ✅ done

The foundation everything else builds on. Nothing here touches sockets, DB,
or React.

- [x] Decide the actual theme — dark fantasy (see rules.md)
- [x] `packages/game-engine`: pure TS package, no WebSocket/DB/React imports
      (own `package.json` + `vitest`, independently testable)
- [x] `GameState`/`PlayerState`/`CardInstance`/`CardDefinition` types
- [x] The 5-card MVP pool as data (`src/cards.ts`, inside the engine package)
- [x] `applyAction(state, action)` — pure, deterministic (plain-JSON clone,
      no mutation of the input state; seeded PRNG for shuffling, no
      `Math.random()`)
- [x] Action validation (illegal turn actions, insufficient resources,
      invalid targets, stale `expectedVersion` all rejected before they
      touch state)
- [x] Turn/phase transitions (START → DRAW → MAIN → ATTACK → BLOCK → COMBAT
      → SECOND_MAIN → END), auto-cascading through the phases that don't
      need player input
- [x] Draw / play a creature / play a spell
- [x] Combat (attack, block, simultaneous damage, death, win condition,
      mutual-lethal draw, deck-out loss)
- [x] Engine unit tests — 35 tests across `rng`/`createGame`/`engine`,
      including the exact "creature can't attack the turn it's played"
      scenario from the original design notes

(Combat and the 2 MVP spell effects were folded into Slice 1 above, rather
than split out separately — they landed together with the rest of the
engine's first pass.)

## Slice 2 — Wire the engine into the existing multiplayer layer

The transport already exists (rooms, sockets, auth) — this slice replaces
Uno's `gameManager`/`gamelogic` with the new engine underneath it.

- [ ] New `ClientAction`/server-event types in `packages/shared` (replacing
      the Uno-specific `play_card`/`draw_card`/etc. event shapes)
- [ ] Server validates + applies actions through `game-engine`, broadcasts
      results — never trusts the client's own account of what happened
- [ ] Filtered player views (opponent's hand/deck order hidden — just counts)
- [ ] State versioning is already in the engine (`expectedVersion`) — just
      needs the server to actually pass/check it once this is wired up
- [ ] Event log surfaced to the client (drives animations off events, not
      off diffing state) — the engine already emits events, this is just
      piping them over the socket

## Slice 3 — Persistence, adapted

- [ ] Redesign `Game`/`GamePlayer` for 1v1 (explicit `player1Id`/`player2Id`/
      `winnerId` instead of the current N-player placement shape, which is
      inherited from Uno's free-for-all rooms and doesn't fit a 1v1 game)
- [ ] Match event log persisted (or at least the final result — decide how
      much replay fidelity matters for v1)
- [ ] Re-verify reconnect works against the new engine, not just the old one

## Slice 4 — Presentation

- [ ] New Phaser scenes/rendering for the new card pool (current rendering
      is 100% Uno-specific — cards, colors, layout all need reworking)
- [ ] New card art (theme is dark fantasy — see rules.md)
- [ ] Replace `unocards_gemini.png`/`bg_center.png` placeholders with themed
      backgrounds (the campfire image, once it's in the repo)

---

## Explicitly not doing yet

Per the original design notes — revisit only once the above is solid:

- Deck building / collection
- Trading / card packs
- Matchmaking / ranked ratings
- Mobile support
- Advanced animations
- Generic card-scripting language (keep effects as structured data as long
  as possible)
- OAuth, password reset, 2FA (Better Auth supports adding these later
  without a rebuild — see `docs/architecture/auth-token-architecture.md`)
