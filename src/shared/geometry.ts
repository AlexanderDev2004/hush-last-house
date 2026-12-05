import { DOORS, FURNITURE, HIDE_SPOTS, ROOMS, ROOM_BY_ID } from "./map.ts";
import type {
  Door, HideSpot, MapDefinition, Room, Vec2, Wall, WorldBounds,
} from "./types.ts";

export const WALL_THICKNESS = 20;
export const PLAYER_RADIUS = 14;
export const INTERACT_RANGE = 78;
export const SPOT_RANGE = 92;
/** Door priority covers the 22-unit collision stop plus prediction slack. */
export const DOOR_PRIORITY_RANGE = 28;
export const WORLD = { x0: -260, y0: -380, x1: 2580, y1: 1520 };

type Interval = [number, number];

export function mergeIntervals(list: Interval[]): Interval[] {
  if (list.length === 0) return [];
  const sorted = [...list].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = out[out.length - 1];
    if (cur[0] <= last[1] + 0.01) last[1] = Math.max(last[1], cur[1]);
    else out.push([cur[0], cur[1]]);
  }
  return out;
}

function subtractIntervals(intervals: Interval[], cuts: Interval[]): Interval[] {
  let out = intervals;
  for (const [cs, ce] of cuts) {
    const next: Interval[] = [];
    for (const [s, e] of out) {
      if (ce <= s || cs >= e) {
        next.push([s, e]);
        continue;
      }
      if (cs > s) next.push([s, Math.min(cs, e)]);
      if (ce < e) next.push([Math.max(ce, s), e]);
    }
    out = next;
  }
  return out;
}

/**
 * Builds the wall graph from the union of room edges, then subtracts every
 * door and archway. Because it is derived from the rooms, walls are guaranteed
 * to line up with floors and a room can never be accidentally left unsealed.
 */
export function buildWallsFor(rooms: Room[], doors: Door[]): Wall[] {
  const horizontal = new Map<number, Interval[]>();
  const vertical = new Map<number, Interval[]>();
  const add = (map: Map<number, Interval[]>, key: number, a: number, b: number) => {
    const arr = map.get(key) ?? [];
    arr.push([Math.min(a, b), Math.max(a, b)]);
    map.set(key, arr);
  };

  for (const r of rooms) {
    add(horizontal, r.y, r.x, r.x + r.w);
    add(horizontal, r.y + r.h, r.x, r.x + r.w);
    add(vertical, r.x, r.y, r.y + r.h);
    add(vertical, r.x + r.w, r.y, r.y + r.h);
  }

  const doorH = new Map<number, Interval[]>();
  const doorV = new Map<number, Interval[]>();
  for (const d of doors) {
    if (d.orient === "h") add(doorH, d.y, d.x - d.width / 2, d.x + d.width / 2);
    else add(doorV, d.x, d.y - d.width / 2, d.y + d.width / 2);
  }

  const walls: Wall[] = [];
  let n = 0;
  for (const [y, raw] of horizontal) {
    const merged = mergeIntervals(raw);
    const cut = subtractIntervals(merged, mergeIntervals(doorH.get(y) ?? []));
    for (const [s, e] of cut) {
      if (e - s > 2) walls.push({ id: `w${n++}`, x1: s, y1: y, x2: e, y2: y });
    }
  }
  for (const [x, raw] of vertical) {
    const merged = mergeIntervals(raw);
    const cut = subtractIntervals(merged, mergeIntervals(doorV.get(x) ?? []));
    for (const [s, e] of cut) {
      if (e - s > 2) walls.push({ id: `w${n++}`, x1: x, y1: s, x2: x, y2: e });
    }
  }
  return walls;
}

export function buildWalls(): Wall[] {
  return buildWallsFor(ROOMS, DOORS);
}

export const WALLS = buildWalls();

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function wallRect(w: Wall): Rect {
  const t = WALL_THICKNESS / 2;
  return {
    x: Math.min(w.x1, w.x2) - t,
    y: Math.min(w.y1, w.y2) - t,
    w: Math.abs(w.x2 - w.x1) + WALL_THICKNESS,
    h: Math.abs(w.y2 - w.y1) + WALL_THICKNESS,
  };
}

export function doorRect(d: Door): Rect {
  if (d.orient === "h") return { x: d.x - d.width / 2, y: d.y - 8, w: d.width, h: 16 };
  return { x: d.x - 8, y: d.y - d.width / 2, w: 16, h: d.width };
}

const NON_BLOCKING_FURNITURE = new Set([
  "rug", "curtains", "chair", "diningChair", "stools", "lamp", "phone", "mirror",
  "console", "bench", "coatRack", "sideTable", "barCart", "plant",
]);

export function buildStaticSolids(walls: Wall[], furniture: typeof FURNITURE): Rect[] {
  return [
    ...walls.map(wallRect),
    ...furniture
      .filter((f) => f.solid !== false && !NON_BLOCKING_FURNITURE.has(f.type))
      .map((f) => ({ x: f.x, y: f.y, w: f.w, h: f.h })),
  ];
}

export const STATIC_SOLIDS: Rect[] = buildStaticSolids(WALLS, FURNITURE);

export function closedDoorSolidsFor(
  doors: Door[],
  openDoors: Set<string> | Record<string, boolean> | Map<string, boolean>,
): Rect[] {
  const isOpen = (id: string) =>
    openDoors instanceof Map
      ? Boolean(openDoors.get(id))
      : openDoors instanceof Set
        ? openDoors.has(id)
        : Boolean(openDoors[id]);
  return doors.filter((d) => d.kind !== "opening" && !isOpen(d.id)).map(doorRect);
}

export function closedDoorSolids(
  openDoors: Set<string> | Record<string, boolean> | Map<string, boolean>,
): Rect[] {
  return closedDoorSolidsFor(DOORS, openDoors);
}

export function roomAtIn(rooms: Room[], x: number, y: number): Room | undefined {
  for (const r of rooms) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return undefined;
}

export function roomAt(x: number, y: number): Room | undefined {
  return roomAtIn(ROOMS, x, y);
}

export function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function circleRectOverlap(cx: number, cy: number, r: number, rect: Rect): boolean {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  return dist2(cx, cy, nx, ny) < r * r;
}

function resolveRect(pos: Vec2, r: number, rect: Rect): void {
  const nx = clamp(pos.x, rect.x, rect.x + rect.w);
  const ny = clamp(pos.y, rect.y, rect.y + rect.h);
  const dx = pos.x - nx;
  const dy = pos.y - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    pos.x = nx + (dx / d) * r;
    pos.y = ny + (dy / d) * r;
  } else {
    const left = pos.x - rect.x;
    const right = rect.x + rect.w - pos.x;
    const top = pos.y - rect.y;
    const bottom = rect.y + rect.h - pos.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) pos.x = rect.x - r;
    else if (m === right) pos.x = rect.x + rect.w + r;
    else if (m === top) pos.y = rect.y - r;
    else pos.y = rect.y + rect.h + r;
  }
}

export function moveCircleAgainst(
  pos: Vec2,
  dx: number,
  dy: number,
  r: number,
  solids: Rect[],
  bounds: WorldBounds,
): Vec2 {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / (r * 0.8)));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let s = 0; s < steps; s++) {
    pos.x += sx;
    pos.y += sy;
    for (let pass = 0; pass < 2; pass++) {
      for (const rect of solids) {
        if (
          pos.x + r < rect.x ||
          pos.x - r > rect.x + rect.w ||
          pos.y + r < rect.y ||
          pos.y - r > rect.y + rect.h
        ) continue;
        resolveRect(pos, r, rect);
      }
    }
    pos.x = clamp(pos.x, bounds.x0, bounds.x1);
    pos.y = clamp(pos.y, bounds.y0, bounds.y1);
  }
  return pos;
}

/** Move a circle through the default world, resolving collisions. */
export function moveCircle(
  pos: Vec2,
  dx: number,
  dy: number,
  r: number,
  extraSolids: Rect[] = [],
): Vec2 {
  const solids = extraSolids.length ? STATIC_SOLIDS.concat(extraSolids) : STATIC_SOLIDS;
  return moveCircleAgainst(pos, dx, dy, r, solids, WORLD);
}

export function segmentIntersectsRect(
  ax: number, ay: number, bx: number, by: number, rect: Rect,
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - rect.x, rect.x + rect.w - ax, ay - rect.y, rect.y + rect.h - ay];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return true;
}

export function lineBlockedIn(
  walls: Wall[], ax: number, ay: number, bx: number, by: number, extra: Rect[] = [],
): boolean {
  return walls.some((w) => segmentIntersectsRect(ax, ay, bx, by, wallRect(w))) ||
    extra.some((r) => segmentIntersectsRect(ax, ay, bx, by, r));
}

export function lineBlocked(ax: number, ay: number, bx: number, by: number, extra: Rect[] = []): boolean {
  return lineBlockedIn(WALLS, ax, ay, bx, by, extra);
}

export function nearestSpotIn(x: number, y: number, spots: HideSpot[], range = SPOT_RANGE): HideSpot | undefined {
  let best: HideSpot | undefined;
  let bestD = range * range;
  for (const s of spots) {
    const d = dist2(x, y, s.ax, s.ay);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function nearestSpot(x: number, y: number, spots: HideSpot[] = HIDE_SPOTS): HideSpot | undefined {
  return nearestSpotIn(x, y, spots);
}

export function nearestDoorIn(x: number, y: number, doors: Door[], range = 82): Door | undefined {
  let best: Door | undefined;
  let bestD = range * range;
  for (const d of doors) {
    const d2v = dist2(x, y, d.x, d.y);
    if (d2v < bestD) {
      bestD = d2v;
      best = d;
    }
  }
  return best;
}

export function nearestDoor(x: number, y: number, range = 82): Door | undefined {
  return nearestDoorIn(x, y, DOORS, range);
}

export type NearbyInteraction =
  | { kind: "spot"; spot: HideSpot; distance: number }
  | { kind: "door"; door: Door; distance: number };

/**
 * Resolve the shared E action when a hiding spot and a door are both in range.
 * A door wins inside its threshold, where collision can leave the player closer
 * to an overlapping spot than to the door. Outside that threshold, the nearer
 * target wins, and a door still wins an exact tie.
 */
export function chooseNearbyInteraction(
  x: number,
  y: number,
  spots: HideSpot[],
  doors: Door[],
  spotRange = SPOT_RANGE,
  doorRange = 82,
): NearbyInteraction | null {
  const spot = nearestSpotIn(x, y, spots, spotRange);
  const door = nearestDoorIn(x, y, doors, doorRange);
  if (!spot && door) {
    return { kind: "door", door, distance: Math.sqrt(dist2(x, y, door.x, door.y)) };
  }
  if (spot && !door) {
    return { kind: "spot", spot, distance: Math.sqrt(dist2(x, y, spot.ax, spot.ay)) };
  }
  if (!spot || !door) return null;
  const spotDistance = Math.sqrt(dist2(x, y, spot.ax, spot.ay));
  const doorDistance = Math.sqrt(dist2(x, y, door.x, door.y));
  return doorDistance <= DOOR_PRIORITY_RANGE || doorDistance <= spotDistance
    ? { kind: "door", door, distance: doorDistance }
    : { kind: "spot", spot, distance: spotDistance };
}

export function spotFurniture(spot: HideSpot, furniture = FURNITURE) {
  return furniture.find((f) => f.id === spot.furnitureId);
}

export function roomName(id: string | undefined, rooms = ROOM_BY_ID): string {
  if (!id || id === "outside") return "Outside";
  return rooms[id]?.name ?? id;
}

export interface DoorWaypoint {
  door: Door;
  distance: number;
}

export function doorsNearIn(x: number, y: number, doors: Door[], range = 100): DoorWaypoint[] {
  return doors.map((door) => ({ door, distance: Math.sqrt(dist2(x, y, door.x, door.y)) }))
    .filter((d) => d.distance <= range)
    .sort((a, b) => a.distance - b.distance);
}

export function doorsNear(x: number, y: number, range = 100): DoorWaypoint[] {
  return doorsNearIn(x, y, DOORS, range);
}

/**
 * A collision, navigation and interaction view of one map. Server rooms and the
 * client both build this locally from the shared definition; only the resulting
 * positions cross the wire.
 */
export interface MapGeometry {
  map: MapDefinition;
  walls: Wall[];
  staticSolids: Rect[];
  roomAt(x: number, y: number): Room | undefined;
  closedDoorSolids(open: Set<string> | Record<string, boolean> | Map<string, boolean>): Rect[];
  moveCircle(pos: Vec2, dx: number, dy: number, r: number, extra?: Rect[]): Vec2;
  nearestSpot(x: number, y: number, range?: number): HideSpot | undefined;
  nearestDoor(x: number, y: number, range?: number): Door | undefined;
  lineBlocked(ax: number, ay: number, bx: number, by: number, extra?: Rect[]): boolean;
  doorsNear(x: number, y: number, range?: number): DoorWaypoint[];
}

const geometryCache = new WeakMap<MapDefinition, MapGeometry>();

export function getMapGeometry(map: MapDefinition): MapGeometry {
  const cached = geometryCache.get(map);
  if (cached) return cached;
  const walls = buildWallsFor(map.rooms, map.doors);
  const staticSolids = buildStaticSolids(walls, map.furniture);
  const geometry: MapGeometry = {
    map,
    walls,
    staticSolids,
    roomAt: (x, y) => roomAtIn(map.rooms, x, y),
    closedDoorSolids: (open) => closedDoorSolidsFor(map.doors, open),
    moveCircle: (pos, dx, dy, r, extra = []) => {
      const solids = extra.length ? staticSolids.concat(extra) : staticSolids;
      return moveCircleAgainst(pos, dx, dy, r, solids, map.bounds);
    },
    nearestSpot: (x, y, range = SPOT_RANGE) => nearestSpotIn(x, y, map.hideSpots, range),
    nearestDoor: (x, y, range = 82) => nearestDoorIn(x, y, map.doors, range),
    lineBlocked: (ax, ay, bx, by, extra = []) => lineBlockedIn(walls, ax, ay, bx, by, extra),
    doorsNear: (x, y, range = 100) => doorsNearIn(x, y, map.doors, range),
  };
  geometryCache.set(map, geometry);
  return geometry;
}
