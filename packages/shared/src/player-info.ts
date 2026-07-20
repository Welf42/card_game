import type { GameState } from "./room";

// Payload for "player_info_response" — answers "who am I / am I mid-game somewhere?"
export type PlayerInfoResponse = {
  playerId: string;
  userName: string;
  avatarUrl: string;
  duringDrop: boolean;
  activeRoom: {
    roomId: string;
    roomName: string;
    roomState: GameState;
  } | null;
};
