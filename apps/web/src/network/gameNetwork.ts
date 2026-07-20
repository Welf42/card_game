import { socket } from "../socket/Socket.ts";
import type { SelectableColor } from "@shared/card";

export function playCard(cardIndex: number) {
  socket.emit("play_card", { cardIndex });
}

export function drawCard() {
  socket.emit("draw_card");
}

export function selectWildColor(color: SelectableColor) {
  socket.emit("select_wild_color", { color });
}

export function passTurn() {
  socket.emit("on_press_pass_button");
}

export function canvasRefresh() {
  socket.emit("canvas_refresh");
}