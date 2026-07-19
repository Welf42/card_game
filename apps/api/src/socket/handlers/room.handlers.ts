/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   room.handlers.ts                                   :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: jslusark <jslusark@student.42berlin.de>    +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/04/10 15:03:27 by ilazar            #+#    #+#             */
/*   Updated: 2026/07/09 17:08:48 by jslusark         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

import { Socket } from "socket.io";
import { FastifyInstance } from "fastify";
import { gameManager } from "../../gameManager";
import { getIdentity } from "../socket.utils";
import { systemChatMsg } from ".";
import { ChatMsgType } from "../../gameManager/chatEvents";

// --- Room Events ---

export function registerRoomHandlers(
  app: FastifyInstance,
  socket: Socket,
  broadcastGameCanvas: (roomId: string) => void,
  broadcastGamePage: (roomId: string) => void,
) {
  // Create a new room
  socket.on("create_room", ({ roomName }: { roomName: string }) => {
    const { playerId, userName } = getIdentity(socket);
    const res = gameManager.createRoom(roomName, playerId);
    if (!res.success) {
      app.log.warn({ playerId, username: userName, roomName, error: res.error }, "[room:create_room] failed");
      return socket.emit("error", { message: res.error });
    }
    const newRoom = res.room;
    socket.emit("room_created", { roomName: newRoom.name });
    app.log.info({ playerId, username: userName, roomId: newRoom.id, roomName: newRoom.name }, "[room:create_room] created");
  });

  // Join an existing room
  socket.on("join_room", ({ roomName }: { roomName: string }) => {
    const { playerId, userName } = getIdentity(socket);
    const res = gameManager.joinRoom(roomName, playerId);
    if (!res.success) {
      app.log.warn({ playerId, username: userName, socketId: socket.id, roomName, error: res.error }, "[room:join_room] failed");
      if (res.error === "Player already in room (Dropped)" && res.roomId) {
        const roomId = res.roomId;
        systemChatMsg(playerId, roomId, socket, ChatMsgType.DROP_ROOM_BACK);
        broadcastGamePage(roomId);
      }
      socket.emit("error", { message: res.error });
      return;
    }
    const roomId = res.room.id;
    void socket.join(roomId);
    gameManager.cancelDropTimer(playerId); // Cancel room-page drop timer if player rejoined in time
    socket.emit("room_joined", { roomName });
    systemChatMsg(playerId, roomId, socket, ChatMsgType.JOIN_ROOM);
    socket.emit("chatHistory", res.room.chatHistory); // Send chat history to player when they join the room
    broadcastGamePage(roomId);
    app.log.info({ playerId, username: userName, socketId: socket.id, roomId, roomName }, "[room:join_room] success");
  });

  // Leave room
  socket.on("leave_room", () => {
    const { playerId, userName } = getIdentity(socket);
    const res = gameManager.leaveRoom(playerId);
    if (!res.success) {
      app.log.warn({ playerId, username: userName, error: res.error }, "[room:leave_room] failed");
      socket.emit("error", { message: res.error });
      return;
    }
    gameManager.cancelDropTimer(playerId); // Clear any pending drop timer since they're intentionally leaving
    systemChatMsg(playerId, res.roomId, socket, ChatMsgType.LEFT_ROOM);
    void socket.leave(res.roomId);
    gameManager.playerLeft(res.roomId, playerId);
    broadcastGameCanvas(res.roomId);
    broadcastGamePage(res.roomId);

    app.log.info({ playerId, username: userName, roomId: res.roomId }, "[room:leave_room] success");
    checkLonelyPlayer(res.roomId); // check if only 1 player left in the room after a player left
  });

  // When a player leaves the room web page informally, start a drop timer
  socket.on("user_dropped", () => {
    const { playerId, userName } = getIdentity(socket);
    const roomId = gameManager.getPlayerRoomId(playerId);
    if (!roomId) {
      app.log.info({ username: userName }, "[room:user_dropped] player not in any room, skipping drop timer");
      return;
    }
    app.log.info({ username: userName, socketId: socket.id, roomId }, "[room:user_dropped] starting 30s drop timer");
    gameManager.startDropTimer(playerId, ({ roomId }) => { // will run only after drop timer expires:
      const currentPlayer = gameManager.getOnlinePlayer(playerId);
      if (currentPlayer?.socketId) {
        socket.nsp.to(currentPlayer.socketId).emit("leave_room");
      }
      void socket.leave(roomId);
      gameManager.playerLeft(roomId, playerId);
      systemChatMsg(playerId, roomId, socket, ChatMsgType.LEFT_ROOM);
      app.log.info({ username: userName, roomId }, "[room:user_dropped] timer expired, player removed from room");
      broadcastGamePage(roomId); // update GamePage when player leaves the room after end of drop timer
      broadcastGameCanvas(roomId); // update GameCanvas when player leaves the room after end of drop timer
      checkLonelyPlayer(roomId); // check if only 1 player left in the room after a player dropped
    });
    systemChatMsg(playerId, roomId, socket, ChatMsgType.DROP_ROOM);
    broadcastGamePage(roomId); //update GamePage when a player drops (and timer started)
  });

  // --- Helpers ---

  // Emits "lonely_player" if only 1 player is left in the room.
  function checkLonelyPlayer(roomId: string) {
    if (gameManager.isLonelyPlayer(roomId)) {
      app.log.info({ roomId }, "[room:check_lonely_player] room has only 1 player left");
      socket.nsp.to(roomId).emit("lonely_player");
    }
  }

  // Check if the room with the given name exists, returns room name and exists boolean true or false
  socket.on("is_room_exists", ({ roomName }: { roomName: string }) => {
    const exists = gameManager.getRoomsByNameMap().has(roomName);
    socket.emit("room_exists_response", { roomName, exists });
  });

  // Check if player is part of the room with the given name, returns room name and isPart boolean true or false
  socket.on("is_part_of_room", ({ roomName }: { roomName: string }) => {
    const { playerId } = getIdentity(socket);
    const potentialRoom = gameManager.getRoomByName(roomName);
    if (!potentialRoom) {
      return socket.emit("part_of_room_response", { roomName, isPart: false });
    }
    const playerRoomId = gameManager.getPlayerRoomId(playerId);
    const isPart = playerRoomId === potentialRoom.id;
    socket.emit("part_of_room_response", { roomName, isPart });
  });
  
}
