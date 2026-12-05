import { describe, expect, it } from "vitest";
import { GameRoom } from "../src/server/room.ts";
import { HIDE_SPOTS, PALETTES } from "../src/shared/map.ts";
import { ACCESSORIES } from "../src/shared/protocol.ts";
import type { Accessory, ServerMessage } from "../src/shared/protocol.ts";
import { startMatchWithKiller } from "./helpers.ts";

function makeRoom(count = 2) {
  const messages = new Map<string, ServerMessage[]>();
  const room = new GameRoom(
    "TEST",
    "",
    (id, msg) => {
      const arr = messages.get(id) ?? [];
      arr.push(msg);
      messages.set(id, arr);
    },
    () => {},
  );
  const players = [];
  for (let i = 0; i < count; i++) {
    const id = `pl${i + 1}`;
    players.push(room.addPlayer({
      id,
      token: `tok${i}`,
      name: `Player ${i + 1}`,
      send: (pid, msg) => {
        const arr = messages.get(pid) ?? [];
        arr.push(msg);
        messages.set(pid, arr);
      },
    }));
  }
  room.hostId = players[0].id;
  return { room, players, messages };
}

function fastForward(room: GameRoom, seconds: number, step = 1 / 30) {
  const n = Math.ceil(seconds / step);
  for (let i = 0; i < n; i++) room.tick(step);
}

describe("cosmetic catalog", () => {
  it("accepts every accessory and rejects values outside the catalog", () => {
    const { room, players } = makeRoom(1);
    const player = players[0];
    room.handleMessage(player.id, { t: "character", palette: PALETTES.length - 1, accessory: "none" });

    for (const accessory of ACCESSORIES) {
      room.handleMessage(player.id, {
        t: "character", palette: PALETTES.length - 1, accessory,
      });
      expect(player.accessory).toBe(accessory);
    }

    room.handleMessage(player.id, {
      t: "character", palette: 999, accessory: "unknown" as Accessory,
    });
    expect(player.palette).toBe(PALETTES.length - 1);
    expect(player.accessory).toBe("none");
  });
});

describe("match state machine", () => {
  it("assigns a random killer and separates information", () => {
    const { room, players } = makeRoom(2);
    const [killer, survivor] = players;
    const started = startMatchWithKiller(room, players.length);
    expect(started.ok).toBe(true);
    expect(killer.role).toBe("killer");
    expect(survivor.role).toBe("survivor");
    expect(room.phase).toBe("prep");

    survivor.x = 1200;
    survivor.y = 1000;
    const killerSnap = room.snapshotFor(killer);
    expect(killerSnap.players).toHaveLength(0);
    expect(killerSnap.self.role).toBe("killer");

    const survivorSnap = room.snapshotFor(survivor);
    // Prep survivors see each other when close, never the killer.
    expect(survivorSnap.players.every((p) => p.role === "survivor")).toBe(true);
  });

  it("can select either connected human as the killer", () => {
    for (const killerIndex of [0, 1]) {
      const { room, players } = makeRoom(2);
      startMatchWithKiller(room, players.length, killerIndex);
      expect(players.map((p) => p.role).filter((role) => role === "killer")).toHaveLength(1);
      expect(players[killerIndex].role).toBe("killer");
      expect(players[1 - killerIndex].role).toBe("survivor");
    }
  });

  it("locks a committed survivor, hides the world, and resolves searches", () => {
    const { room, players, messages } = makeRoom(2);
    const [killer, survivor] = players;
    startMatchWithKiller(room, players.length);
    const spot = HIDE_SPOTS.find((s) => s.id === "hs_linen")!;
    survivor.x = spot.ax;
    survivor.y = spot.ay;
    room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
    expect(survivor.hidden).toBe(true);
    expect(survivor.spotId).toBe(spot.id);
    room.handleMessage(survivor.id, { t: "commit" });
    expect(survivor.committed).toBe(true);
    fastForward(room, 2.2);
    expect(room.phase).toBe("hunt");
    fastForward(room, 2.4);

    const hiddenSnap = room.snapshotFor(survivor);
    expect(hiddenSnap.hiddenView?.spotId).toBe(spot.id);
    expect(hiddenSnap.players).toHaveLength(0);
    expect(hiddenSnap.doors).toHaveLength(0);
    expect(hiddenSnap.spots).toHaveLength(0);

    killer.x = spot.ax;
    killer.y = spot.ay;
    room.handleMessage(survivor.id, { t: "holdBreath", value: true });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    fastForward(room, 3);
    expect(survivor.alive).toBe(true);
    expect(survivor.searchesEvaded).toBe(1);

    room.handleMessage(survivor.id, { t: "holdBreath", value: false });
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    fastForward(room, 3);
    expect(survivor.alive).toBe(false);
    expect(room.phase).toBe("results");
    const result = messages.get(killer.id)?.find((m) => m.t === "results");
    expect(result && result.t === "results" ? result.winner : null).toBe("killer");
  });

  it("a survivor who waits out the clock wins", () => {
    const { room, players } = makeRoom(2);
    const [killer, survivor] = players;
    startMatchWithKiller(room, players.length);
    const spot = HIDE_SPOTS[0];
    survivor.x = spot.ax;
    survivor.y = spot.ay;
    room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
    room.handleMessage(survivor.id, { t: "commit" });
    fastForward(room, 2.2);
    fastForward(room, 2.4);
    expect(room.phase).toBe("hunt");
    room.huntLeft = 0.05;
    fastForward(room, 0.2);
    expect(room.phase).toBe("results");
    expect(room.results?.winner).toBe("survivors");
  });

  it("auto-hides survivors who never picked a spot", () => {
    const { room, players } = makeRoom(2);
    const [killer, survivor] = players;
    startMatchWithKiller(room, players.length);
    room.prepLeft = 0.1;
    fastForward(room, 0.3);
    expect(room.phase).toBe("hunt");
    expect(survivor.hidden).toBe(true);
    expect(survivor.spotId).not.toBeNull();
  });

  it("never lets two survivors share a spot", () => {
    const { room, players } = makeRoom(3);
    const [killer, s1, s2] = players;
    startMatchWithKiller(room, players.length);
    const spot = HIDE_SPOTS[0];
    s1.x = spot.ax;
    s1.y = spot.ay;
    s2.x = spot.ax;
    s2.y = spot.ay;
    room.handleMessage(s1.id, { t: "hide", spotId: spot.id });
    room.handleMessage(s2.id, { t: "hide", spotId: spot.id });
    expect(s1.hidden).toBe(true);
    expect(s2.hidden).toBe(false);
  });

  it("sends a direction, not a position, with every sound", () => {
    const { room, players, messages } = makeRoom(2);
    const [killer, survivor] = players;
    startMatchWithKiller(room, players.length);
    const spot = HIDE_SPOTS.find((s) => s.id === "hs_foyer")!;
    survivor.x = spot.ax;
    survivor.y = spot.ay;
    room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
    room.handleMessage(survivor.id, { t: "commit" });
    fastForward(room, 2.2);
    expect(room.phase).toBe("hunt");
    fastForward(room, 2.4);
    messages.clear();
    room.emitSound("thud", 1250, 1000, { source: "world", roomId: "foyer", jitter: 0 });
    const sounds = [...messages.values()].flat().filter((m) => m.t === "sound");
    expect(sounds.length).toBeGreaterThan(0);
    for (const sound of sounds) {
      if (sound.t !== "sound") continue;
      expect(sound).not.toHaveProperty("x");
      expect(sound).not.toHaveProperty("y");
      expect(Number.isFinite(sound.bearing)).toBe(true);
    }
  });

  it("keeps a disconnected seat through the reconnect grace", () => {
    const { room, players } = makeRoom(1);
    const host = players[0];
    room.removePlayer(host.id);
    expect(room.players.has(host.id)).toBe(true);
    expect(host.connected).toBe(false);
    expect(room.hostId).toBe("");
    const restored = room.reattach(host.id, () => {}, host.name);
    expect(restored).toBe(host);
    expect(restored?.connected).toBe(true);
    expect(room.hostId).toBe(host.id);
    room.removePlayer(host.id, true);
    expect(room.players.has(host.id)).toBe(false);
  });

  it("opens the killer entry door and starts the intro", () => {
    const { room, players } = makeRoom(2);
    const [killer, survivor] = players;
    startMatchWithKiller(room, players.length);
    survivor.x = 1250;
    survivor.y = 1215;
    room.prepLeft = 0.05;
    fastForward(room, 0.2);
    expect(room.phase).toBe("hunt");
    expect(room.entryId).toBeTruthy();
    expect(room.introLeft).toBeGreaterThan(0);
    expect(room.snapshotFor(killer).intro).not.toBeNull();
  });
});

void HIDE_SPOTS;
