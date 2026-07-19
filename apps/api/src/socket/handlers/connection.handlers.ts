/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   connection.handlers.ts                             :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: jslusark <jslusark@student.42berlin.de>    +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/04/24 14:58:47 by ilazar            #+#    #+#             */
/*   Updated: 2026/07/09 16:30:32 by jslusark         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

import { FastifyInstance } from "fastify";
import type { AppSocket } from "../types";
import { gameManager } from "../../gameManager";
import { getIdentity } from "../socket.utils";


// --- Connection Events ---

export function registerConnectionHandlers(
  app: FastifyInstance,
  socket: AppSocket,
  _broadcastGameCanvas: (roomId: string) => void
) {
    const { playerId, userName } = getIdentity(socket);


    // Auto-rejoin player to their room if they were in one (handles reconnections)
    const roomId = gameManager.getPlayerRoomId(playerId);
    if (roomId) {
        app.log.info({ userName, socketId: socket.id, roomId }, "[Socket] reconnected, auto-rejoined room");
        void socket.join(roomId); // join back the room with the new socket to be able to receive room updates
    }

    // Disconnect and leave room if in any
    socket.on("disconnect", () => {
        // Prevent older stale sockets (like a closed previous tab) from triggering the grace period
        const currentPlayer = gameManager.getOnlinePlayer(playerId);
        if (currentPlayer && currentPlayer.socketId !== socket.id) {
            app.log.info({ userName }, "[Socket] stale socket disconnected, ignoring");
            return;
        }
        app.log.info({ userName }, "[Socket] disconnected");
    });
}