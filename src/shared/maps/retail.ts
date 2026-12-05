import { makeMap, type RoomSeed } from "./build.ts";

const room = (
  id: string, name: string, x: number, y: number, w: number, h: number,
  kit: RoomSeed["kit"], tags: string[] = [], huntLight?: RoomSeed["huntLight"],
): RoomSeed => ({ id, name, x, y, w, h, kit, tags, huntLight });

/**
 * HALCYON RETAIL
 *
 * A big-box store after closing. The sales floor is one enormous, open room;
 * the back-of-house is a cramped loop of stockrooms and offices. A survivor has
 * to choose between distance and cover on the way in.
 */
export const RETAIL_MAP = makeMap({
  id: "retail",
  name: "Halcyon Retail",
  subtitle: "The doors are locked from the inside",
  description: "A shuttered big-box store with a vast sales floor, a maze of stockrooms, and a loading dock that never closes.",
  size: "medium",
  theme: "retail",
  timings: {
    prepSeconds: 85,
    huntSeconds: 245,
    practicePrepSeconds: 48,
    practiceHuntSeconds: 185,
  },
  spawnRoom: "corridor",
  rooms: [
    room("sales_floor", "Sales Floor", 200, 200, 1300, 900, "salesfloor",
      ["phone", "radio", "door", "footsteps", "glass", "echo"], "dim"),
    room("stockroom", "Stockroom", 1500, 200, 600, 560, "stockroom",
      ["storage", "utility", "door", "glass"]),
    room("receiving", "Receiving", 2100, 200, 300, 560, "storage",
      ["storage", "door", "utility", "echo", "radio"]),
    room("cash", "Cash Office", 1500, 760, 300, 340, "office",
      ["phone", "clock", "radio", "glass"]),
    room("breakroom", "Staff Break Room", 1800, 760, 300, 340, "kitchen",
      ["washer", "tv", "water", "phone", "chair"]),
    room("manager", "Manager's Office", 2100, 760, 300, 340, "office",
      ["curtains", "music", "clock", "phone", "picture"]),
    room("corridor", "Back Corridor", 200, 1100, 2200, 140, "hall",
      ["door", "clock", "shadow", "footsteps"], "dim"),
    room("fitting", "Fitting Rooms", 200, 1240, 500, 360, "bedroom",
      ["curtains", "glass", "mirror", "phone"]),
    room("electrical", "Electrical Room", 700, 1240, 300, 360, "utility",
      ["pipe", "washer", "door", "radio"]),
    room("loading", "Loading Dock", 1000, 1240, 400, 360, "storage",
      ["door", "echo", "utility", "footsteps", "glass"]),
    room("stock2", "Overflow Stock", 1400, 1240, 300, 360, "stockroom",
      ["storage", "door", "pipe"]),
    room("lockers", "Staff Lockers", 1700, 1240, 300, 360, "storage",
      ["storage", "door", "shadow", "phone"]),
    room("security", "Security Office", 2000, 1240, 400, 360, "security",
      ["tv", "radio", "clock", "phone", "glass", "shadow"]),
  ],
  links: [
    { a: "sales_floor", b: "stockroom", kind: "opening" },
    { a: "sales_floor", b: "cash" },
    { a: "stockroom", b: "receiving", kind: "opening" },
    { a: "stockroom", b: "cash" },
    { a: "cash", b: "breakroom" },
    { a: "breakroom", b: "manager" },
    { a: "sales_floor", b: "corridor", kind: "opening" },
    { a: "cash", b: "corridor" },
    { a: "breakroom", b: "corridor" },
    { a: "manager", b: "corridor" },
    { a: "fitting", b: "corridor" },
    { a: "electrical", b: "corridor" },
    { a: "loading", b: "corridor", kind: "opening" },
    { a: "stock2", b: "corridor" },
    { a: "lockers", b: "corridor" },
    { a: "security", b: "corridor" },
    { a: "fitting", b: "electrical" },
    { a: "electrical", b: "loading" },
    { a: "loading", b: "stock2" },
    { a: "stock2", b: "lockers" },
    { a: "lockers", b: "security" },
  ],
  exits: [
    { roomId: "sales_floor", side: "w", label: "The shop-front doors", at: 0.38, kind: "slider" },
    { roomId: "receiving", side: "e", label: "The receiving dock", at: 0.55 },
    { roomId: "stockroom", side: "n", label: "The roof access door", at: 0.7 },
    { roomId: "fitting", side: "s", label: "The fire exit", at: 0.72 },
    { roomId: "loading", side: "s", label: "The loading bay shutter", at: 0.55, kind: "slider" },
    { roomId: "security", side: "s", label: "The staff door", at: 0.3 },
  ],
});
