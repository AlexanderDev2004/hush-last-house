/** Shared domain types for HUSH: The Last House. */

export type Role = "killer" | "survivor";
export type Phase = "lobby" | "prep" | "hunt" | "results";
export type HideView = "slats" | "underbed" | "cabinet" | "curtains" | "pantry" | "trunk" | "machines" | "seat";
export type FloorKind = "oak" | "walnut" | "tile" | "marble" | "carpet" | "concrete" | "slate" | "stone";
export type Surface = "wood" | "tile" | "carpet" | "stone" | "concrete";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Room {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  floor: FloorKind;
  surface: Surface;
  /** short descriptive line used in HUDs */
  blurb: string;
  /** tags used by the distraction-event registry */
  tags: string[];
  /** warm light is on during the hunt for navigable, "public" rooms */
  huntLight: "on" | "dim" | "off";
}

export type FurnitureType =
  | "bed"
  | "nightstand"
  | "wardrobe"
  | "cabinet"
  | "dresser"
  | "desk"
  | "chair"
  | "bookshelf"
  | "sofa"
  | "armchair"
  | "coffeeTable"
  | "rug"
  | "diningTable"
  | "diningChair"
  | "buffet"
  | "sideboard"
  | "island"
  | "counter"
  | "fridge"
  | "stove"
  | "sink"
  | "stools"
  | "pantryShelf"
  | "washer"
  | "dryer"
  | "foldingTable"
  | "bench"
  | "locker"
  | "shelves"
  | "car"
  | "toilet"
  | "tub"
  | "shower"
  | "vanity"
  | "plant"
  | "console"
  | "fireplace"
  | "tv"
  | "clock"
  | "piano"
  | "windowSeat"
  | "curtains"
  | "boxes"
  | "coatRack"
  | "sideTable"
  | "lamp"
  | "phone"
  | "easel"
  | "mirror"
  | "crib"
  | "barCart";

export interface Furniture {
  id: string;
  roomId: string;
  type: FurnitureType;
  x: number;
  y: number;
  w: number;
  h: number;
  solid?: boolean;
  /** used by a handful of props; degrees */
  rot?: number;
  tone?: "dark" | "light" | "red" | "green" | "blue" | "brass";
}

export interface Door {
  id: string;
  x: number;
  y: number;
  orient: "h" | "v";
  width: number;
  roomA: string;
  roomB: string | "outside";
  kind: "door" | "opening" | "secret" | "slider";
  /** initial state; openings are always open */
  open: boolean;
  label?: string;
  /** door panel hinge side, purely visual */
  hinge?: "start" | "end";
  /** door panel swings to negative/positive normal */
  swing?: 1 | -1;
}

export interface WindowOpening {
  id: string;
  x: number;
  y: number;
  orient: "h" | "v";
  width: number;
  roomId: string;
  /** tall windows get extra mullions */
  tall?: boolean;
}

export interface HideSpot {
  id: string;
  name: string;
  roomId: string;
  type: HideView;
  /** where the survivor is, world coordinates */
  x: number;
  y: number;
  /** standing point used for interaction and bot navigation */
  ax: number;
  ay: number;
  /** angle the survivor faces from inside, radians */
  facing: number;
  /** 1 = flimsy, 2 = good, 3 = excellent; affects search time + nerve drain */
  quality: 1 | 2 | 3;
  /** furniture this spot belongs to */
  furnitureId: string;
  /** flavor line shown to the survivor while hidden */
  sense: string;
}

export interface LightFixture {
  id: string;
  roomId: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number;
  kind: "ceiling" | "lamp" | "fire" | "tv" | "porch" | "pool" | "sconce" | "fridge";
  /** only burns during the hunt */
  hunt?: boolean;
}

export interface EntryPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  facing: number;
  /** A door entry opens its door; a window entry bursts in through glass. */
  doorId?: string;
  windowId?: string;
}

export interface Wall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface WorldBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface MapImage {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

export interface MapTimings {
  /** Preparation: how long survivors have to learn the map and choose a spot. */
  prepSeconds: number;
  /** Hunt: how long the killer has to search the map. */
  huntSeconds: number;
  practicePrepSeconds: number;
  practiceHuntSeconds: number;
}

export type MapTheme = "residence" | "school" | "office" | "retail" | "clinic" | "hotel";

/**
 * A complete, self-contained playable location. The server and client resolve
 * the active map from this object; nothing outside it should assume The Last
 * House's coordinates.
 */
export interface MapDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  size: "small" | "medium" | "large";
  theme: MapTheme;
  timings: MapTimings;
  rooms: Room[];
  furniture: Furniture[];
  doors: Door[];
  windows: WindowOpening[];
  hideSpots: HideSpot[];
  lights: LightFixture[];
  entryPoints: EntryPoint[];
  survivorSpawns: Vec2[];
  bounds: WorldBounds;
  image: MapImage;
}
