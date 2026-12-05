import { ROOMS } from "../shared/map.ts";
import type { Room } from "../shared/types.ts";
import { dist2 } from "../shared/geometry.ts";

export type EventCategory = "sound" | "environment" | "psychological";

export interface DistractionDef {
  id: string;
  name: string;
  category: EventCategory;
  weight: number;
  cooldown: number;
  duration: number;
  sound: string;
  /** seconds between repeat cues; 0 means only once */
  repeat: number;
  gain: number;
  tags: string[];
  label: string;
  /** visual character, consumed by the renderer */
  visual: string;
  chain?: { id: string; chance: number; delay: number };
}

export const DISTRACTIONS: DistractionDef[] = [
  {
    id: "glass_break", name: "Something breaks", category: "sound",
    weight: 3.0, cooldown: 26, duration: 1.4, sound: "glass", repeat: 0, gain: 0.95,
    tags: ["kitchen", "glass", "dining"], label: "breaking glass",
    visual: "glass",
  },
  {
    id: "phone_ring", name: "The telephone", category: "psychological",
    weight: 2.4, cooldown: 30, duration: 10, sound: "phone", repeat: 2.4, gain: 0.8,
    tags: ["phone"], label: "a telephone ringing",
    visual: "phone",
    chain: { id: "tv_static", chance: 0.28, delay: 5 },
  },
  {
    id: "chair_scrape", name: "A chair moves", category: "sound",
    weight: 3.2, cooldown: 22, duration: 1.6, sound: "chair", repeat: 0, gain: 0.8,
    tags: ["chair", "dining", "study"], label: "a chair dragging",
    visual: "none",
    chain: { id: "lights_flicker", chance: 0.22, delay: 4 },
  },
  {
    id: "door_slam", name: "A door slams", category: "sound",
    weight: 2.5, cooldown: 28, duration: 1.2, sound: "door_slam", repeat: 0, gain: 1.0,
    tags: ["door", "hall", "echo", "utility"], label: "a door slamming",
    visual: "none",
  },
  {
    id: "tv_static", name: "The television wakes", category: "psychological",
    weight: 2.1, cooldown: 34, duration: 8, sound: "tv", repeat: 3.2, gain: 0.7,
    tags: ["tv"], label: "television static",
    visual: "tv",
    chain: { id: "radio_static", chance: 0.24, delay: 6 },
  },
  {
    id: "washer", name: "The washing machine starts", category: "environment",
    weight: 1.8, cooldown: 45, duration: 10, sound: "washer", repeat: 4.2, gain: 0.6,
    tags: ["washer"], label: "a washing machine starting",
    visual: "washer",
  },
  {
    id: "faucet", name: "A faucet runs", category: "environment",
    weight: 2.2, cooldown: 30, duration: 9, sound: "faucet", repeat: 3.6, gain: 0.6,
    tags: ["water", "bath", "kitchen"], label: "running water",
    visual: "water",
  },
  {
    id: "picture_fall", name: "A picture falls", category: "sound",
    weight: 2.2, cooldown: 36, duration: 1.2, sound: "thud", repeat: 0, gain: 0.9,
    tags: ["picture", "hall"], label: "something falling",
    visual: "picture",
  },
  {
    id: "lights_flicker", name: "The lights stutter", category: "environment",
    weight: 3.0, cooldown: 24, duration: 5.5, sound: "", repeat: 0, gain: 0,
    tags: ["hall", "living", "kitchen", "bedroom", "bath", "utility", "study"], label: "the lights flickering",
    visual: "flicker",
  },
  {
    id: "curtain_motion", name: "A curtain moves", category: "psychological",
    weight: 2.0, cooldown: 28, duration: 3.5, sound: "curtain", repeat: 0, gain: 0.3,
    tags: ["curtains"], label: "fabric moving",
    visual: "curtain",
    chain: { id: "shadow_figure", chance: 0.2, delay: 3 },
  },
  {
    id: "radio_static", name: "The radio finds a voice", category: "psychological",
    weight: 1.9, cooldown: 40, duration: 8, sound: "radio", repeat: 2.8, gain: 0.55,
    tags: ["radio", "study"], label: "radio static",
    visual: "radio",
  },
  {
    id: "footsteps_empty", name: "Footsteps in the hall", category: "psychological",
    weight: 2.8, cooldown: 25, duration: 5.5, sound: "steps_empty", repeat: 0.62, gain: 0.55,
    tags: ["hall", "footsteps"], label: "footsteps in an empty room",
    visual: "none",
    chain: { id: "door_slam", chance: 0.3, delay: 4 },
  },
  {
    id: "pipe_knock", name: "The pipes knock", category: "environment",
    weight: 2.2, cooldown: 29, duration: 3, sound: "pipe", repeat: 0.9, gain: 0.55,
    tags: ["pipe", "utility", "bath"], label: "knocking pipes",
    visual: "none",
  },
  {
    id: "music_box", name: "A music box", category: "psychological",
    weight: 1.2, cooldown: 55, duration: 10, sound: "music", repeat: 2.4, gain: 0.45,
    tags: ["music", "bedroom"], label: "a music box",
    visual: "none",
    chain: { id: "lights_flicker", chance: 0.25, delay: 6 },
  },
  {
    id: "shadow_figure", name: "Someone crosses the doorway", category: "psychological",
    weight: 1.4, cooldown: 38, duration: 2.6, sound: "", repeat: 0, gain: 0,
    tags: ["shadow", "hall", "living"], label: "a shape at the edge of the light",
    visual: "shadow",
  },
  {
    id: "window_rattle", name: "A window rattles", category: "sound",
    weight: 2.1, cooldown: 31, duration: 1.4, sound: "window_rattle", repeat: 0, gain: 0.78,
    tags: ["window", "bedroom", "glass", "kitchen"], label: "a window rattling",
    visual: "none",
  },
  {
    id: "drawer_open", name: "A drawer slides open", category: "environment",
    weight: 1.8, cooldown: 35, duration: 2, sound: "drawer", repeat: 0, gain: 0.55,
    tags: ["storage", "bedroom", "bath", "kitchen", "utility"], label: "a drawer sliding open",
    visual: "none",
  },
  {
    id: "clock_chime", name: "The clock chimes", category: "environment",
    weight: 1.2, cooldown: 60, duration: 4, sound: "clock", repeat: 1.3, gain: 0.5,
    tags: ["clock", "hall", "living"], label: "a clock chiming",
    visual: "none",
  },
];

export const DISTRACTION_BY_ID: Record<string, DistractionDef> = Object.fromEntries(
  DISTRACTIONS.map((d) => [d.id, d]),
);

export interface PickInput {
  now: number;
  cooldowns: Record<string, number>;
  lastEventId?: string;
  killer: { x: number; y: number; roomId: string | null };
  occupiedRooms: Set<string>;
  rng?: () => number;
}

export interface PickedEvent {
  def: DistractionDef;
  room: Room;
  x: number;
  y: number;
}

function roomCenter(r: Room): { x: number; y: number } {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Weighted, fairness-aware event selection. Pure for testability. */
export function pickDistraction(input: PickInput, rooms: Room[] = ROOMS): PickedEvent | null {
  const rng = input.rng ?? Math.random;
  const candidates: { def: DistractionDef; room: Room; x: number; y: number; weight: number }[] = [];
  for (const def of DISTRACTIONS) {
    if ((input.cooldowns[def.id] ?? 0) > input.now) continue;
    if (def.id === input.lastEventId) continue;
    for (const room of rooms) {
      if (!def.tags.some((t) => room.tags.includes(t))) continue;
      const c = roomCenter(room);
      const dKiller = Math.sqrt(dist2(c.x, c.y, input.killer.x, input.killer.y));
      // A decoy directly under the killer's nose feels like a bug, and one on
      // the far side of the house can never be investigated in time.
      if (dKiller < 150) continue;
      let weight = def.weight;
      if (input.occupiedRooms.has(room.id)) weight *= 0.42;
      // Prefer sounds at a useful investigative distance from the killer.
      if (dKiller > 300 && dKiller < 900) weight *= 1.35;
      if (dKiller > 1400) weight *= 0.5;
      // Spread events across the house rather than repeating the same room.
      if (room.id === input.killer.roomId) weight *= 0.35;
      candidates.push({ def, room, x: c.x, y: c.y, weight });
    }
  }
  if (!candidates.length) return null;
  const total = candidates.reduce((s, c) => s + c.weight, 0);
  let roll = rng() * total;
  for (const c of candidates) {
    roll -= c.weight;
    if (roll <= 0) return { def: c.def, room: c.room, x: c.x, y: c.y };
  }
  const last = candidates[candidates.length - 1];
  return { def: last.def, room: last.room, x: last.x, y: last.y };
}

/** Prefer a chained event one or two rooms away from its cause. */
export function pickChainRoom(
  def: DistractionDef, fromRoomId: string, rooms: Room[] = ROOMS, rng = Math.random,
): Room | null {
  const options = rooms.filter((r) => r.id !== fromRoomId && def.tags.some((t) => r.tags.includes(t)));
  if (!options.length) return null;
  return options[Math.floor(rng() * options.length)];
}
