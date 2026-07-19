/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   socket.ts                                          :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: ilazar <ilazar@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/22 13:28:26 by ilazar            #+#    #+#             */
/*   Updated: 2026/07/06 13:46:31 by ilazar           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

import { Server as SocketIOServer } from "socket.io";
import { FastifyInstance } from "fastify";
import { registerSocketHandlers } from "./handlers";
import { createAuthMiddleware } from "./middleware/auth";
import { gameManager } from "../gameManager";
import { Player } from "../gameManager/types";
import type { AppServer } from "./types";

declare module "fastify" {
  interface FastifyInstance {
    io: AppServer;
  }
}

export function setupSocket(app: FastifyInstance) {
  const io: AppServer = new SocketIOServer(app.server, {
    path: "/socket.io",
    cors: { origin: true },
  });
  app.decorate("io", io);

  // --- Use JWT auth middleware ---
  // eslint-disable-next-line @typescript-eslint/no-misused-promises -- socket.io supports async middleware at runtime; .use()'s types just expect a void return
  io.use(createAuthMiddleware(app));
  
  io.on("connection", (socket) => {
    const playerId = socket.userId;
    const userName = socket.userName;
    const avatarUrl = socket.avatarUrl;
    app.log.info({ userName, socketId: socket.id }, "[Socket] connected");

    // Add player to online players list (or update socketId if already exists)
    const existingPlayer = gameManager.getOnlinePlayer(playerId);
    if (existingPlayer) {
      app.log.info({ userName, socketId: socket.id }, "[online players] already online, updating socketId");
      existingPlayer.socketId = socket.id;
      existingPlayer.avatarUrl = avatarUrl; // update avatar in case it changed
    } else {
        app.log.info({ userName }, "[online players] new player");
        const newPlayer: Player = { playerId, socketId: socket.id, userName, avatarUrl };
        gameManager.addPlayerToOnlinePlayers(newPlayer);
    }
    registerSocketHandlers(app, socket);
  });



  return io;
}
