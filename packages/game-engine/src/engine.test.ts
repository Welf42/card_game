import { describe, expect, it } from "vitest";
import { applyAction } from "./engine";
import { IllegalActionError, type CardInstance, type GameState, type Zone } from "./types";

function makeTestState(overrides: Partial<GameState> = {}): GameState {
  const base: GameState = {
    id: "test-game",
    version: 0,
    status: "ACTIVE",
    activePlayerId: "p1",
    phase: "MAIN",
    turnNumber: 2, // turn 2+ by default so the turn-1 draw-skip doesn't interfere unless a test targets it directly
    players: {
      p1: { id: "p1", life: 20, resource: 0, maxResource: 0, deck: [], hand: [], board: [], graveyard: [] },
      p2: { id: "p2", life: 20, resource: 0, maxResource: 0, deck: [], hand: [], board: [], graveyard: [] },
    },
    cards: {},
    attackers: [],
    blocks: [],
    rngState: 1,
  };
  return { ...base, ...overrides };
}

function addCard(
  state: GameState,
  instanceId: string,
  definitionId: string,
  ownerId: string,
  zone: Zone,
  opts: Partial<Pick<CardInstance, "damage" | "summoningSick">> = {},
) {
  state.cards[instanceId] = {
    instanceId,
    definitionId,
    ownerId,
    zone,
    damage: opts.damage ?? 0,
    summoningSick: opts.summoningSick ?? false,
  };
  const player = state.players[ownerId];
  if (zone === "HAND") player.hand.push(instanceId);
  if (zone === "BOARD") player.board.push(instanceId);
  if (zone === "DECK") player.deck.push(instanceId);
  if (zone === "GRAVEYARD") player.graveyard.push(instanceId);
}

describe("applyAction — validation", () => {
  it("rejects a stale expectedVersion", () => {
    const state = makeTestState();
    expect(() =>
      applyAction(state, { type: "ADVANCE_PHASE", playerId: "p1", expectedVersion: 999 }),
    ).toThrow(IllegalActionError);
  });

  it("rejects an action from a player when it isn't their turn", () => {
    const state = makeTestState({ activePlayerId: "p1" });
    expect(() =>
      applyAction(state, { type: "ADVANCE_PHASE", playerId: "p2", expectedVersion: 0 }),
    ).toThrow(IllegalActionError);
  });

  it("rejects playing a card that is not in the player's hand", () => {
    const state = makeTestState();
    expect(() =>
      applyAction(state, {
        type: "PLAY_CARD",
        playerId: "p1",
        cardInstanceId: "nonexistent",
        expectedVersion: 0,
      }),
    ).toThrow(IllegalActionError);
  });

  it("rejects playing a card that costs more than available resource", () => {
    const state = makeTestState();
    state.players.p1.resource = 0;
    addCard(state, "wolf-1", "feral-wolf", "p1", "HAND"); // costs 2
    expect(() =>
      applyAction(state, {
        type: "PLAY_CARD",
        playerId: "p1",
        cardInstanceId: "wolf-1",
        expectedVersion: 0,
      }),
    ).toThrow(IllegalActionError);
  });

  it("rejects playing a card outside of MAIN/SECOND_MAIN", () => {
    const state = makeTestState({ phase: "ATTACK" });
    state.players.p1.resource = 5;
    addCard(state, "wolf-1", "feral-wolf", "p1", "HAND");
    expect(() =>
      applyAction(state, {
        type: "PLAY_CARD",
        playerId: "p1",
        cardInstanceId: "wolf-1",
        expectedVersion: 0,
      }),
    ).toThrow(IllegalActionError);
  });

  it("rejects DECLARE_BLOCKERS from anyone other than the defending player", () => {
    const state = makeTestState({ phase: "BLOCK", activePlayerId: "p1" });
    expect(() =>
      applyAction(state, {
        type: "DECLARE_BLOCKERS",
        playerId: "p1",
        assignments: [],
        expectedVersion: 0,
      }),
    ).toThrow(IllegalActionError);
  });
});

describe("summoning sickness", () => {
  it("does not allow a creature to attack on the turn it was played", () => {
    const state = makeTestState();
    state.players.p1.resource = 2;
    addCard(state, "wolf-1", "feral-wolf", "p1", "HAND");

    const afterPlay = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "wolf-1",
      expectedVersion: 0,
    }).state;
    const afterAdvance = applyAction(afterPlay, {
      type: "ADVANCE_PHASE",
      playerId: "p1",
      expectedVersion: afterPlay.version,
    }).state; // MAIN -> ATTACK

    expect(() =>
      applyAction(afterAdvance, {
        type: "DECLARE_ATTACKERS",
        playerId: "p1",
        attackerIds: ["wolf-1"],
        expectedVersion: afterAdvance.version,
      }),
    ).toThrow("Creature cannot attack this turn");
  });

  it("still allows a freshly-played creature to block", () => {
    const state = makeTestState({ phase: "ATTACK" });
    addCard(state, "attacker-1", "cursed-knight", "p1", "BOARD");
    addCard(state, "blocker-1", "feral-wolf", "p2", "BOARD", { summoningSick: true });

    const afterAttack = applyAction(state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: ["attacker-1"],
      expectedVersion: 0,
    }).state;

    const result = applyAction(afterAttack, {
      type: "DECLARE_BLOCKERS",
      playerId: "p2",
      assignments: [{ blockerId: "blocker-1", attackerId: "attacker-1" }],
      expectedVersion: afterAttack.version,
    });

    // Blocked — attacker takes the wolf's 2 damage instead of hitting the player.
    expect(result.state.players.p2.life).toBe(20);
    expect(result.state.cards["attacker-1"].damage).toBe(2);
  });
});

describe("phase cascade", () => {
  it("carries a full turn from MAIN to the opponent's MAIN in one chain of calls", () => {
    const state = makeTestState({ turnNumber: 2 });

    let result = applyAction(state, { type: "ADVANCE_PHASE", playerId: "p1", expectedVersion: 0 });
    expect(result.state.phase).toBe("ATTACK");

    result = applyAction(result.state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: [],
      expectedVersion: result.state.version,
    });
    expect(result.state.phase).toBe("BLOCK");

    result = applyAction(result.state, {
      type: "DECLARE_BLOCKERS",
      playerId: "p2",
      assignments: [],
      expectedVersion: result.state.version,
    });
    expect(result.state.phase).toBe("SECOND_MAIN"); // COMBAT auto-resolved through

    result = applyAction(result.state, {
      type: "ADVANCE_PHASE",
      playerId: "p1",
      expectedVersion: result.state.version,
    });
    // END -> START(p2) -> DRAW(p2) -> MAIN, all automatic
    expect(result.state.phase).toBe("MAIN");
    expect(result.state.activePlayerId).toBe("p2");
    expect(result.state.turnNumber).toBe(3);
    expect(result.state.players.p2.resource).toBe(1);
    expect(result.state.players.p2.maxResource).toBe(1);
  });

  it("caps maxResource at 10", () => {
    const state = makeTestState({ phase: "SECOND_MAIN", turnNumber: 5, activePlayerId: "p1" });
    state.players.p2.maxResource = 10;
    state.players.p2.resource = 3;

    const result = applyAction(state, {
      type: "ADVANCE_PHASE",
      playerId: "p1",
      expectedVersion: 0,
    });

    expect(result.state.players.p2.maxResource).toBe(10);
    expect(result.state.players.p2.resource).toBe(10);
  });

  it("clears damage marks at end of turn but keeps the creature alive if it survived", () => {
    const state = makeTestState({ phase: "SECOND_MAIN", turnNumber: 2 });
    addCard(state, "wolf-1", "feral-wolf", "p1", "BOARD", { damage: 1 }); // 2/2, took 1, survives

    const result = applyAction(state, {
      type: "ADVANCE_PHASE",
      playerId: "p1",
      expectedVersion: 0,
    });

    expect(result.state.cards["wolf-1"].zone).toBe("BOARD");
    expect(result.state.cards["wolf-1"].damage).toBe(0);
  });
});

describe("combat resolution", () => {
  it("deals damage to the defending player when an attacker is unblocked", () => {
    const state = makeTestState({ phase: "ATTACK" });
    addCard(state, "attacker-1", "cursed-knight", "p1", "BOARD"); // 3 attack

    let result = applyAction(state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: ["attacker-1"],
      expectedVersion: 0,
    });
    result = applyAction(result.state, {
      type: "DECLARE_BLOCKERS",
      playerId: "p2",
      assignments: [],
      expectedVersion: result.state.version,
    });

    expect(result.state.players.p2.life).toBe(17);
  });

  it("trades damage between attacker and blocker; the weaker one dies", () => {
    const state = makeTestState({ phase: "ATTACK" });
    addCard(state, "attacker-1", "cursed-knight", "p1", "BOARD"); // 3/3
    addCard(state, "blocker-1", "bone-rat", "p2", "BOARD"); // 1/1

    let result = applyAction(state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: ["attacker-1"],
      expectedVersion: 0,
    });
    result = applyAction(result.state, {
      type: "DECLARE_BLOCKERS",
      playerId: "p2",
      assignments: [{ blockerId: "blocker-1", attackerId: "attacker-1" }],
      expectedVersion: result.state.version,
    });

    expect(result.state.cards["blocker-1"].zone).toBe("GRAVEYARD");
    expect(result.state.cards["attacker-1"].zone).toBe("BOARD");
    expect(result.state.cards["attacker-1"].damage).toBe(1);
    expect(result.state.players.p2.life).toBe(20);
  });

  it("kills both creatures on mutually lethal combat damage", () => {
    const state = makeTestState({ phase: "ATTACK" });
    addCard(state, "attacker-1", "feral-wolf", "p1", "BOARD"); // 2/2
    addCard(state, "blocker-1", "feral-wolf", "p2", "BOARD"); // 2/2

    let result = applyAction(state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: ["attacker-1"],
      expectedVersion: 0,
    });
    result = applyAction(result.state, {
      type: "DECLARE_BLOCKERS",
      playerId: "p2",
      assignments: [{ blockerId: "blocker-1", attackerId: "attacker-1" }],
      expectedVersion: result.state.version,
    });

    expect(result.state.cards["attacker-1"].zone).toBe("GRAVEYARD");
    expect(result.state.cards["blocker-1"].zone).toBe("GRAVEYARD");
  });

  it("rejects gang-blocking (more than one blocker on the same attacker)", () => {
    const state = makeTestState({ phase: "ATTACK" });
    addCard(state, "attacker-1", "cursed-knight", "p1", "BOARD");
    addCard(state, "blocker-1", "bone-rat", "p2", "BOARD");
    addCard(state, "blocker-2", "bone-rat", "p2", "BOARD");

    const afterAttack = applyAction(state, {
      type: "DECLARE_ATTACKERS",
      playerId: "p1",
      attackerIds: ["attacker-1"],
      expectedVersion: 0,
    }).state;

    expect(() =>
      applyAction(afterAttack, {
        type: "DECLARE_BLOCKERS",
        playerId: "p2",
        assignments: [
          { blockerId: "blocker-1", attackerId: "attacker-1" },
          { blockerId: "blocker-2", attackerId: "attacker-1" },
        ],
        expectedVersion: afterAttack.version,
      }),
    ).toThrow(IllegalActionError);
  });
});

describe("spells", () => {
  it("Withering Bolt deals 3 damage to a targeted creature", () => {
    const state = makeTestState();
    state.players.p1.resource = 2;
    addCard(state, "bolt-1", "withering-bolt", "p1", "HAND");
    addCard(state, "target-1", "bone-rat", "p2", "BOARD"); // 1/1

    const result = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "bolt-1",
      targetInstanceId: "target-1",
      expectedVersion: 0,
    });

    expect(result.state.cards["target-1"].zone).toBe("GRAVEYARD");
    expect(result.state.cards["bolt-1"].zone).toBe("GRAVEYARD");
  });

  it("Withering Bolt can target the opposing player directly", () => {
    const state = makeTestState();
    state.players.p1.resource = 2;
    addCard(state, "bolt-1", "withering-bolt", "p1", "HAND");

    const result = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "bolt-1",
      targetPlayerId: "p2",
      expectedVersion: 0,
    });

    expect(result.state.players.p2.life).toBe(17);
  });

  it("Hearth Ward heals 5 life", () => {
    const state = makeTestState();
    state.players.p1.resource = 2;
    state.players.p1.life = 10;
    addCard(state, "ward-1", "hearth-ward", "p1", "HAND");

    const result = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "ward-1",
      expectedVersion: 0,
    });

    expect(result.state.players.p1.life).toBe(15);
  });
});

describe("win condition", () => {
  it("ends the game when a player's life reaches 0", () => {
    const state = makeTestState();
    state.players.p2.life = 3;
    state.players.p1.resource = 2;
    addCard(state, "bolt-1", "withering-bolt", "p1", "HAND");

    const result = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "bolt-1",
      targetPlayerId: "p2",
      expectedVersion: 0,
    });

    expect(result.state.status).toBe("FINISHED");
    expect(result.state.winnerId).toBe("p1");
    expect(result.events.some((e) => e.type === "GAME_ENDED")).toBe(true);
  });

  it("is a draw (no winner) if both players are already at 0 life when a win-check runs", () => {
    const state = makeTestState();
    state.players.p1.life = 0;
    state.players.p2.life = 0;
    state.players.p1.resource = 2;
    addCard(state, "bolt-1", "withering-bolt", "p1", "HAND");
    addCard(state, "dummy-1", "bone-rat", "p2", "BOARD");

    const result = applyAction(state, {
      type: "PLAY_CARD",
      playerId: "p1",
      cardInstanceId: "bolt-1",
      targetInstanceId: "dummy-1",
      expectedVersion: 0,
    });

    expect(result.state.status).toBe("FINISHED");
    expect(result.state.winnerId).toBeUndefined();
  });

  it("a player loses immediately when they must draw from an empty deck", () => {
    const state = makeTestState({ phase: "SECOND_MAIN", turnNumber: 2, activePlayerId: "p1" });
    state.players.p2.deck = []; // p2 is about to become active with nothing left to draw

    const result = applyAction(state, {
      type: "ADVANCE_PHASE",
      playerId: "p1",
      expectedVersion: 0,
    });

    expect(result.state.status).toBe("FINISHED");
    expect(result.state.winnerId).toBe("p1");
    expect(result.events.some((e) => e.type === "DECK_OUT")).toBe(true);
  });
});
