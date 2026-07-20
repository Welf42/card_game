import { io, type Socket } from "socket.io-client";
import { EventBus } from "../events/EventBus";
import type { ClientToServerEvents, ServerToClientEvents } from "@shared/socket-events";

export const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
  path: "/socket.io",
  autoConnect: false, // IMPORTANT: this is false because Jess' AuthContext is what controls socket connection base on the authentication state of the user
  withCredentials: true, // we need this to send the cookie with the socket connection so that the server can authenticate the user
});

// Handles Back-Forward Cache: reconnect socket when page is restored from bfcache
// (bfcache freezes the WebSocket — this reconnects cleanly instead of logging an error)
window.addEventListener("pageshow", (event) => {
  if (event.persisted && socket.disconnected) {
    socket.connect();
  }
});

socket.on("room_state", (room) => {
  EventBus.emit("room_state", room);
});

socket.on("uno", (payload) => {
  EventBus.emit("uno", payload);
});

socket.on("display_pass_button", () => {
  EventBus.emit("display_pass_button");
});

socket.on("show_colors", (payload) => {
  EventBus.emit("show_colors", payload);
});

socket.on("error_front", (error) => {
  EventBus.emit("error_front", error);
});

socket.on("game_aborted", (payload) => {
  EventBus.emit("game_aborted", payload);
});

