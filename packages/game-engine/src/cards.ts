import type { CardDefinition } from "./types";

// The MVP pool — see docs/game-design/rules.md. Deliberately five cards:
// the point of the first milestone is proving the engine is correct, not
// content volume.
export const CARD_DEFINITIONS = {
  boneRat: {
    id: "bone-rat",
    name: "Bone Rat",
    type: "CREATURE",
    cost: 1,
    attack: 1,
    health: 1,
  },
  feralWolf: {
    id: "feral-wolf",
    name: "Feral Wolf",
    type: "CREATURE",
    cost: 2,
    attack: 2,
    health: 2,
  },
  cursedKnight: {
    id: "cursed-knight",
    name: "Cursed Knight",
    type: "CREATURE",
    cost: 3,
    attack: 3,
    health: 3,
  },
  witheringBolt: {
    id: "withering-bolt",
    name: "Withering Bolt",
    type: "SPELL",
    cost: 2,
    effect: { type: "DEAL_DAMAGE", amount: 3, target: "ANY" },
  },
  hearthWard: {
    id: "hearth-ward",
    name: "Hearth Ward",
    type: "SPELL",
    cost: 2,
    effect: { type: "HEAL", amount: 5, target: "PLAYER" },
  },
} satisfies Record<string, CardDefinition>;

export const CARD_DEFINITIONS_BY_ID: Record<string, CardDefinition> = Object.fromEntries(
  Object.values(CARD_DEFINITIONS).map((def) => [def.id, def]),
);

export function getCardDefinition(definitionId: string): CardDefinition {
  const def = CARD_DEFINITIONS_BY_ID[definitionId];
  if (!def) throw new Error(`Unknown card definition: ${definitionId}`);
  return def;
}

// The fixed starting decklist: 2 copies of each of the 5 cards = 10 cards.
// Same list for both players — no deck building yet.
export const STARTER_DECKLIST: string[] = Object.values(CARD_DEFINITIONS).flatMap((def) => [
  def.id,
  def.id,
]);
