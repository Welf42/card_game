import type { CardView } from "./card";

export type GameState = "waiting" | "playing" | "finished";

// What a client sees for one player in the room — the observer sees their own
// hand, everyone else only sees a card count.
export type RoomPlayerView = {
  id: string;
  userName: string;
  isTheObserver: boolean;
  cardCount: number;
  cards?: CardView[];
};

// The room/game-canvas state pushed to clients on "room_state".
export type RoomView = {
  id: string;
  name: string;
  state: GameState;
  current_turn: string;
  cardsToDraw: number;
  players: RoomPlayerView[];
  game?: {
    currentPlayerId: string;
    discardTopCard: CardView | null;
    drawPileCount: number;
    currentColor: string;
  };
};
