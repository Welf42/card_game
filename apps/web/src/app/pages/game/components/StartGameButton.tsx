import { useCallback } from "react";
import { socket } from "@/socket/Socket";
import type { GameOverState } from "../hooks/useGamePage";

type StartGameButtonProps = {
  gameStarted: boolean;
  canvasError?: string | null;
  gameOver?: GameOverState;
};

export default function StartGameButton({
  gameStarted,
  canvasError,
  gameOver,
}: StartGameButtonProps) {
  const startGame = useCallback(() => {
    socket.emit("start_game");
    socket.emit("canvas_ready");
  }, []);

  if (!gameStarted && gameOver == null)
  return (
    <>
      <button
        onClick={startGame}
        className="rounded-lg bg-emerald-500 px-3 md:px-5 py-2 md:py-3 text-sm md:text-base font-semibold text-white gameStarted:bg-gray-400 mt-3 md:mt-4 truncate max-w-full"
      >
        Start Game
      </button>
      {canvasError && !gameStarted && (
        <div className="rounded text-red-500 mt-2 text-xs md:text-sm wrap-break-word">{canvasError}</div>
      )}
    </>
  );

  // Keeps the card height stable when game has started and button is hidden
  return (
    <div className="mt-3 md:mt-4" style={{ height: "2.5rem" }} aria-hidden
    />
  );
}
