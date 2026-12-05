import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import type { ResultsMessage, ServerMessage } from "../src/shared/protocol.ts";
import { startMatchWithKiller } from "./helpers.ts";

function makePracticeRoom() {
  const messages = new Map<string, ServerMessage[]>();
  const room = new GameRoom("PRAC", "", (id, msg) => {
    const arr = messages.get(id) ?? [];
    arr.push(msg);
    messages.set(id, arr);
  }, () => {}, { practice: true });
  const human = room.addPlayer({
    id: "human",
    token: "human-token",
    name: "Tester",
    send: (id, msg) => {
      const arr = messages.get(id) ?? [];
      arr.push(msg);
      messages.set(id, arr);
    },
  });
  room.hostId = human.id;
  return { room, human, messages };
}

function run(room: GameRoom, seconds: number) {
  const step = 1 / 30;
  const n = Math.ceil(seconds / step);
  for (let i = 0; i < n; i++) room.tick(step);
}

describe("practice bots", () => {
  it("runs a full solo practice match without a human move", () => {
    const { room } = makePracticeRoom();
    room.autoStartPractice("survivor");
    expect(room.players.size).toBe(5);
    expect(room.phase).toBe("prep");
    expect([...room.players.values()].filter((p) => p.role === "killer").length).toBe(1);
    expect(room.killer?.isBot).toBe(true);
    run(room, 48);
    expect(room.phase).toBe("hunt");
    expect([...room.players.values()].filter((p) => p.role === "survivor").every((p) => p.hidden)).toBe(true);
    run(room, 190);
    expect(room.phase).toBe("results");
    expect(room.results?.winner === "survivors" || room.results?.winner === "killer").toBe(true);
    expect(room.results?.survivors.length).toBe(4);
    expect(Number.isFinite(room.results?.duration)).toBe(true);
  }, 30000);

  it("lets a human killer wait while bots hide, then enter", () => {
    const { room, human } = makePracticeRoom();
    room.autoStartPractice("killer");
    expect(human.role).toBe("killer");
    expect([...room.players.values()].filter((p) => p.role === "survivor").length).toBe(4);
    run(room, 50);
    expect(room.phase).toBe("hunt");
    expect(room.entryName).toBeTruthy();
    expect(room.snapshotFor(human).players).toHaveLength(0);
    // A human-killer match with an idle killer should end in a survivor win.
    room.huntLeft = 0.1;
    run(room, 0.3);
    expect(room.phase).toBe("results");
    expect(room.results?.winner).toBe("survivors");
  }, 30000);
});

describe("results payload", () => {
  it("does not leak survivor positions during the hunt, only results", () => {
    const messages = new Map<string, ServerMessage[]>();
    const room = new GameRoom("LEAK", "", (id, msg) => {
      const arr = messages.get(id) ?? [];
      arr.push(msg);
      messages.set(id, arr);
    }, () => {});
    const killer = room.addPlayer({ id: "k", token: "kt", name: "Killer", send: (id, msg) => {
      const arr = messages.get(id) ?? [];
      arr.push(msg);
      messages.set(id, arr);
    } });
    const survivor = room.addPlayer({ id: "s", token: "st", name: "Survivor", send: (id, msg) => {
      const arr = messages.get(id) ?? [];
      arr.push(msg);
      messages.set(id, arr);
    } });
    room.hostId = killer.id;
    startMatchWithKiller(room, 2);
    room.prepLeft = 0.1;
    room.tick(0.2);
    expect(room.phase).toBe("hunt");
    const killerSnap = room.snapshotFor(killer);
    expect(killerSnap.players).toHaveLength(0);
    const hiddenSnap = room.snapshotFor(survivor);
    expect(hiddenSnap.players).toHaveLength(0);
    expect(hiddenSnap.doors).toHaveLength(0);
    expect(hiddenSnap.spots).toHaveLength(0);
    expect(hiddenSnap.hiddenView).not.toBeNull();
    // results reveals the spot text, but only once the match is over
    const results = messages.get(killer.id)?.find((m) => m.t === "results") as ResultsMessage | undefined;
    expect(results).toBeUndefined();
    room.huntLeft = 0.05;
    room.tick(0.1);
    const final = messages.get(killer.id)?.find((m) => m.t === "results") as ResultsMessage | undefined;
    expect(final?.survivors.length).toBe(1);
  });
});
