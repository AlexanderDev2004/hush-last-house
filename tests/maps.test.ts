import { describe, expect, it } from "vitest";
import { MAP_LIST, MAPS, randomMapId } from "../src/shared/maps.ts";
import { getMapGeometry } from "../src/shared/geometry.ts";
import { getNav } from "../src/server/nav.ts";
import { GameRoom } from "../src/server/room.ts";
import { startMatchWithKiller } from "./helpers.ts";

function reachableFrom(mapIndex: number): Set<string> {
  const map = MAP_LIST[mapIndex];
  const nav = getNav(map);
  const spawn = map.survivorSpawns[0];
  const start = nav.nearestWalkable(spawn.x, spawn.y, 12);
  expect(start, `${map.id} spawn`).not.toBeNull();
  const seen = new Set<string>();
  const queue = [start!];
  seen.add(`${start!.cx},${start!.cy}`);
  while (queue.length) {
    const cell = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cx = cell.cx + dx;
      const cy = cell.cy + dy;
      const key = `${cx},${cy}`;
      if (seen.has(key) || !nav.isWalkable(cx, cy)) continue;
      seen.add(key);
      queue.push({ cx, cy });
    }
  }
  return seen;
}

describe("multi-map registry", () => {
  it("ships the residence and all five new locations with distinct identities", () => {
    expect(MAP_LIST).toHaveLength(6);
    expect(MAP_LIST.map((m) => m.id).sort()).toEqual([
      "clinic", "hotel", "office", "residence", "retail", "school",
    ]);
    expect(new Set(MAP_LIST.map((m) => m.name)).size).toBe(MAP_LIST.length);
    expect(MAPS.school.timings.prepSeconds).toBeGreaterThan(MAPS.residence.timings.prepSeconds);
    expect(MAPS.school.timings.huntSeconds).toBeGreaterThan(MAPS.office.timings.huntSeconds);
    expect(MAPS.hotel.timings.huntSeconds).toBe(300);
    const randomIds = new Set(Array.from({ length: 40 }, () => randomMapId()));
    expect(randomIds.size).toBeGreaterThan(1);
    for (const id of randomIds) expect(MAPS[id]).toBeTruthy();
  });

  it("keeps every map's references, hiding places, entrances, and furniture inside its own layout", () => {
    for (const map of MAP_LIST) {
      const roomIds = new Set<string>();
      for (const room of map.rooms) {
        expect(roomIds.has(room.id), `${map.id}: ${room.id}`).toBe(false);
        roomIds.add(room.id);
        expect(room.w).toBeGreaterThan(80);
        expect(room.h).toBeGreaterThan(60);
      }
      const furnitureIds = new Set<string>();
      for (const f of map.furniture) {
        expect(furnitureIds.has(f.id), `${map.id}: ${f.id}`).toBe(false);
        furnitureIds.add(f.id);
        const room = map.rooms.find((r) => r.id === f.roomId);
        expect(room, `${map.id}: ${f.id} room`).toBeTruthy();
        expect(f.x).toBeGreaterThanOrEqual(room!.x - 1);
        expect(f.y).toBeGreaterThanOrEqual(room!.y - 1);
        expect(f.x + f.w).toBeLessThanOrEqual(room!.x + room!.w + 1);
        expect(f.y + f.h).toBeLessThanOrEqual(room!.y + room!.h + 1);
      }
      for (const s of map.hideSpots) {
        expect(furnitureIds.has(s.furnitureId), `${map.id}: ${s.id} furniture`).toBe(true);
        expect(roomIds.has(s.roomId), `${map.id}: ${s.id} room`).toBe(true);
        expect(s.quality).toBeGreaterThanOrEqual(1);
        expect(s.quality).toBeLessThanOrEqual(3);
      }
      for (const d of map.doors) {
        expect(roomIds.has(d.roomA) || d.roomA === "outside", `${map.id}: ${d.id} A`).toBe(true);
        expect(roomIds.has(d.roomB) || d.roomB === "outside", `${map.id}: ${d.id} B`).toBe(true);
        expect(d.width).toBeGreaterThanOrEqual(50);
      }
      for (const w of map.windows) {
        expect(roomIds.has(w.roomId), `${map.id}: ${w.id} room`).toBe(true);
      }
      for (const e of map.entryPoints) {
        expect(Boolean(e.doorId) !== Boolean(e.windowId), `${map.id}: ${e.id} opening`).toBe(true);
        if (e.doorId) expect(map.doors.some((d) => d.id === e.doorId)).toBe(true);
        if (e.windowId) expect(map.windows.some((w) => w.id === e.windowId)).toBe(true);
      }
      for (const spawn of map.survivorSpawns) {
        expect(map.rooms.some((r) =>
          spawn.x >= r.x && spawn.x <= r.x + r.w && spawn.y >= r.y && spawn.y <= r.y + r.h,
        ), `${map.id}: spawn ${spawn.x},${spawn.y}`).toBe(true);
      }
      expect(map.hideSpots.length).toBeGreaterThanOrEqual(20);
      expect(map.entryPoints.length).toBeGreaterThanOrEqual(6);
      expect(map.timings.prepSeconds).toBeGreaterThan(0);
      expect(map.timings.huntSeconds).toBeGreaterThan(0);
      expect(map.bounds.x1).toBeGreaterThan(map.bounds.x0);
      expect(map.bounds.y1).toBeGreaterThan(map.bounds.y0);
      expect(map.image.x0).toBeLessThan(map.bounds.x0);
      expect(map.image.y0).toBeLessThan(map.bounds.y0);
    }
  });

  it("leaves every room, entrance, and hiding approach reachable from the spawn", () => {
    for (let i = 0; i < MAP_LIST.length; i++) {
      const map = MAP_LIST[i];
      const nav = getNav(map);
      const seen = reachableFrom(i);
      for (const room of map.rooms) {
        let reachable = false;
        for (let y = room.y + 16; y < room.y + room.h - 16 && !reachable; y += 16) {
          for (let x = room.x + 16; x < room.x + room.w - 16; x += 16) {
            const cell = nav.nearestWalkable(x, y, 2);
            if (cell && seen.has(`${cell.cx},${cell.cy}`)) {
              reachable = true;
              break;
            }
          }
        }
        expect(reachable, `${map.id}: ${room.id} unreachable`).toBe(true);
      }
      for (const entry of map.entryPoints) {
        const cell = nav.nearestWalkable(entry.x, entry.y, 10);
        expect(cell, `${map.id}: ${entry.id} has no floor`).not.toBeNull();
        expect(seen.has(`${cell!.cx},${cell!.cy}`), `${map.id}: ${entry.id} unreachable`).toBe(true);
      }
      for (const spot of map.hideSpots) {
        const cell = nav.nearestWalkable(spot.ax, spot.ay, 10);
        expect(cell, `${map.id}: ${spot.id} has no approach`).not.toBeNull();
        expect(seen.has(`${cell!.cx},${cell!.cy}`), `${map.id}: ${spot.id} unreachable`).toBe(true);
      }
      expect(getMapGeometry(map).walls.length).toBeGreaterThan(30);
    }
  });
});

describe("map selection and map clocks", () => {
  it("starts the selected map with its own preparation and hunt lengths", () => {
    const room = new GameRoom(
      "TEST", "", () => {}, () => {},
      { practice: true, practiceRole: "survivor", mapId: "school" },
    );
    room.addPlayer({ id: "p1", token: "t1", name: "Survivor", send: () => {} });
    room.hostId = "p1";
    room.autoStartPractice("survivor");
    expect(room.map.id).toBe("school");
    expect(room.phase).toBe("prep");
    expect(room.prepLeft).toBe(MAPS.school.timings.practicePrepSeconds);
    for (let i = 0; i < Math.ceil((MAPS.school.timings.practicePrepSeconds + 0.2) * 30); i++) {
      room.tick(1 / 30);
    }
    expect(room.phase).toBe("hunt");
    expect(room.huntLeft).toBeCloseTo(MAPS.school.timings.practiceHuntSeconds, 0);
  });

  it("lets a host switch the location before the match but preserves the new map in snapshots", () => {
    const room = new GameRoom("TEST", "", () => {}, () => {});
    const host = room.addPlayer({ id: "p1", token: "t1", name: "Host", send: () => {} });
    const guest = room.addPlayer({ id: "p2", token: "t2", name: "Guest", send: () => {} });
    room.hostId = host.id;
    expect(room.map.id).toBe("residence");
    expect(room.selectMap("clinic")).toBe(true);
    expect(room.map.id).toBe("clinic");
    expect(room.map.hideSpots.length).toBeGreaterThan(20);
    room.startMatch();
    expect(room.phase).toBe("prep");
    expect(room.snapshotFor(guest).mapId).toBe("clinic");
    expect(room.roomViewFor(host).mapId).toBe("clinic");
    expect(host).toBeTruthy();
  });

  it("resolves hiding and a killer search against the selected map's own spots", () => {
    const room = new GameRoom(
      "TEST", "", () => {}, () => {},
      { mapId: "school" },
    );
    const killer = room.addPlayer({ id: "k", token: "tk", name: "Killer", send: () => {} });
    const survivor = room.addPlayer({ id: "s", token: "ts", name: "Survivor", send: () => {} });
    room.hostId = killer.id;
    expect(startMatchWithKiller(room, 2).ok).toBe(true);
    const spot = room.map.hideSpots.find((s) => s.roomId !== "corridor")!;
    survivor.x = spot.ax;
    survivor.y = spot.ay;
    room.handleMessage(survivor.id, { t: "hide", spotId: spot.id });
    expect(survivor.hidden).toBe(true);
    room.handleMessage(survivor.id, { t: "commit" });
    for (let i = 0; i < Math.ceil((room.map.timings.prepSeconds + 3) * 30); i++) room.tick(1 / 30);
    expect(room.phase).toBe("hunt");
    expect(room.snapshotFor(survivor).mapId).toBe("school");
    expect(room.snapshotFor(survivor).hiddenView?.spotId).toBe(spot.id);
    killer.x = spot.ax;
    killer.y = spot.ay;
    room.handleMessage(killer.id, { t: "searchStart", spotId: spot.id });
    for (let i = 0; i < 120; i++) room.tick(1 / 30);
    expect(survivor.foundAt).not.toBeNull();
  });
});
