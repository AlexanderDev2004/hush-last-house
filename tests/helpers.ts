import { vi } from "vitest";
import type { GameRoom } from "../src/server/room.ts";

/**
 * Public matches choose the killer randomly. Tests that need a known killer
 * pin Math.random to the requested human's slice of the selection pool.
 */
export function startMatchWithKiller(room: GameRoom, playerCount: number, killerIndex = 0) {
  const spy = vi.spyOn(Math, "random").mockReturnValue((killerIndex + 0.5) / playerCount);
  try {
    return room.startMatch();
  } finally {
    spy.mockRestore();
  }
}
