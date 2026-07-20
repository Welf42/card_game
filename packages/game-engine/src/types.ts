// Card definitions — the general "what does this card do" data. Never mutated,
// never instance-specific. See docs/game-design/rules.md for the actual MVP pool.

export type CreatureDefinition = {
  id: string;
  name: string;
  type: "CREATURE";
  cost: number;
  attack: number;
  health: number;
};

export type SpellTarget = "ANY" | "PLAYER";

export type SpellEffect =
  | { type: "DEAL_DAMAGE"; amount: number; target: Extract<SpellTarget, "ANY"> }
  | { type: "HEAL"; amount: number; target: Extract<SpellTarget, "PLAYER"> };

export type SpellDefinition = {
  id: string;
  name: string;
  type: "SPELL";
  cost: number;
  effect: SpellEffect;
};

export type CardDefinition = CreatureDefinition | SpellDefinition;

// Card instances — one concrete copy of a definition, in a specific match.
// Duplicates of the same definition get distinct instanceIds.

export type Zone = "DECK" | "HAND" | "BOARD" | "GRAVEYARD";

export type CardInstance = {
  instanceId: string;
  definitionId: string;
  ownerId: string;
  zone: Zone;
  // Creature-only runtime fields. Unused (left at their defaults) for spells,
  // which never sit on the board — keeping one instance shape rather than a
  // union avoids re-narrowing "is this a creature instance" everywhere.
  damage: number;
  summoningSick: boolean;
};

export type GamePhase =
  | "START"
  | "DRAW"
  | "MAIN"
  | "ATTACK"
  | "BLOCK"
  | "COMBAT"
  | "SECOND_MAIN"
  | "END";

export type GameStatus = "ACTIVE" | "FINISHED";

export type PlayerState = {
  id: string;
  life: number;
  resource: number;
  maxResource: number;
  deck: string[]; // instanceIds, deck[0] is next to draw
  hand: string[];
  board: string[];
  graveyard: string[];
};

export type BlockAssignment = { blockerId: string; attackerId: string };

export type GameState = {
  id: string;
  version: number;
  status: GameStatus;
  activePlayerId: string;
  phase: GamePhase;
  turnNumber: number;
  players: Record<string, PlayerState>;
  cards: Record<string, CardInstance>;
  attackers: string[];
  blocks: BlockAssignment[];
  winnerId?: string;
  // Deterministic PRNG state (mulberry32) — see rng.ts. Carrying this in
  // GameState (rather than a module-level Math.random()) is what makes
  // applyAction a pure function: same state + action always produces the
  // same result, which is the whole point of the engine being replayable.
  rngState: number;
};

// Actions — what a client can ask the engine to do. expectedVersion guards
// against stale/duplicate/racing actions (see rules.md's engine architecture
// notes): the engine rejects an action if it doesn't match state.version.
export type GameAction =
  | {
      type: "PLAY_CARD";
      playerId: string;
      cardInstanceId: string;
      targetInstanceId?: string;
      targetPlayerId?: string;
      expectedVersion: number;
    }
  | {
      type: "DECLARE_ATTACKERS";
      playerId: string;
      attackerIds: string[];
      expectedVersion: number;
    }
  | {
      type: "DECLARE_BLOCKERS";
      playerId: string;
      assignments: BlockAssignment[];
      expectedVersion: number;
    }
  | { type: "ADVANCE_PHASE"; playerId: string; expectedVersion: number };

// Events — what actually happened, produced alongside the new state. Drives
// client animations/logs off events rather than diffing state.
export type GameEvent =
  | { type: "PHASE_CHANGED"; phase: GamePhase }
  | { type: "TURN_STARTED"; playerId: string; turnNumber: number }
  | { type: "CARD_DRAWN"; playerId: string; cardInstanceId: string }
  | { type: "DECK_OUT"; playerId: string }
  | { type: "CARD_PLAYED"; playerId: string; cardInstanceId: string }
  | { type: "CREATURE_SUMMONED"; playerId: string; cardInstanceId: string }
  | { type: "DAMAGE_DEALT"; targetId: string; amount: number }
  | { type: "HEAL_APPLIED"; playerId: string; amount: number }
  | { type: "CREATURE_DIED"; cardInstanceId: string }
  | { type: "ATTACKERS_DECLARED"; playerId: string; attackerIds: string[] }
  | { type: "BLOCKERS_DECLARED"; playerId: string; assignments: BlockAssignment[] }
  // winnerId is absent for a mutual-lethal draw (both players hit 0 life
  // from the same combat/effect resolution).
  | { type: "GAME_ENDED"; winnerId?: string; reason: "LIFE_ZERO" | "DECK_OUT" };

export class IllegalActionError extends Error {}
