import { describe, expect, it } from "vitest";
import { DOORS, ENTRY_POINTS, FURNITURE, HIDE_SPOTS, ROOMS, ROOM_BY_ID, WINDOWS } from "../src/shared/map.ts";
import { WALLS, roomAt, wallRect } from "../src/shared/geometry.ts";
import { NAV } from "../src/server/nav.ts";

describe("mansion data", () => {
  it("has unique ids and valid references", () => {
    const roomIds = new Set<string>();
    for (const r of ROOMS) {
      expect(roomIds.has(r.id)).toBe(false);
      roomIds.add(r.id);
      expect(r.w).toBeGreaterThan(80);
      expect(r.h).toBeGreaterThan(60);
    }
    const furn = new Set<string>();
    for (const f of FURNITURE) {
      expect(furn.has(f.id)).toBe(false);
      furn.add(f.id);
      expect(roomIds.has(f.roomId)).toBe(true);
      expect(f.x + f.w).toBeLessThanOrEqual(ROOM_BY_ID[f.roomId].x + ROOM_BY_ID[f.roomId].w + 1);
      expect(f.y + f.h).toBeLessThanOrEqual(ROOM_BY_ID[f.roomId].y + ROOM_BY_ID[f.roomId].h + 1);
      expect(f.x).toBeGreaterThanOrEqual(ROOM_BY_ID[f.roomId].x - 1);
      expect(f.y).toBeGreaterThanOrEqual(ROOM_BY_ID[f.roomId].y - 1);
    }
    for (const s of HIDE_SPOTS) {
      expect(furn.has(s.furnitureId)).toBe(true);
      expect(roomIds.has(s.roomId)).toBe(true);
      expect(s.quality).toBeGreaterThanOrEqual(1);
      expect(s.quality).toBeLessThanOrEqual(3);
    }
    for (const d of DOORS) {
      expect(roomIds.has(d.roomA) || d.roomA === "outside").toBe(true);
      expect(roomIds.has(d.roomB) || d.roomB === "outside").toBe(true);
      expect(d.width).toBeGreaterThanOrEqual(50);
    }
  });

  it("assigns every hiding spot an approach point in its own room", () => {
    for (const s of HIDE_SPOTS) {
      const room = roomAt(s.ax, s.ay);
      expect(room?.id, `${s.id} approach`).toBe(s.roomId);
      const inside = roomAt(s.x, s.y);
      expect(inside?.id, `${s.id} hide point`).toBe(s.roomId);
    }
  });

  it("builds a connected walkable house", () => {
    const spawn = { x: 1250, y: 1215 };
    const start = NAV.nearestWalkable(spawn.x, spawn.y);
    expect(start).not.toBeNull();
    const seen = new Set<string>();
    const queue = [start!];
    seen.add(`${start!.cx},${start!.cy}`);
    while (queue.length) {
      const cell = queue.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cx = cell.cx + dx;
        const cy = cell.cy + dy;
        const key = `${cx},${cy}`;
        if (seen.has(key) || !NAV.isWalkable(cx, cy)) continue;
        seen.add(key);
        queue.push({ cx, cy });
      }
    }
    for (const room of ROOMS) {
      let found = false;
      let reachable = false;
      for (let y = room.y + 12; y < room.y + room.h - 12; y += 16) {
        for (let x = room.x + 12; x < room.x + room.w - 12; x += 16) {
          const cell = NAV.nearestWalkable(x, y, 1);
          if (!cell) continue;
          const center = NAV.center(cell.cx, cell.cy);
          if (
            center.x < room.x || center.x > room.x + room.w ||
            center.y < room.y || center.y > room.y + room.h
          ) continue;
          found = true;
          if (seen.has(`${cell.cx},${cell.cy}`)) { reachable = true; break; }
        }
        if (reachable) break;
      }
      expect(found, `${room.id} has no walkable floor`).toBe(true);
      expect(reachable, `${room.id} is unreachable`).toBe(true);
    }
    for (const s of HIDE_SPOTS) {
      const cell = NAV.nearestWalkable(s.ax, s.ay, 6);
      expect(cell, `${s.id} has no approach cell`).not.toBeNull();
      expect(seen.has(`${cell!.cx},${cell!.cy}`), `${s.id} cannot be approached`).toBe(true);
    }
  });

  it("places every killer entrance in a reachable room", () => {
    for (const e of ENTRY_POINTS) {
      const room = roomAt(e.x, e.y);
      expect(room, `${e.id} is not in a room`).toBeTruthy();
      expect(Boolean(e.doorId) !== Boolean(e.windowId), `${e.id} needs exactly one opening`).toBe(true);
      if (e.doorId) expect(DOORS.some((d) => d.id === e.doorId), `${e.id} door`).toBe(true);
      if (e.windowId) expect(WINDOWS.some((w) => w.id === e.windowId), `${e.id} window`).toBe(true);
      const cell = NAV.nearestWalkable(e.x, e.y, 6);
      expect(cell, `${e.id} has no walkable floor`).not.toBeNull();
      const centre = NAV.center(cell!.cx, cell!.cy);
      expect(Math.hypot(centre.x - e.x, centre.y - e.y), `${e.id} is buried in furniture`).toBeLessThan(80);
    }
  });

  it("has walls near every hiding place", () => {
    expect(WALLS.length).toBeGreaterThan(60);
    for (const s of HIDE_SPOTS) {
      const near = WALLS.filter((w) => {
        const r = wallRect(w);
        return s.ax >= r.x - 140 && s.ax <= r.x + r.w + 140 && s.ay >= r.y - 140 && s.ay <= r.y + r.h + 140;
      });
      expect(near.length, `${s.id} has no wall nearby`).toBeGreaterThan(0);
    }
  });
});
