import { STARTER_DECKLIST } from "./cards";
import { runAutomaticPhases } from "./engine";
import { nextRandom, shuffle } from "./rng";
import type { CardInstance, GameEvent, GameState, PlayerState } from "./types";

const STARTING_LIFE = 20;
const OPENING_HAND_SIZE = 3;

function buildDeckInstances(playerId: string): CardInstance[] {
  return STARTER_DECKLIST.map((definitionId, index) => ({
    // Deterministic from input data, not randomness — only shuffling needs
    // the seeded RNG. Two copies of the same definition still get distinct
    // instanceIds via the index.
    instanceId: `${playerId}-${definitionId}-${index}`,
    definitionId,
    ownerId: playerId,
    zone: "DECK",
    damage: 0,
    summoningSick: false,
  }));
}

function emptyPlayerState(id: string): PlayerState {
  return { id, life: STARTING_LIFE, resource: 0, maxResource: 0, deck: [], hand: [], board: [], graveyard: [] };
}

// Builds the starting state: shuffled 10-card decks, 3-card opening hands,
// first player chosen from the same seed (so the whole match is reproducible
// end to end from just player IDs + a seed). Also runs the initial
// START -> DRAW -> MAIN cascade before returning, since that's not
// triggered by any player action — without this, the returned state would
// sit at phase START with resource still 0 and nothing legal to do.
export function createGame(
  gameId: string,
  player1Id: string,
  player2Id: string,
  seed: number,
): { state: GameState; events: GameEvent[] } {
  const [firstPlayerRoll, seedAfterCoinFlip] = nextRandom(seed);
  const activePlayerId = firstPlayerRoll < 0.5 ? player1Id : player2Id;

  const cards: GameState["cards"] = {};
  const players: GameState["players"] = {};
  let rngState = seedAfterCoinFlip;

  for (const playerId of [player1Id, player2Id]) {
    const instances = buildDeckInstances(playerId);
    const { shuffled, nextSeed } = shuffle(instances, rngState);
    rngState = nextSeed;

    const opening = shuffled.slice(0, OPENING_HAND_SIZE);
    const remaining = shuffled.slice(OPENING_HAND_SIZE);

    for (const instance of opening) {
      instance.zone = "HAND";
      cards[instance.instanceId] = instance;
    }
    for (const instance of remaining) {
      cards[instance.instanceId] = instance;
    }

    players[playerId] = {
      ...emptyPlayerState(playerId),
      deck: remaining.map((c) => c.instanceId),
      hand: opening.map((c) => c.instanceId),
    };
  }

  const state: GameState = {
    id: gameId,
    version: 0,
    status: "ACTIVE",
    activePlayerId,
    phase: "START",
    turnNumber: 1,
    players,
    cards,
    attackers: [],
    blocks: [],
    rngState,
  };

  const events: GameEvent[] = [];
  runAutomaticPhases(state, events);
  return { state, events };
}
