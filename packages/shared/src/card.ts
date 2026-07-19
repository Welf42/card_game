export type CardColor = "red" | "blue" | "green" | "yellow" | "wild";

// The colors a player can pick when resolving a wild card — "wild" itself isn't a choice.
export type SelectableColor = Exclude<CardColor, "wild">;

export type CardValue =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  | "skip" | "reverse" | "2plus" | "4plus" | "color";

// The shape a card takes over the wire — no server-only fields like `id`.
export type CardView = {
  color: CardColor;
  value: CardValue;
};
