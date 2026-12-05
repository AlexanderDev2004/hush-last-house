import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import { BREATH_REGEN, SEARCH_RECOVERY_REGEN } from "../src/shared/protocol.ts";
import type { ServerMessage } from "../src/shared/protocol.ts";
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
  return { room, killer, survivor, spot, messages };
}

function advance(room: GameRoom, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 30); i++) room.tick(1 / 30);
}

describe("post-search breath recovery", () => {
  it("opens a fast recovery window after an evaded search and refills while released", () => {
    const { room, killer, survivor, spot } = makeRoom();
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    const duration = room.snapshotFor(killer).search!.duration;

    advance(room, duration + 0.1);
    expect(survivor.alive).toBe(true);
    expect(survivor.searchesEvaded).toBe(1);
    expect(room.snapshotFor(survivor).hiddenView?.recoverySeconds).toBeGreaterThan(0);

    const before = survivor.breath;
    room.handleMessage(survivor.id, { t: "holdBreath", value: false });
    advance(room, 0.5);
    const gained = survivor.breath - before;
    expect(gained).toBeGreaterThan(BREATH_REGEN * 0.5);
    expect(gained).toBeLessThan(SEARCH_RECOVERY_REGEN * 0.5 + 2);
  });

  it("does not refill breath while the survivor keeps holding through recovery", () => {
    const { room, killer, survivor, spot } = makeRoom();
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    advance(room, room.snapshotFor(killer).search!.duration + 0.1);

    const before = survivor.breath;
    advance(room, 0.4);
    expect(survivor.breath).toBeLessThan(before);
    expect(room.snapshotFor(survivor).hiddenView?.recoverySeconds).toBeGreaterThan(0);
  });

  it("sends the recovery cue only to the survivor whose window opened", () => {
    const { room, killer, survivor, spot, messages } = makeRoom();
    messages.clear();
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    advance(room, room.snapshotFor(killer).search!.duration + 0.1);

    const survivorCues = (messages.get("s") ?? []).filter(
      (m): m is Extract<ServerMessage, { t: "sound" }> => m.t === "sound" && m.kind === "recovery",
    );
    const killerCues = (messages.get("k") ?? []).filter(
      (m) => m.t === "sound" && m.kind === "recovery",
    );
    expect(survivorCues).toHaveLength(1);
    expect(survivorCues[0].label).toBe("a chance to breathe");
    expect(survivorCues[0].gain).toBeGreaterThan(0);
    expect(survivorCues[0]).not.toHaveProperty("x");
    expect(survivorCues[0]).not.toHaveProperty("y");
    expect(killerCues).toHaveLength(0);
  });
});
