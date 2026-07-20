# Rules — First Playable Milestone

The concrete ruleset for the new game's first playable version. See
[`ROADMAP.md`](../../ROADMAP.md) for what's built vs. still pending, and the
`game` file at the repo root for the fuller design-strategy notes this was
distilled from.

**Theme: dark fantasy** (matches the campfire concept art already in hand).
Card names below are placeholders in that direction — cheap to reskin later
since the engine only ever sees `CardDefinition` data, never a name.

---

## Match setup

- 2 players, 20 life each.
- 10-card fixed deck per player (same decklist for both sides — no deck
  building yet).
- Opening hand: 3 cards. First player does not draw on turn 1.
- First player determined randomly (or: room creator goes first — pick one
  when implementing, doesn't matter for the ruleset).

## Turn phases

```
START → DRAW → MAIN → ATTACK → BLOCK → COMBAT → SECOND_MAIN → END
```

## Resources

- Every player's max resource increases by 1 each turn (turn 1 = 1, turn 2 =
  2, ... capped at 10).
- Resource refills to max at the start of each turn.
- No resource "colors" or types — one pool, spend it on anything.

## The MVP card pool (5 cards total)

Kept intentionally tiny — the point of the first milestone is proving the
engine is correct, not content volume.

| Card | Type | Cost | Stats / Effect |
|---|---|---|---|
| Bone Rat | Creature | 1 | 1/1 |
| Feral Wolf | Creature | 2 | 2/2 |
| Cursed Knight | Creature | 3 | 3/3 |
| Withering Bolt | Spell | 2 | Deal 3 damage to any creature or player |
| Hearth Ward | Spell | 2 | Heal 5 life |

Deck composition: 2 copies of each of the 5 cards = the 10-card deck.

No keyword abilities yet (Guard/Charge/Shield-style keywords are a later
slice, once the base loop works — see ROADMAP.md).

## Combat

- A creature cannot **attack** the turn it's played (summoning sickness —
  this is what a later "Charge" keyword would override). It **can** block
  that same turn — sickness only restricts attacking.
- Attacker declares which of their creatures attack.
- Defender declares blockers (any untapped, non-attacking creature can
  block, including one played this turn; no other blocking restrictions
  yet).
- Unblocked attackers deal damage to the defending player.
- Blocked creatures deal damage to each other simultaneously.
- Damage resets at end of turn (no persistent damage marks across turns —
  simpler than tracking damage as a separate counter long-term).
- A creature dies when damage taken ≥ its health in the same combat.

## Win condition

- Reduce the opponent to 0 life, **or**
- the opponent attempts to draw from an empty deck ("deck-out") — they lose
  immediately, before any damage is dealt.

## Match entry

Room-name-based multiplayer — this already exists (`create_room`/
`join_room` over Socket.IO, see
[`auth-token-architecture.md`](../architecture/auth-token-architecture.md)
for how the socket layer authenticates). No matchmaking, no deck builder,
no accounts work needed — accounts already exist via Better Auth.

---

## Engine architecture notes

**Built** — see `packages/game-engine` (`createGame`/`applyAction`, 35 unit
tests). Carried over from the original design-strategy notes; kept here
since they held up as an accurate description of what got built, not just
forward-looking guidance anymore:

- **Game engine as a pure package** (`packages/game-engine`, alongside the
  existing `packages/shared`): rules, validation, combat resolution — no
  WebSocket/DB/React knowledge. `applyAction(gameState, action)` should be a
  pure function: same state + action always produces the same result.
  Makes it unit-testable and replayable without spinning up the server.
- **Definitions vs. instances**: a `CardDefinition` (the general "Fire Bolt
  deals 3 damage") is not the same as a `CardInstance` (this specific copy,
  in this specific zone, with this specific damage marked on it, in this
  specific match). Conflating them gets messy fast once there are duplicate
  cards or per-copy state.
- **Actions in, events out**: client sends an intention (`PLAY_CARD`,
  `DECLARE_ATTACKERS`, ...), server validates + applies it through the
  engine, engine produces events (`CARD_DRAWN`, `DAMAGE_DEALT`, ...). Events
  give you a log/replay/debugging for free and make animations easier to
  drive on the client (animate off the event, not off a state diff).
- **Server-authoritative, always**: the client never decides whether an
  action succeeded or how much damage happened. It sends intent, the server
  computes the result.
- **Filtered player views**: each player gets a view of `GameState` with the
  opponent's hand/deck order stripped to just counts. Otherwise anyone
  reading raw WebSocket frames can see the opponent's hand.
- **State versioning**: tag `GameState` with a `version` number, require
  actions to carry an `expectedVersion`, reject if it doesn't match, bump
  the version after every applied action. Cheap protection against
  duplicate clicks, stale clients, and reconnect races.

None of this needs to be decided precisely before starting — it's a
direction, not a spec. The actual spec is the rules above.
