import { describe, expect, it } from "vitest";
import { createGame } from "./createGame";

describe("createGame", () => {
  it("gives both players a 3-card opening hand and a 7-card remaining deck", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);

    for (const playerId of ["p1", "p2"]) {
      const player = state.players[playerId];
      expect(player.life).toBe(20);
      expect(player.hand).toHaveLength(3);
      expect(player.deck).toHaveLength(7);
      expect(player.board).toHaveLength(0);
      expect(player.graveyard).toHaveLength(0);
    }
  });

  it("runs the initial START->DRAW->MAIN cascade: active player has 1 resource, lands at MAIN", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);

    expect(state.phase).toBe("MAIN");
    const active = state.players[state.activePlayerId];
    expect(active.resource).toBe(1);
    expect(active.maxResource).toBe(1);
  });

  it("does not draw on turn 1 (the going-first player skips their opening draw)", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);
    // Still exactly the 3-card opening hand — no extra card from the DRAW phase.
    expect(state.players[state.activePlayerId].hand).toHaveLength(3);
  });

  it("leaves the non-active player untouched until their own turn", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);
    const otherId = Object.keys(state.players).find((id) => id !== state.activePlayerId)!;
    const other = state.players[otherId];
    expect(other.resource).toBe(0);
    expect(other.maxResource).toBe(0);
  });

  it("picks an active player who is one of the two players", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);
    expect(["p1", "p2"]).toContain(state.activePlayerId);
  });

  it("is deterministic: same seed produces the same deck order and first player", () => {
    const a = createGame("game-1", "p1", "p2", 555);
    const b = createGame("game-1", "p1", "p2", 555);
    expect(a.state.players.p1.hand).toEqual(b.state.players.p1.hand);
    expect(a.state.players.p1.deck).toEqual(b.state.players.p1.deck);
    expect(a.state.activePlayerId).toBe(b.state.activePlayerId);
  });

  it("gives every card instance a unique instanceId", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);
    const ids = Object.keys(state.cards);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(20); // 10 cards each, two players
  });

  it("starts at turn 1, version 0, status ACTIVE", () => {
    const { state } = createGame("game-1", "p1", "p2", 1);
    expect(state.turnNumber).toBe(1);
    expect(state.version).toBe(0);
    expect(state.status).toBe("ACTIVE");
  });
});
