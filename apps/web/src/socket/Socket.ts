import { io } from "socket.io-client";
import { EventBus } from "../events/EventBus";
import type { FrontendRoom } from "../gameCanvas/types/roomTypes";

export const socket = io({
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

socket.on("room_state", (frontendRoom: FrontendRoom) => {
  EventBus.emit("room_state", frontendRoom);
});

socket.on("uno", (frontendRoom: FrontendRoom) => {
  EventBus.emit("uno", frontendRoom);
});

socket.on("display_pass_button", (frontendRoom: FrontendRoom) => {
  EventBus.emit("display_pass_button", frontendRoom);
});

socket.on("show_colors", (frontendRoom: FrontendRoom) => {
  EventBus.emit("show_colors", frontendRoom);
});

socket.on("error_front", (error: string) => {
  EventBus.emit("error_front", error);
});

