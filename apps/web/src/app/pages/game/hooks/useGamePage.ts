import { useEffect, useState, useRef } from "react";
import { socket } from "@/socket/Socket";
import { useAuthContext } from "@/app/auth/AuthContext";
import type { PlayerInfoResponse } from "@shared/player-info";
import type { RoomInfoResponse, RoomInfoPlayer } from "@shared/room-info";
import type { GameState } from "@shared/room";

export type PlayerListItem = RoomInfoPlayer & {
  isPlayerTurn: boolean;
};

// Assembled client-side from several different events (room state reaching
// "finished", the lonely_player event, or a server-side game_aborted) — not a
// single wire shape, so it lives here rather than in the shared package.
export type GameOverState = {
  reason: "finished" | "lonely" | "aborted";
  winnerId?: string;
} | null;

export function useGamePage(roomName: string) {
  const { user } = useAuthContext();
  const [playerInfo, setPlayerData] = useState<PlayerInfoResponse | null>(null);
  const [playerList, setPlayerList] = useState<PlayerListItem[]>([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [canvasError, setCanvasError] = useState<string | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [gameOver, setGameOver] = useState<GameOverState>(null);
  const [roomId, setRoomId] = useState<string | undefined>(undefined);
  const [roomState, setRoomState] = useState<GameState | undefined>(undefined);

  // roomName can change across the hook's lifetime without needing to restart
  // the join flow, so effects read it from a ref instead of depending on it directly
  const roomNameRef = useRef(roomName);
  useEffect(() => {
    roomNameRef.current = roomName;
  });

  //#region -------------- SOCKET HANDLERS -----------------

  // Note: on these room-join errors we currently just show a message via setRoomError
  // rather than navigating away — kept as separate branches since each maps to a
  // distinct backend error and may want different handling later.
  const handleError = (payload: { message: string | undefined }) => {
    if (payload?.message === "Room not found") {
      setRoomError(
        "The room you are trying to join does not exist. Please join a different room or create your own.",
      );
    }
    if (payload?.message === "Game already begun") {
      setRoomError(
        "The game in this room has already started. Please join a different room or create your own.",
      );
    }
    if (payload?.message === "Room is full") {
      setRoomError(
        "The room you are trying to join is full. Please join a different room or create your own.",
      );
    }
    // Shoots when a player tries to join a non existing room or a room (CAREFUL IF RACE BETWEEN CREATE / JOIN)
    if (payload?.message === "Requested room not found") {
      setRoomError("The room you are trying to join does not exist!");
    }
    // Covers a case when player is active in one room and tries to join another
    if (payload?.message === "Player already in a different room") {
      setRoomError(
        "You are already member of another room. \nPlease leave that room before joining another.",
      );
    }
  };

  const handlePlayerData = (playerData: PlayerInfoResponse) => {
    setPlayerData(playerData);
  };

  const handleRoomDataResponse = (roomData: RoomInfoResponse | null) => {
    if (!roomData) {
      return;
    }
    setRoomId(roomData.roomId);
    setRoomState(roomData.roomState);
    const playersData = roomData.players.map((p) => ({
      ...p,
      isPlayerTurn: p.userName === roomData.playerTurnUserName, // computes this
    }));
    setPlayerList(playersData); // uses the new list
    // If the game is already finished when reconnecting, shows GameOver
    if (roomData.roomState === "finished") {
      setGameOver({ reason: "finished", winnerId: roomData.winnerId ?? undefined });
    }
  };

  const handleGameStartSuccess = () => {
    setGameStarted(true);
  };

  const handleGameStartFailed = ({ message }: { message: string | undefined }) => {
    setCanvasError(message ?? "Unable to start the game.");
  };

  const handleGameAborted = () => {
    setGameOver({ reason: "aborted" });
  };

  //#endregion

  // ──────────────────────────────────────────
  // Effect 1: notifies backend when browser tab is closed/refreshed/navigated away to trigger drop timer
  // https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event
  // ──────────────────────────────────────────
  useEffect(() => {
    const handleBeforeUnload = () => {
      socket.emit("user_dropped");
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, []);

  /* 
  MAIN USE EFFECT:
  this mounts the gamepage only when we have user and socketId
  It runs socket requests for player info and room info and we need to make sure we have the right user data and socketId before we do that
  otherwise we will get null data and the gamepage will not mount properly
  */
  useEffect(() => {
    if (!user) return; // waits for user and socket connection before doing anything

    // Listen to socket events
    socket.on("player_info_response", handlePlayerData);
    socket.on("room_info_response", handleRoomDataResponse);
    socket.on("error", handleError);
    socket.on("game_start_success", handleGameStartSuccess);
    socket.on("game_start_error", handleGameStartFailed);

    // Game-over events
    socket.on("lonely_player", () => {
      setGameOver({ reason: "lonely" });
    });
    socket.on("game_aborted", handleGameAborted);

    // emit socket events
    socket.emit("join_room", { roomName: roomNameRef.current });
    socket.emit("player_info_request");
    socket.emit("room_info_request");

    return () => {
      socket.emit("user_dropped"); // needed to handle dropped user from non browser related stuff like just normal component unmount or refresh
      socket.off("player_info_response", handlePlayerData);
      socket.off("error", handleError);
      socket.off("room_info_response", handleRoomDataResponse);
      socket.off("game_start_success", handleGameStartSuccess);
      socket.off("game_start_error", handleGameStartFailed);
      socket.off("lonely_player");
      socket.off("game_aborted", handleGameAborted);
    };
  }, [user]); // ⬅️ runs when user becomes available

  useEffect(() => {
    if (roomState === "playing") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- gameStarted also flips via the game_start_success socket event; this branch only covers detecting an already-playing room on reconnect
      setGameStarted(true);
    }

    // LONELY PLAYER EDGECASE - it's mostly the frontend that should handle this check but it was added in the backend and doing so does not handle edgecases where player does not follow standard navigation flow
    if (roomState === "playing" && playerList.length === 1) {
      setGameOver({ reason: "lonely" });
    }
  }, [playerList, roomState]); // ⬅️ runs whenever players or room state changes to keep the game canvas in sync with the latest room state (e.g. new player joins, game starts, etc)

  return {
    canvasError,
    roomError,
    gameStarted,
    gameOver,
    playerInfo,
    playerList,
    roomId,
  };
}
