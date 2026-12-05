import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import { HIDDEN_ACTION_BREATH_COST, hideActionForType } from "../src/shared/hideActions.ts";
import { MAPS } from "../src/shared/maps.ts";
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
  messages.clear();
  return { room, killer, survivor, messages };
}

function advance(room: GameRoom, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds * 30); i++) room.tick(1 / 30);
}

describe("hiding-place decoys", () => {
  it("makes one breath-costed sound in another room without leaking a source position", () => {
    const { room, survivor, messages } = makeRoom();
    expect(startMatchWithKiller(room, 2).ok).toBe(true);
    const spot = room.map.hideSpots[0];
    const action = hideActionForType(spot.type);
    survivor.x = spot.ax;
    survivor.y = spot.ay;
    room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
    room.handleMessage(survivor.id, { t: "commit" });
    advance(room, MAPS.school.timings.prepSeconds + 2.5);
    expect(room.phase).toBe("hunt");

    const before = survivor.breath;
    const preAction = room.snapshotFor(survivor);
    expect(preAction.hiddenView?.action?.id).toBe(action.id);
    expect(preAction.hiddenView?.action?.used).toBe(false);
    expect(preAction.hiddenView?.action?.cost).toBe(HIDDEN_ACTION_BREATH_COST);

    room.handleMessage(survivor.id, { t: "hiddenAction" });

    const after = room.snapshotFor(survivor);
    expect(after.hiddenView?.action?.used).toBe(true);
    expect(survivor.breath).toBeCloseTo(before - HIDDEN_ACTION_BREATH_COST, 5);

    const sound = [...(messages.get("k") ?? [])]
      .filter((m): m is Extract<ServerMessage, { t: "sound" }> => m.t === "sound" && m.kind === action.sound)
      .at(-1);
    expect(sound, "killer should hear the decoy").toBeTruthy();
    expect(sound!.roomId).not.toBe(spot.roomId);
    expect(sound!.source).toBe("world");
    expect("x" in sound!).toBe(false);
    expect("y" in sound!).toBe(false);

    const countBeforeSecond = (messages.get("k") ?? []).filter((m) => m.t === "sound").length;
    room.handleMessage(survivor.id, { t: "hiddenAction" });
    const countAfterSecond = (messages.get("k") ?? []).filter((m) => m.t === "sound").length;
    expect(countAfterSecond).toBe(countBeforeSecond);
  });

  it("has an action for every hiding-view type", () => {
    for (const type of ["slats", "underbed", "cabinet", "curtains", "pantry", "trunk", "machines", "seat"] as const) {
      const action = hideActionForType(type);
      expect(action.id).toBeTruthy();
      expect(action.label).toBeTruthy();
      expect(action.sound).toBeTruthy();
    }
  });
});
