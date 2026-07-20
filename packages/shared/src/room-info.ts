import type { GameState } from "./room";

export type RoomInfoPlayer = {
  playerId: string;
  userName: string;
  avatarUrl: string;
  dropped: boolean;
};

// Payload for "room_info_response" — the lobby/room-page view (distinct from
// RoomView, which is the in-game canvas view). Null if the room doesn't exist.
export type RoomInfoResponse = {
  roomId: string;
  roomName: string;
  roomState: GameState;
  winnerId: string | null;
  playerTurnId: string;
  playerTurnUserName: string;
  players: RoomInfoPlayer[];
};
