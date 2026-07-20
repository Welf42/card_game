/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   index.ts                                           :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: jslusark <jslusark@student.42berlin.de>    +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/03/05 13:14:30 by ilazar            #+#    #+#             */
/*   Updated: 2026/07/06 18:47:17 by jslusark         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */


import { FastifyInstance } from "fastify";
import type { AppSocket } from "../types";
import { gameManager, utils } from "../../gameManager";
import { getIdentity } from "../socket.utils";
import { registerRoomHandlers } from "./room.handlers";
import { registerGameHandlers } from "./game.handlers";
import { registerConnectionHandlers } from "./connection.handlers";
import { ChatMsgType } from "../../gameManager/chatEvents";
import { SYSTEM_SENDER_NAME } from "../../gameManager/types";
import { logger } from "../../logger";


export function registerSocketHandlers(
  app: FastifyInstance,
  socket: AppSocket
) {

 // Broadcast Game Canvas to everyone including the sender
  function broadcastGameCanvas(roomId: string) {
    const room = gameManager.getRoomById(roomId);
    if (!room) return;
    room.players.forEach((player) => {
      if (!player.socketId) return;
      const gameCanvasRoom = utils.getGameCanvasRoom(room, player.playerId);
      socket.nsp.to(player.socketId).emit("room_state", gameCanvasRoom);
    });
    gameManager.debugState();
  }

  // Broadcast Game Page info to everyone in the room
  function broadcastGamePage(roomId: string) {
    const roomInfo = utils.getFrontedRoomInfo(roomId);
    if (roomInfo) {
      socket.nsp.to(roomId).emit("room_info_response", roomInfo);
    }
  }

  // Register related event handlers
  registerConnectionHandlers(app, socket, broadcastGameCanvas);
  registerRoomHandlers(app, socket, broadcastGameCanvas, broadcastGamePage);
  registerGameHandlers(app, socket, broadcastGameCanvas, broadcastGamePage);


  // Emits an object of the current player state (or null) on request
  socket.on("player_info_request", () => {
    const { playerId, userName } = getIdentity(socket);
    const roomId = gameManager.getPlayerRoomId(playerId);
    const room = roomId ? gameManager.getRoomById(roomId) : null;
    const frontedPlayerData = utils.getFrontedPlayerInfo(playerId, userName, room);
    socket.emit("player_info_response", frontedPlayerData);
  });

  // Emits an object of the current room state (or null) on request
  socket.on("room_info_request", () => {
    const { playerId } = getIdentity(socket);
    const roomId = gameManager.getPlayerRoomId(playerId);
    let frontedRoomInfo = null;
    if (roomId)
      frontedRoomInfo = utils.getFrontedRoomInfo(roomId);
    socket.emit("room_info_response", frontedRoomInfo);
  });

  // Emits chat history on request
  socket.on("chat_history_request", () => {
    const { playerId } = getIdentity(socket);
    const roomId = gameManager.getPlayerRoomId(playerId);
    if (!roomId) return;
    const room = gameManager.getRoomById(roomId);
    if (!room) return;
    socket.emit("chat_history_response", room.chatHistory ?? []);
  });

  // ---> Msg Events ---
  socket.on("send_msg", ({ msg }: { msg: string }) => {
    const { playerId, userName } = getIdentity(socket);
    const res = gameManager.prepareChatMsg(playerId, msg);
    if (!res.success) {
      app.log.warn({ playerId, username: userName, msg, error: res.error }, "[send_msg] failed");
      socket.emit("error", { message: res.error });
      return;
    }
    app.log.info({ roomId: res.roomId }, "[send_msg] broadcasting message to room");
    const onlinePlayer = gameManager.getOnlinePlayer(playerId);
    const avatarUrl = onlinePlayer?.avatarUrl ?? "/avatars/default.png";
    socket.nsp.to(res.roomId).emit("chat_message", { msg, senderId: userName, avatarUrl });
  });


  // ---> DEBUG <---

  socket.on("debug", () => {
    gameManager.debugState();
  });

}


/// Helper function to send system messages to the room chat (like player joined, left, game started, etc)
export function systemChatMsg(playerId: string, roomId: string, socket: AppSocket, msgType: ChatMsgType) {
  const res = gameManager.prepareStrChatMsg(playerId, roomId, msgType);
  if (!res.success) {
    logger.error({ roomId, msgType, error: res.error }, "failed to send system message");
    return;
  }
  if (roomId) {
    socket.nsp.to(roomId).emit("chat_message", { msg: res.msg, senderId: SYSTEM_SENDER_NAME });
  }
}