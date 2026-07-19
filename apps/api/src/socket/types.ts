import type { Socket as SocketIOSocket, Server as SocketIOServer } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/socket-events";

export type AppSocket = SocketIOSocket<ClientToServerEvents, ServerToClientEvents>;
export type AppServer = SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
