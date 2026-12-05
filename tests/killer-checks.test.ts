import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import type { NoticeMessage, ServerMessage } from "../src/shared/protocol.ts";
import { startMatchWithKiller } from "./helpers.ts";

function makeRoom() {
  const messages = new Map<string, ServerMessage[]>();
  const send = (id: string, msg: ServerMessage) => {
    const list = messages.get(id) ?? [];
    list.push(msg);
    messages.set(id, list);
  };
  const room = new GameRoom("TEST", "", send, () => {}, { mapId: "school" });
  const killer = room.addPlayer({ id: "k", token: "tk", name: "Killer", send });
  const survivor = room.addPlayer({ id: "s", token: "ts", name: "Survivor", send });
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
  messages.clear();
  return { room, killer, survivor, spot, messages };
}

function advance(room: GameRoom, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 30); i++) room.tick(1 / 30);
}

function noticesFor(messages: Map<string, ServerMessage[]>, playerId: string): NoticeMessage[] {
  return (messages.get(playerId) ?? []).filter(
    (m): m is NoticeMessage => m.t === "notice",
  );
}

describe("killer spot checks", () => {
  it("lets a held breath defeat a check without counting as a search", () => {
    const { room, killer, survivor, spot } = makeRoom();
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });

    room.handleMessage(killer.id, { t: "spotCheck", spotId: spot.id });
    const started = room.snapshotFor(killer).search;
    expect(started?.kind).toBe("check");
    expect(started?.spotId).toBe(spot.id);

    advance(room, 1.5);

    expect(survivor.alive).toBe(true);
    expect(survivor.searchesEvaded).toBe(0);
    expect(room.snapshotFor(killer).search).toBeNull();
    expect(room.snapshotFor(killer).spots.find((s) => s.id === spot.id)?.checked).toBe(true);

    // The check is one use. A full search is still the way to resolve it.
    room.handleMessage(killer.id, { t: "spotCheck", spotId: spot.id });
    expect(room.snapshotFor(killer).search).toBeNull();
    room.handleMessage(survivor.id, { t: "holdBreath", value: false });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    advance(room, 3);
    expect(survivor.alive).toBe(false);
  });

  it("reveals an unheld breath without eliminating and spends the one check", () => {
    const { room, killer, survivor, spot, messages } = makeRoom();
    expect(survivor.holdingBreath).toBe(false);

    room.handleMessage(killer.id, { t: "spotCheck", spotId: spot.id });
    advance(room, 1.5);

    expect(survivor.alive).toBe(true);
    expect(noticesFor(messages, killer.id).some((n) => /breath catches/i.test(n.text))).toBe(true);
    const state = room.snapshotFor(killer).spots.find((s) => s.id === spot.id);
    expect(state?.checked).toBe(true);
    expect(state?.searched).toBe(false);

    // A second check is rejected, but a full search can still finish the job.
    room.handleMessage(killer.id, { t: "spotCheck", spotId: spot.id });
    expect(room.snapshotFor(killer).search).toBeNull();
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    advance(room, 3);
    expect(survivor.alive).toBe(false);
  });
});
