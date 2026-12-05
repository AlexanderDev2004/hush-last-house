import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import { startMatchWithKiller } from "./helpers.ts";

function makeRoom() {
  const room = new GameRoom("TEST", "", () => {}, () => {}, { mapId: "school" });
  const killer = room.addPlayer({ id: "k", token: "tk", name: "Killer", send: () => {} });
  const survivor = room.addPlayer({ id: "s", token: "ts", name: "Survivor", send: () => {} });
  room.hostId = killer.id;
  expect(startMatchWithKiller(room, 2).ok).toBe(true);
  const spot = room.map.hideSpots[0];
  survivor.x = spot.ax;
  survivor.y = spot.ay;
  room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
  room.handleMessage(survivor.id, { t: "commit" });
  room.prepLeft = 0.05;
  advance(room, 2.4);
  expect(room.phase).toBe("hunt");
  expect(room.introLeft).toBe(0);
  killer.x = spot.ax;
  killer.y = spot.ay;
  return { room, killer, survivor, spot };
}

function advance(room: GameRoom, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 30); i++) room.tick(1 / 30);
}

describe("search variants", () => {
  it("tests breath at the midpoint of a thorough search, before the final resolve", () => {
    const { room, killer, survivor, spot } = makeRoom();
    expect(survivor.holdingBreath).toBe(false);

    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id, thorough: true });
    const started = room.snapshotFor(killer).search;
    expect(started?.kind).toBe("thorough");
    expect(started!.duration).toBeGreaterThan(1.35 + spot.quality * 0.28);

    // Not holding at the midpoint is enough to be found immediately.
    advance(room, started!.duration * 0.55);
    expect(survivor.alive).toBe(false);
    expect(room.snapshotFor(killer).search).toBeNull();
  });

  it("is survivable when the breath is held through the midpoint and the final resolve", () => {
    const { room, killer, survivor, spot } = makeRoom();
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id, thorough: true });
    const duration = room.snapshotFor(killer).search!.duration;

    advance(room, duration + 0.5);
    expect(survivor.alive).toBe(true);
    expect(survivor.searchesEvaded).toBe(1);
    expect(room.snapshotFor(killer).search).toBeNull();
  });
});
