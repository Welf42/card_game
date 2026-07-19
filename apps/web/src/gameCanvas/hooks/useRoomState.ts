import { useState, useEffect } from "react";
import { EventBus } from "../../events/EventBus";
import type { RoomView } from "@shared/room";

export function useRoomState() {
  const [room, setRoom] = useState<RoomView | null>(null);

  useEffect(() => {
    const handleRoomState = (newRoom: RoomView) => {
      setRoom(newRoom);
    };

    EventBus.on("room_state", handleRoomState);

    return () => {
      EventBus.off("room_state", handleRoomState);
    };
  }, []);

  return room;
}
