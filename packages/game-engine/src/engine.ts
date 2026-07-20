import { getCardDefinition } from "./cards";
import {
  IllegalActionError,
  type BlockAssignment,
  type GameAction,
  type GameEvent,
  type GamePhase,
  type GameState,
  type Zone,
} from "./types";

const MAX_RESOURCE = 10;

// Phases the engine resolves on its own, in between the phases that wait on
// a specific player action (MAIN/SECOND_MAIN wait on PLAY_CARD or
// ADVANCE_PHASE; ATTACK waits on DECLARE_ATTACKERS; BLOCK waits on
// DECLARE_BLOCKERS). Every applyAction call ends by cascading through
// whichever of these follow, so e.g. calling ADVANCE_PHASE from
// SECOND_MAIN takes you all the way to the opponent's MAIN phase (their
// START + DRAW happen automatically) in one call.
const AUTO_PHASES = new Set<GamePhase>(["START", "DRAW", "COMBAT", "END"]);

export function applyAction(
  state: GameState,
  action: GameAction,
): { state: GameState; events: GameEvent[] } {
  if (state.status !== "ACTIVE") {
    throw new IllegalActionError("Game is already finished");
  }
  if (state.version !== action.expectedVersion) {
    throw new IllegalActionError(
      `Stale action: expected version ${action.expectedVersion}, game is at version ${state.version}`,
    );
  }

  // Plain JSON clone rather than structuredClone: keeps this package free
  // of any DOM/Node-specific lib assumption, and GameState is plain
  // JSON-safe data (no Map/Set/Date/functions) so it round-trips exactly.
  const next: GameState = JSON.parse(JSON.stringify(state));
  const events: GameEvent[] = [];

  switch (action.type) {
    case "PLAY_CARD":
      playCard(next, action, events);
      break;
    case "DECLARE_ATTACKERS":
      declareAttackers(next, action, events);
      break;
    case "DECLARE_BLOCKERS":
      declareBlockers(next, action, events);
      break;
    case "ADVANCE_PHASE":
      advancePhase(next, action, events);
      break;
  }

  runAutomaticPhases(next, events);
  next.version += 1;
  return { state: next, events };
}

// --- Helpers ---------------------------------------------------------

function otherPlayerId(state: GameState, playerId: string): string {
  const other = Object.keys(state.players).find((id) => id !== playerId);
  if (!other) throw new Error("Game does not have two players");
  return other;
}

function requireActivePlayer(state: GameState, playerId: string) {
  if (state.activePlayerId !== playerId) {
    throw new IllegalActionError(`It is not ${playerId}'s turn`);
  }
}

function moveCard(state: GameState, cardInstanceId: string, zone: Zone) {
  const card = state.cards[cardInstanceId];
  const owner = state.players[card.ownerId];
  owner.hand = owner.hand.filter((id) => id !== cardInstanceId);
  owner.board = owner.board.filter((id) => id !== cardInstanceId);
  owner.graveyard = owner.graveyard.filter((id) => id !== cardInstanceId);
  owner.deck = owner.deck.filter((id) => id !== cardInstanceId);
  card.zone = zone;
  if (zone === "BOARD") owner.board.push(cardInstanceId);
  if (zone === "HAND") owner.hand.push(cardInstanceId);
  if (zone === "GRAVEYARD") owner.graveyard.push(cardInstanceId);
  if (zone === "DECK") owner.deck.push(cardInstanceId);
}

function dealDamageToCreature(state: GameState, cardInstanceId: string, amount: number, events: GameEvent[]) {
  const card = state.cards[cardInstanceId];
  if (!card || card.zone !== "BOARD") {
    throw new IllegalActionError(`Invalid damage target: ${cardInstanceId}`);
  }
  card.damage += amount;
  events.push({ type: "DAMAGE_DEALT", targetId: cardInstanceId, amount });
}

function dealDamageToPlayer(state: GameState, playerId: string, amount: number, events: GameEvent[]) {
  const player = state.players[playerId];
  if (!player) throw new IllegalActionError(`Invalid damage target: ${playerId}`);
  player.life -= amount;
  events.push({ type: "DAMAGE_DEALT", targetId: playerId, amount });
}

function checkCreatureDeaths(state: GameState, events: GameEvent[]) {
  for (const card of Object.values(state.cards)) {
    if (card.zone !== "BOARD") continue;
    const def = getCardDefinition(card.definitionId);
    if (def.type !== "CREATURE") continue;
    if (card.damage >= def.health) {
      moveCard(state, card.instanceId, "GRAVEYARD");
      events.push({ type: "CREATURE_DIED", cardInstanceId: card.instanceId });
    }
  }
}

function checkWinCondition(state: GameState, events: GameEvent[]) {
  if (state.status === "FINISHED") return;
  const dead = Object.values(state.players).filter((p) => p.life <= 0);
  if (dead.length === 0) return;

  state.status = "FINISHED";
  if (dead.length === 2) {
    // Mutual lethal in the same resolution — a draw, not an arbitrary pick.
    events.push({ type: "GAME_ENDED", reason: "LIFE_ZERO" });
    return;
  }
  state.winnerId = otherPlayerId(state, dead[0].id);
  events.push({ type: "GAME_ENDED", winnerId: state.winnerId, reason: "LIFE_ZERO" });
}

// --- Action handlers ---------------------------------------------------

function playCard(
  state: GameState,
  action: Extract<GameAction, { type: "PLAY_CARD" }>,
  events: GameEvent[],
) {
  requireActivePlayer(state, action.playerId);
  if (state.phase !== "MAIN" && state.phase !== "SECOND_MAIN") {
    throw new IllegalActionError(`Cannot play a card during ${state.phase}`);
  }

  const player = state.players[action.playerId];
  const card = state.cards[action.cardInstanceId];
  if (!card || card.ownerId !== action.playerId || card.zone !== "HAND") {
    throw new IllegalActionError(`Card is not in ${action.playerId}'s hand`);
  }

  const def = getCardDefinition(card.definitionId);
  if (def.cost > player.resource) {
    throw new IllegalActionError(`Not enough resource to play ${def.name}`);
  }
  player.resource -= def.cost;

  if (def.type === "CREATURE") {
    moveCard(state, card.instanceId, "BOARD");
    card.summoningSick = true;
    card.damage = 0;
    events.push({ type: "CARD_PLAYED", playerId: action.playerId, cardInstanceId: card.instanceId });
    events.push({ type: "CREATURE_SUMMONED", playerId: action.playerId, cardInstanceId: card.instanceId });
    return;
  }

  moveCard(state, card.instanceId, "GRAVEYARD");
  events.push({ type: "CARD_PLAYED", playerId: action.playerId, cardInstanceId: card.instanceId });

  if (def.effect.type === "DEAL_DAMAGE") {
    if (action.targetInstanceId) {
      dealDamageToCreature(state, action.targetInstanceId, def.effect.amount, events);
    } else if (action.targetPlayerId) {
      dealDamageToPlayer(state, action.targetPlayerId, def.effect.amount, events);
    } else {
      throw new IllegalActionError(`${def.name} requires a target`);
    }
    checkCreatureDeaths(state, events);
    checkWinCondition(state, events);
  } else {
    const targetPlayerId = action.targetPlayerId ?? action.playerId;
    const targetPlayer = state.players[targetPlayerId];
    if (!targetPlayer) throw new IllegalActionError(`Invalid heal target: ${targetPlayerId}`);
    targetPlayer.life += def.effect.amount;
    events.push({ type: "HEAL_APPLIED", playerId: targetPlayerId, amount: def.effect.amount });
  }
}

function declareAttackers(
  state: GameState,
  action: Extract<GameAction, { type: "DECLARE_ATTACKERS" }>,
  events: GameEvent[],
) {
  requireActivePlayer(state, action.playerId);
  if (state.phase !== "ATTACK") {
    throw new IllegalActionError(`Cannot declare attackers during ${state.phase}`);
  }

  const seen = new Set<string>();
  for (const id of action.attackerIds) {
    if (seen.has(id)) throw new IllegalActionError(`${id} declared as an attacker twice`);
    seen.add(id);
    const card = state.cards[id];
    if (!card || card.ownerId !== action.playerId || card.zone !== "BOARD") {
      throw new IllegalActionError(`Invalid attacker: ${id}`);
    }
    if (card.summoningSick) {
      throw new IllegalActionError("Creature cannot attack this turn");
    }
  }

  state.attackers = action.attackerIds;
  events.push({ type: "ATTACKERS_DECLARED", playerId: action.playerId, attackerIds: action.attackerIds });
  state.phase = "BLOCK";
  events.push({ type: "PHASE_CHANGED", phase: "BLOCK" });
}

function declareBlockers(
  state: GameState,
  action: Extract<GameAction, { type: "DECLARE_BLOCKERS" }>,
  events: GameEvent[],
) {
  const defenderId = otherPlayerId(state, state.activePlayerId);
  if (action.playerId !== defenderId) {
    throw new IllegalActionError(`${action.playerId} is not the defending player`);
  }
  if (state.phase !== "BLOCK") {
    throw new IllegalActionError(`Cannot declare blockers during ${state.phase}`);
  }

  const usedBlockers = new Set<string>();
  const blockedAttackers = new Set<string>();
  for (const { blockerId, attackerId } of action.assignments) {
    const blocker = state.cards[blockerId];
    if (!blocker || blocker.ownerId !== defenderId || blocker.zone !== "BOARD") {
      throw new IllegalActionError(`Invalid blocker: ${blockerId}`);
    }
    if (usedBlockers.has(blockerId)) {
      throw new IllegalActionError(`${blockerId} is already blocking`);
    }
    if (!state.attackers.includes(attackerId)) {
      throw new IllegalActionError(`${attackerId} is not attacking`);
    }
    if (blockedAttackers.has(attackerId)) {
      // Keep MVP combat 1:1 — gang-blocking would need explicit damage-
      // distribution rules that rules.md doesn't define yet.
      throw new IllegalActionError(`${attackerId} already has a blocker assigned`);
    }
    usedBlockers.add(blockerId);
    blockedAttackers.add(attackerId);
  }

  state.blocks = action.assignments;
  events.push({ type: "BLOCKERS_DECLARED", playerId: action.playerId, assignments: action.assignments });
  state.phase = "COMBAT";
  events.push({ type: "PHASE_CHANGED", phase: "COMBAT" });
}

function advancePhase(
  state: GameState,
  action: Extract<GameAction, { type: "ADVANCE_PHASE" }>,
  events: GameEvent[],
) {
  requireActivePlayer(state, action.playerId);
  if (state.phase !== "MAIN" && state.phase !== "SECOND_MAIN") {
    throw new IllegalActionError(`Cannot manually advance out of ${state.phase}`);
  }
  state.phase = state.phase === "MAIN" ? "ATTACK" : "END";
  events.push({ type: "PHASE_CHANGED", phase: state.phase });
}

// --- Automatic phase cascade --------------------------------------------

// Exported so createGame can run the initial START -> DRAW -> MAIN cascade
// before handing back the first state a caller can actually act on — there's
// no "action" to kick that off otherwise, since applyAction always requires
// one to process first.
export function runAutomaticPhases(state: GameState, events: GameEvent[]) {
  while (state.status === "ACTIVE" && AUTO_PHASES.has(state.phase)) {
    switch (state.phase) {
      case "START":
        runStartPhase(state, events);
        state.phase = "DRAW";
        break;
      case "DRAW":
        runDrawPhase(state, events);
        state.phase = "MAIN";
        break;
      case "COMBAT":
        runCombatPhase(state, events);
        state.phase = "SECOND_MAIN";
        break;
      case "END":
        runEndPhase(state, events);
        state.phase = "START";
        break;
    }
    if (state.status !== "ACTIVE") return;
    events.push({ type: "PHASE_CHANGED", phase: state.phase });
  }
}

function runStartPhase(state: GameState, events: GameEvent[]) {
  const player = state.players[state.activePlayerId];
  player.maxResource = Math.min(player.maxResource + 1, MAX_RESOURCE);
  player.resource = player.maxResource;
  // Summoning sickness clears once its controller's next turn begins, not
  // at the end of the turn it was played — this is where that happens.
  for (const cardId of player.board) {
    const card = state.cards[cardId];
    if (card) card.summoningSick = false;
  }
  events.push({ type: "TURN_STARTED", playerId: state.activePlayerId, turnNumber: state.turnNumber });
}

function runDrawPhase(state: GameState, events: GameEvent[]) {
  if (state.turnNumber === 1) return; // first player doesn't draw turn 1
  drawCard(state, state.activePlayerId, events);
}

function drawCard(state: GameState, playerId: string, events: GameEvent[]) {
  const player = state.players[playerId];
  const nextCardId = player.deck[0];
  if (!nextCardId) {
    state.status = "FINISHED";
    state.winnerId = otherPlayerId(state, playerId);
    events.push({ type: "DECK_OUT", playerId });
    events.push({ type: "GAME_ENDED", winnerId: state.winnerId, reason: "DECK_OUT" });
    return;
  }
  moveCard(state, nextCardId, "HAND");
  events.push({ type: "CARD_DRAWN", playerId, cardInstanceId: nextCardId });
}

function runCombatPhase(state: GameState, events: GameEvent[]) {
  const defenderId = otherPlayerId(state, state.activePlayerId);
  const blockByAttacker = new Map<string, BlockAssignment>(state.blocks.map((b) => [b.attackerId, b]));

  for (const attackerId of state.attackers) {
    const attackerCard = state.cards[attackerId];
    if (!attackerCard || attackerCard.zone !== "BOARD") continue;
    const attackerDef = getCardDefinition(attackerCard.definitionId);
    if (attackerDef.type !== "CREATURE") continue;

    const block = blockByAttacker.get(attackerId);
    if (!block) {
      dealDamageToPlayer(state, defenderId, attackerDef.attack, events);
      continue;
    }

    const blockerCard = state.cards[block.blockerId];
    if (!blockerCard || blockerCard.zone !== "BOARD") continue;
    const blockerDef = getCardDefinition(blockerCard.definitionId);
    if (blockerDef.type !== "CREATURE") continue;

    dealDamageToCreature(state, block.blockerId, attackerDef.attack, events);
    dealDamageToCreature(state, attackerId, blockerDef.attack, events);
  }

  checkCreatureDeaths(state, events);
  checkWinCondition(state, events);
  state.attackers = [];
  state.blocks = [];
}

function runEndPhase(state: GameState, _events: GameEvent[]) {
  for (const card of Object.values(state.cards)) {
    if (card.zone === "BOARD") card.damage = 0;
  }
  state.activePlayerId = otherPlayerId(state, state.activePlayerId);
  state.turnNumber += 1;
}
