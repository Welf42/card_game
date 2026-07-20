import type { SelectableColor } from "./card";
import type { RoomView } from "./room";
import type { PlayerInfoResponse } from "./player-info";
import type { RoomInfoResponse } from "./room-info";
import type { ChatMessage } from "./chat";

// Events the client sends to the server.
export type ClientToServerEvents = {
  // Room lifecycle
  create_room: (payload: { roomName: string }) => void;
  join_room: (payload: { roomName: string }) => void;
  leave_room: () => void;
  user_dropped: () => void;
  is_room_exists: (payload: { roomName: string }) => void;

  // Game actions
  play_card: (payload: { cardIndex: number }) => void;
  draw_card: () => void;
  select_wild_color: (payload: { color: SelectableColor }) => void;
  on_press_pass_button: () => void;
  start_game: () => void;
  abort_game: (payload: { roomId: string }) => void;

  // Canvas lifecycle
  canvas_ready: () => void;
  canvas_refresh: () => void;

  // Info requests
  player_info_request: () => void;
  room_info_request: () => void;

  // Chat
  chat_history_request: () => void;
  send_msg: (payload: { msg: string }) => void;

  // Dev
  debug: () => void;
};

// Events the server sends to the client.
export type ServerToClientEvents = {
  // Generic errors
  error: (payload: { message: string | undefined }) => void;
  error_front: (message: string | undefined) => void;

  // Room lifecycle
  room_created: (payload: { roomName: string }) => void;
  room_exists_response: (payload: { roomName: string; exists: boolean }) => void;
  room_joined: (payload: { roomName: string }) => void;
  leave_room: () => void;
  lonely_player: () => void;
  game_aborted: (payload: { roomId: string; reason: string }) => void;

  // Game state
  room_state: (room: RoomView) => void;
  show_colors: (payload: { roomId: string }) => void;
  display_pass_button: () => void;
  uno: (payload: { playerId: string }) => void;
  game_start_success: (payload: { roomId: string }) => void;
  game_start_error: (payload: { message: string | undefined }) => void;

  // Info responses
  player_info_response: (info: PlayerInfoResponse) => void;
  room_info_response: (info: RoomInfoResponse | null) => void;

  // Chat
  chat_message: (message: ChatMessage) => void;
  chat_history_response: (history: ChatMessage[]) => void;
};
