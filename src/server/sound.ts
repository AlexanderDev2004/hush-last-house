import { SOUND_LABELS } from "../shared/protocol.ts";
import { dist2, roomAtIn } from "../shared/geometry.ts";
import { RESIDENCE_MAP } from "../shared/maps.ts";
import type { Door, MapDefinition } from "../shared/types.ts";

export interface SoundSource {
  x: number;
  y: number;
  roomId?: string | null;
}

export interface SoundListener {
  x: number;
  y: number;
  facing: number;
  roomId?: string | null;
}

export interface Audibility {
  gain: number;
  pan: number;
  muffle: number;
  doors: number;
}

export type DoorState = Record<string, boolean> | Set<string> | Map<string, boolean>;
const OPENING_FACTOR = 0.97;

function isOpen(state: DoorState, id: string): boolean {
  if (state instanceof Map) return Boolean(state.get(id));
  if (state instanceof Set) return state.has(id);
  return Boolean(state[id]);
}

function doorFactor(d: Door, open: DoorState): number {
  const opened = isOpen(open, d.id);
  if (d.kind === "opening") return OPENING_FACTOR;
  if (opened) return d.kind === "slider" ? 0.9 : 0.86;
  if (d.kind === "slider") return 0.42;
  if (d.kind === "secret") return 0.34;
  return 0.43;
}

/** Best transmission factor between two rooms through the current door state. */
export function roomTransmission(
  fromRoom: string | null | undefined,
  toRoom: string | null | undefined,
  openDoors: DoorState,
  map: MapDefinition = RESIDENCE_MAP,
): { factor: number; doors: number; exists: boolean } {
  if (!fromRoom || !toRoom) return { factor: 0.5, doors: 1, exists: false };
  if (fromRoom === toRoom) return { factor: 1, doors: 0, exists: true };
  const roomIds = new Set(map.rooms.map((r) => r.id));
  if (!roomIds.has(fromRoom) || !roomIds.has(toRoom)) return { factor: 0.45, doors: 1, exists: false };

  // Dijkstra on multiplicative attenuation. The graph is built from the
  // selected map's doors, so sounds cannot leak through The Last House's plan
  // when a school or hotel is running.
  const best = new Map<string, { factor: number; doors: number }>();
  best.set(fromRoom, { factor: 1, doors: 0 });
  const queue: string[] = [fromRoom];
  while (queue.length) {
    let bi = 0;
    let bv = -1;
    for (let i = 0; i < queue.length; i++) {
      const score = best.get(queue[i])!.factor;
      if (score > bv) { bv = score; bi = i; }
    }
    const cur = queue.splice(bi, 1)[0];
    const curVal = best.get(cur)!;
    for (const d of map.doors) {
      let next: string | undefined;
      if (d.roomA === cur) next = d.roomB;
      else if (d.roomB === cur) next = d.roomA;
      if (!next || next === "outside" || !roomIds.has(next)) continue;
      const factor = curVal.factor * doorFactor(d, openDoors);
      const doors = curVal.doors + 1;
      const prev = best.get(next);
      if (!prev || factor > prev.factor * 1.001) {
        best.set(next, { factor, doors });
        queue.push(next);
      }
    }
  }
  const result = best.get(toRoom);
  if (!result) return { factor: 0.06, doors: 9, exists: false };
  return { factor: result.factor, doors: result.doors, exists: true };
}

export function computeAudibility(
  source: SoundSource,
  listener: SoundListener,
  openDoors: DoorState,
  baseGain = 1,
  map: MapDefinition = RESIDENCE_MAP,
): Audibility {
  const sRoom = source.roomId ?? roomAtIn(map.rooms, source.x, source.y)?.id ?? null;
  const lRoom = listener.roomId ?? roomAtIn(map.rooms, listener.x, listener.y)?.id ?? null;
  const d = Math.sqrt(dist2(source.x, source.y, listener.x, listener.y));
  const falloff = Math.min(1, 1 / (1 + Math.pow(d / 240, 1.32)));
  let transmission = 1;
  let doors = 0;
  if (sRoom && lRoom) {
    const trans = roomTransmission(sRoom, lRoom, openDoors, map);
    transmission = trans.factor;
    doors = trans.doors;
  } else if ((sRoom && !lRoom) || (!sRoom && lRoom)) {
    transmission = 0.42;
    doors = 1;
  }
  const gain = Math.max(0, Math.min(1, baseGain * falloff * transmission));
  const muffle = Math.max(0.08, Math.min(0.96, 1 - transmission * 0.92));
  const ax = listener.facing;
  const rightX = -Math.sin(ax);
  const rightY = Math.cos(ax);
  const len = Math.max(0.001, d);
  const pan = Math.max(-1, Math.min(1, ((source.x - listener.x) * rightX + (source.y - listener.y) * rightY) / len));
  return { gain, pan, muffle, doors };
}

export function labelFor(kind: string): string {
  if (SOUND_LABELS[kind]) return SOUND_LABELS[kind];
  if (kind.startsWith("footstep_")) return "footsteps";
  return kind.replaceAll("_", " ");
}

/** Jitter keeps even a tampered client from recovering an exact player position. */
export function jitterPoint(x: number, y: number, radius: number): { x: number; y: number } {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * radius;
  return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
}

export function roomIdAt(x: number, y: number, map: MapDefinition = RESIDENCE_MAP): string | null {
  return roomAtIn(map.rooms, x, y)?.id ?? null;
}
