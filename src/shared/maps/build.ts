import type {
  Door, EntryPoint, FloorKind, Furniture, FurnitureType, HideSpot, HideView, LightFixture,
  MapDefinition, MapTheme, MapTimings, Room, Surface, Vec2, WindowOpening,
} from "../types.ts";

/**
 * Small authoring layer for the non-mansion locations. A map is described by
 * room rectangles, the doors between them, and a handful of exterior exits.
 * Furniture and hiding places are deliberately generated from room kits: every
 * spot then has a predictable approach point, and a new room cannot silently
 * ship without a place to hide.
 */

export type RoomKit =
  | "bedroom" | "bath" | "office" | "classroom" | "gym" | "cafeteria" | "kitchen"
  | "lobby" | "hall" | "storage" | "retail" | "clinic" | "hotel" | "utility"
  | "social" | "library" | "auditorium" | "server" | "security" | "meeting"
  | "openoffice" | "stockroom" | "salesfloor" | "exam" | "waiting" | "suite"
  | "ballroom" | "bar" | "laundry" | "records" | "imaging" | "pharmacy" | "lab";

export interface RoomSeed {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kit: RoomKit;
  tags?: string[];
  floor?: FloorKind;
  surface?: Surface;
  huntLight?: Room["huntLight"];
  blurb?: string;
}

export interface LinkSeed {
  a: string;
  b: string;
  kind?: "door" | "opening" | "secret";
  open?: boolean;
}

export interface ExitSeed {
  roomId: string;
  side: "n" | "s" | "e" | "w";
  kind?: "door" | "slider";
  label?: string;
  /** 0..1 along the side; default centre */
  at?: number;
}

export interface MapSeed {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  size: MapDefinition["size"];
  theme: MapTheme;
  timings: MapTimings;
  rooms: RoomSeed[];
  links: LinkSeed[];
  exits: ExitSeed[];
  spawnRoom: string;
}

interface HidingPiece {
  type: FurnitureType;
  hide: HideView;
  label: string;
  sense: string;
  quality: 1 | 2 | 3;
  /** fractions of room width/height */
  fw: number;
  fh: number;
}

interface KitDef {
  primary: HidingPiece;
  secondary?: HidingPiece;
  tags: string[];
  floor: FloorKind;
  surface: Surface;
  huntLight: Room["huntLight"];
}

const KITS: Record<RoomKit, KitDef> = {
  bedroom: {
    primary: { type: "bed", hide: "underbed", label: "Bed", sense: "Dust under the frame. Every footstep crosses the floor above your face.", quality: 2, fw: 0.38, fh: 0.34 },
    secondary: { type: "wardrobe", hide: "slats", label: "Wardrobe", sense: "Old fabric and a thin line of light through the door.", quality: 3, fw: 0.25, fh: 0.2 },
    tags: ["bedroom", "curtains", "music", "window"],
    floor: "carpet", surface: "carpet", huntLight: "off",
  },
  bath: {
    primary: { type: "cabinet", hide: "cabinet", label: "Bath Cabinet", sense: "Bottles knock together. The pipes carry every sound.", quality: 1, fw: 0.26, fh: 0.2 },
    secondary: { type: "tub", hide: "underbed", label: "Tub", sense: "Cold porcelain and a curtain that does not quite close.", quality: 1, fw: 0.3, fh: 0.26 },
    tags: ["bath", "water", "pipe", "window"],
    floor: "tile", surface: "tile", huntLight: "off",
  },
  office: {
    primary: { type: "desk", hide: "underbed", label: "Desk", sense: "Cable dust and a dark slot beneath the drawers.", quality: 1, fw: 0.38, fh: 0.24 },
    secondary: { type: "cabinet", hide: "cabinet", label: "File Cabinet", sense: "Paper and cold metal. The drawer will not shut all the way.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["study", "phone", "chair", "clock", "radio"],
    floor: "carpet", surface: "carpet", huntLight: "off",
  },
  classroom: {
    primary: { type: "desk", hide: "underbed", label: "Teacher's Desk", sense: "Chalk dust, old paper, and a clear view of the door.", quality: 1, fw: 0.36, fh: 0.24 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Supply Cabinet", sense: "Glue, paper, and the dry smell of chalk.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["study", "chair", "clock", "window", "glass"],
    floor: "tile", surface: "tile", huntLight: "off",
  },
  gym: {
    primary: { type: "bench", hide: "underbed", label: "Bleachers", sense: "A low tunnel of dust and old paint. The hall sounds enormous.", quality: 2, fw: 0.5, fh: 0.22 },
    secondary: { type: "locker", hide: "slats", label: "Equipment Locker", sense: "Rubber, chalk, and someone else's coat.", quality: 3, fw: 0.26, fh: 0.22 },
    tags: ["gym", "echo", "footsteps", "storage", "door"],
    floor: "oak", surface: "wood", huntLight: "dim",
  },
  cafeteria: {
    primary: { type: "diningTable", hide: "underbed", label: "Table", sense: "Gum beneath the tabletop and a forest of chair legs.", quality: 1, fw: 0.42, fh: 0.28 },
    secondary: { type: "pantryShelf", hide: "pantry", label: "Serving Shelves", sense: "Trays, napkins, and the ghost of old meals.", quality: 2, fw: 0.28, fh: 0.24 },
    tags: ["dining", "kitchen", "chair", "glass", "echo"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  kitchen: {
    primary: { type: "counter", hide: "underbed", label: "Steel Counter", sense: "The cold edge of the counter and a drain ticking nearby.", quality: 1, fw: 0.42, fh: 0.2 },
    secondary: { type: "pantryShelf", hide: "pantry", label: "Dry Pantry", sense: "Flour, tin, and the dark between the shelves.", quality: 2, fw: 0.28, fh: 0.24 },
    tags: ["kitchen", "glass", "water", "pipe", "utility", "phone"],
    floor: "stone", surface: "stone", huntLight: "dim",
  },
  lobby: {
    primary: { type: "wardrobe", hide: "slats", label: "Coat Closet", sense: "Coats that still hold a shape. The lobby light leaks through the slats.", quality: 2, fw: 0.24, fh: 0.2 },
    secondary: { type: "counter", hide: "underbed", label: "Reception Desk", sense: "A small dark room beneath the counter, close to the front door.", quality: 2, fw: 0.34, fh: 0.2 },
    tags: ["hall", "phone", "clock", "echo", "shadow", "door"],
    floor: "marble", surface: "stone", huntLight: "dim",
  },
  hall: {
    primary: { type: "cabinet", hide: "cabinet", label: "Service Cupboard", sense: "Brooms and warm dust. You can hear the length of the corridor.", quality: 1, fw: 0.18, fh: 0.42 },
    tags: ["hall", "footsteps", "shadow", "picture", "door", "clock"],
    floor: "walnut", surface: "wood", huntLight: "dim",
  },
  storage: {
    primary: { type: "shelves", hide: "pantry", label: "Shelving", sense: "Cardboard, paint, and a narrow aisle between boxes.", quality: 2, fw: 0.34, fh: 0.24 },
    secondary: { type: "boxes", hide: "cabinet", label: "Box Stack", sense: "A cave of cardboard that smells of old paper.", quality: 1, fw: 0.24, fh: 0.24 },
    tags: ["storage", "utility", "pipe", "door"],
    floor: "concrete", surface: "concrete", huntLight: "off",
  },
  retail: {
    primary: { type: "shelves", hide: "pantry", label: "Display Shelves", sense: "A gap behind the products, with a slit view of the aisle.", quality: 2, fw: 0.36, fh: 0.24 },
    secondary: { type: "counter", hide: "underbed", label: "Sales Counter", sense: "Receipt paper underfoot and the bell above the door.", quality: 1, fw: 0.3, fh: 0.2 },
    tags: ["storage", "glass", "phone", "radio", "door", "footsteps"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  clinic: {
    primary: { type: "cabinet", hide: "cabinet", label: "Supply Cabinet", sense: "Gauze, antiseptic, and the hum of a refrigerator.", quality: 2, fw: 0.26, fh: 0.22 },
    secondary: { type: "bed", hide: "underbed", label: "Exam Bed", sense: "Paper crinkles above you. The room smells clean and wrong.", quality: 1, fw: 0.34, fh: 0.3 },
    tags: ["bath", "water", "pipe", "clock", "glass", "phone"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  hotel: {
    primary: { type: "bed", hide: "underbed", label: "Bed", sense: "Hotel carpet is thin. You can hear the corridor from here.", quality: 2, fw: 0.38, fh: 0.32 },
    secondary: { type: "wardrobe", hide: "slats", label: "Wardrobe", sense: "Laundry starch and a row of empty hangers.", quality: 3, fw: 0.24, fh: 0.2 },
    tags: ["bedroom", "phone", "curtains", "clock", "window"],
    floor: "carpet", surface: "carpet", huntLight: "off",
  },
  utility: {
    primary: { type: "washer", hide: "machines", label: "Machines", sense: "A cold drum at your back and water ticking in the wall.", quality: 1, fw: 0.25, fh: 0.26 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Utility Cupboard", sense: "Bleach, lint, and a door that never quite latches.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["utility", "washer", "water", "pipe", "storage"],
    floor: "concrete", surface: "concrete", huntLight: "off",
  },
  social: {
    primary: { type: "counter", hide: "underbed", label: "Bar", sense: "Glassware above your head and a sticky dark floor below.", quality: 1, fw: 0.38, fh: 0.2 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Back Cabinet", sense: "Bottles arranged like teeth, and a small space behind them.", quality: 2, fw: 0.24, fh: 0.24 },
    tags: ["living", "glass", "music", "chair", "dining", "phone"],
    floor: "walnut", surface: "wood", huntLight: "dim",
  },
  library: {
    primary: { type: "bookshelf", hide: "pantry", label: "Book Stacks", sense: "Paper, dust, and the narrow dark between two shelves.", quality: 2, fw: 0.28, fh: 0.38 },
    secondary: { type: "desk", hide: "underbed", label: "Reading Desk", sense: "A green lamp overhead and dust in your nose.", quality: 1, fw: 0.3, fh: 0.22 },
    tags: ["study", "radio", "chair", "clock", "curtains", "music"],
    floor: "oak", surface: "wood", huntLight: "dim",
  },
  auditorium: {
    primary: { type: "curtains", hide: "curtains", label: "Stage Curtains", sense: "Heavy velvet and the smell of old wood. The stage is a black mouth.", quality: 1, fw: 0.42, fh: 0.12 },
    secondary: { type: "bench", hide: "underbed", label: "Seating Row", sense: "A low gap beneath the seats. You can feel every footstep through the floor.", quality: 2, fw: 0.34, fh: 0.2 },
    tags: ["echo", "music", "shadow", "curtains", "footsteps", "door"],
    floor: "walnut", surface: "wood", huntLight: "off",
  },
  server: {
    primary: { type: "shelves", hide: "pantry", label: "Server Rack", sense: "Heat, blinking green light, and a fan that never stops.", quality: 2, fw: 0.26, fh: 0.4 },
    secondary: { type: "desk", hide: "underbed", label: "Network Desk", sense: "Cable coils and the dry hum of the room.", quality: 1, fw: 0.3, fh: 0.22 },
    tags: ["utility", "tv", "radio", "phone", "clock", "glass"],
    floor: "concrete", surface: "concrete", huntLight: "dim",
  },
  security: {
    primary: { type: "desk", hide: "underbed", label: "Security Desk", sense: "A bank of dead monitors and a chair that turns by itself.", quality: 1, fw: 0.36, fh: 0.24 },
    secondary: { type: "locker", hide: "slats", label: "Locker", sense: "A uniform, a torch, and a sliver of light through the vents.", quality: 2, fw: 0.22, fh: 0.26 },
    tags: ["tv", "phone", "radio", "clock", "door", "shadow"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  meeting: {
    primary: { type: "diningTable", hide: "underbed", label: "Meeting Table", sense: "A forest of chair legs and a whiteboard glow above.", quality: 1, fw: 0.42, fh: 0.28 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Credenza", sense: "Paper cups and cables, and a gap behind the doors.", quality: 2, fw: 0.24, fh: 0.2 },
    tags: ["study", "chair", "phone", "clock", "glass"],
    floor: "carpet", surface: "carpet", huntLight: "dim",
  },
  openoffice: {
    primary: { type: "desk", hide: "underbed", label: "Desk Bank", sense: "A city of cables and chair wheels. Your breathing sounds too loud.", quality: 1, fw: 0.36, fh: 0.24 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Filing Bank", sense: "Folders and old coffee. The drawer catches when it closes.", quality: 2, fw: 0.24, fh: 0.2 },
    tags: ["study", "chair", "phone", "clock", "radio", "echo"],
    floor: "carpet", surface: "carpet", huntLight: "dim",
  },
  stockroom: {
    primary: { type: "shelves", hide: "pantry", label: "Stock Shelves", sense: "Shrink-wrap and cardboard. You can see the aisle through a gap.", quality: 2, fw: 0.34, fh: 0.26 },
    secondary: { type: "boxes", hide: "cabinet", label: "Pallet Boxes", sense: "A cardboard cave with a smell of dust and new plastic.", quality: 1, fw: 0.26, fh: 0.24 },
    tags: ["storage", "utility", "door", "glass"],
    floor: "concrete", surface: "concrete", huntLight: "off",
  },
  salesfloor: {
    primary: { type: "shelves", hide: "pantry", label: "Display Shelves", sense: "A slot behind the stock, looking straight down the aisle.", quality: 2, fw: 0.36, fh: 0.24 },
    secondary: { type: "counter", hide: "underbed", label: "Counter", sense: "The register hums above you like a small animal.", quality: 1, fw: 0.3, fh: 0.2 },
    tags: ["glass", "footsteps", "door", "phone", "radio", "echo"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  exam: {
    primary: { type: "bed", hide: "underbed", label: "Exam Bed", sense: "Crinkling paper and the sharp smell of disinfectant.", quality: 1, fw: 0.34, fh: 0.28 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Supply Cabinet", sense: "Gauze, swabs, and a narrow space behind the door.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["bath", "water", "clock", "glass", "phone"],
    floor: "tile", surface: "tile", huntLight: "off",
  },
  waiting: {
    primary: { type: "bench", hide: "underbed", label: "Waiting Bench", sense: "A low row of seats, warm plastic, and a ticking clock.", quality: 1, fw: 0.38, fh: 0.2 },
    secondary: { type: "counter", hide: "underbed", label: "Reception Desk", sense: "A small dark room behind the counter; the front door is close.", quality: 2, fw: 0.3, fh: 0.2 },
    tags: ["clock", "phone", "chair", "echo", "door", "glass"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  suite: {
    primary: { type: "bed", hide: "underbed", label: "Suite Bed", sense: "A wide bed above you. The room is too large to feel safe.", quality: 2, fw: 0.34, fh: 0.3 },
    secondary: { type: "sofa", hide: "underbed", label: "Sofa", sense: "Coins and old upholstery. You can see the whole sitting room.", quality: 1, fw: 0.34, fh: 0.22 },
    tags: ["bedroom", "phone", "curtains", "clock", "tv", "window"],
    floor: "carpet", surface: "carpet", huntLight: "dim",
  },
  ballroom: {
    primary: { type: "curtains", hide: "curtains", label: "Stage Curtains", sense: "Velvet and dust. The empty floor stretches away in front of you.", quality: 1, fw: 0.42, fh: 0.12 },
    secondary: { type: "bench", hide: "underbed", label: "Banquet Bench", sense: "A low dark space beneath a long table.", quality: 2, fw: 0.36, fh: 0.2 },
    tags: ["echo", "music", "shadow", "curtains", "chair", "living", "door"],
    floor: "walnut", surface: "wood", huntLight: "dim",
  },
  bar: {
    primary: { type: "counter", hide: "underbed", label: "Bar", sense: "Glassware overhead and a tacky floor beneath your knees.", quality: 1, fw: 0.38, fh: 0.2 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Back Bar", sense: "Bottles and a small gap behind the shelves.", quality: 2, fw: 0.24, fh: 0.24 },
    tags: ["living", "glass", "music", "chair", "phone", "dining"],
    floor: "walnut", surface: "wood", huntLight: "dim",
  },
  laundry: {
    primary: { type: "washer", hide: "machines", label: "Laundry Machines", sense: "Heat, lint, and a drum that may start at any moment.", quality: 1, fw: 0.26, fh: 0.26 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Linen Cupboard", sense: "Clean cotton stacked to the ceiling.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["utility", "washer", "water", "pipe", "storage"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  records: {
    primary: { type: "shelves", hide: "pantry", label: "Records Shelves", sense: "Paper, dust, and the dry smell of old files.", quality: 2, fw: 0.34, fh: 0.26 },
    secondary: { type: "cabinet", hide: "cabinet", label: "File Cabinet", sense: "Rows of folders and a drawer that sticks.", quality: 1, fw: 0.24, fh: 0.22 },
    tags: ["study", "storage", "clock", "phone", "radio"],
    floor: "carpet", surface: "carpet", huntLight: "off",
  },
  imaging: {
    primary: { type: "bed", hide: "underbed", label: "Scanner Bed", sense: "Cold white plastic and a machine that clicks in the dark.", quality: 1, fw: 0.34, fh: 0.28 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Imaging Cabinet", sense: "Film, gloves, and the smell of developer.", quality: 2, fw: 0.24, fh: 0.22 },
    tags: ["glass", "water", "pipe", "clock", "tv"],
    floor: "tile", surface: "tile", huntLight: "off",
  },
  pharmacy: {
    primary: { type: "shelves", hide: "pantry", label: "Medicine Shelves", sense: "A thousand small boxes and a gap behind them.", quality: 2, fw: 0.34, fh: 0.26 },
    secondary: { type: "counter", hide: "underbed", label: "Dispensing Counter", sense: "A pill counter ticks above your head.", quality: 1, fw: 0.3, fh: 0.2 },
    tags: ["storage", "glass", "phone", "clock", "water"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
  lab: {
    primary: { type: "desk", hide: "underbed", label: "Lab Bench", sense: "Glass, steel, and a chemical smell that catches in your throat.", quality: 1, fw: 0.34, fh: 0.24 },
    secondary: { type: "cabinet", hide: "cabinet", label: "Specimen Cabinet", sense: "Cold glass and a row of labels you do not want to read.", quality: 2, fw: 0.24, fh: 0.24 },
    tags: ["study", "glass", "water", "pipe", "clock"],
    floor: "tile", surface: "tile", huntLight: "dim",
  },
};

const KIT_DECOR: Record<RoomKit, { tone: Furniture["tone"]; plant?: boolean }> = {
  bedroom: { tone: "blue", plant: true },
  bath: { tone: "green" },
  office: { tone: "green", plant: true },
  classroom: { tone: "red", plant: true },
  gym: { tone: "blue" },
  cafeteria: { tone: "red", plant: true },
  kitchen: { tone: "green" },
  lobby: { tone: "red", plant: true },
  hall: { tone: "red" },
  storage: { tone: "blue" },
  retail: { tone: "green", plant: true },
  clinic: { tone: "blue", plant: true },
  hotel: { tone: "blue", plant: true },
  utility: { tone: "blue" },
  social: { tone: "red", plant: true },
  library: { tone: "green", plant: true },
  auditorium: { tone: "red" },
  server: { tone: "blue" },
  security: { tone: "blue" },
  meeting: { tone: "green", plant: true },
  openoffice: { tone: "green", plant: true },
  stockroom: { tone: "blue" },
  salesfloor: { tone: "green", plant: true },
  exam: { tone: "blue", plant: true },
  waiting: { tone: "blue", plant: true },
  suite: { tone: "red", plant: true },
  ballroom: { tone: "red" },
  bar: { tone: "red", plant: true },
  laundry: { tone: "blue" },
  records: { tone: "green" },
  imaging: { tone: "blue" },
  pharmacy: { tone: "green" },
  lab: { tone: "blue" },
};

const SIDES = ["n", "s", "e", "w"] as const;
type Side = (typeof SIDES)[number];

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function roomSides(room: Room): Record<Side, { x: number; y: number; orient: "h" | "v"; length: number }> {
  return {
    n: { x: room.x + room.w / 2, y: room.y, orient: "h", length: room.w },
    s: { x: room.x + room.w / 2, y: room.y + room.h, orient: "h", length: room.w },
    w: { x: room.x, y: room.y + room.h / 2, orient: "v", length: room.h },
    e: { x: room.x + room.w, y: room.y + room.h / 2, orient: "v", length: room.h },
  };
}

function sharedBoundary(a: Room, b: Room): { x: number; y: number; orient: "h" | "v"; overlap: number } | null {
  const tolerance = 1.5;
  if (Math.abs(a.x + a.w - b.x) < tolerance) {
    const start = Math.max(a.y, b.y);
    const end = Math.min(a.y + a.h, b.y + b.h);
    if (end - start >= 58) return { x: a.x + a.w, y: (start + end) / 2, orient: "v", overlap: end - start };
  }
  if (Math.abs(b.x + b.w - a.x) < tolerance) {
    const start = Math.max(a.y, b.y);
    const end = Math.min(a.y + a.h, b.y + b.h);
    if (end - start >= 58) return { x: b.x + b.w, y: (start + end) / 2, orient: "v", overlap: end - start };
  }
  if (Math.abs(a.y + a.h - b.y) < tolerance) {
    const start = Math.max(a.x, b.x);
    const end = Math.min(a.x + a.w, b.x + b.w);
    if (end - start >= 58) return { x: (start + end) / 2, y: a.y + a.h, orient: "h", overlap: end - start };
  }
  if (Math.abs(b.y + b.h - a.y) < tolerance) {
    const start = Math.max(a.x, b.x);
    const end = Math.min(a.x + a.w, b.x + b.w);
    if (end - start >= 58) return { x: (start + end) / 2, y: b.y + b.h, orient: "h", overlap: end - start };
  }
  return null;
}

function hiddenSpot(
  room: Room, furniture: Furniture, piece: HidingPiece, index: number,
): HideSpot {
  const style = index === 0 ? "primary" : "secondary";
  const isBelow = piece.hide === "underbed" || piece.fw >= piece.fh;
  let ax = isBelow ? furniture.x + furniture.w / 2 : furniture.x + furniture.w + 42;
  let ay = isBelow ? furniture.y + furniture.h + 40 : furniture.y + furniture.h / 2;
  if (ax > room.x + room.w - 32) ax = furniture.x - 42;
  if (ay > room.y + room.h - 32) ay = furniture.y - 40;
  ax = clamp(ax, room.x + 28, room.x + room.w - 28);
  ay = clamp(ay, room.y + 28, room.y + room.h - 28);
  return {
    id: `hs_${room.id}_${style}`,
    name: `${room.name} ${piece.label}`,
    roomId: room.id,
    type: piece.hide,
    x: furniture.x + furniture.w / 2,
    y: furniture.y + furniture.h / 2,
    ax,
    ay,
    facing: Math.atan2(ay - (furniture.y + furniture.h / 2), ax - (furniture.x + furniture.w / 2)),
    quality: piece.quality,
    furnitureId: furniture.id,
    sense: piece.sense,
  };
}

function decorateRoom(room: Room, kit: RoomKit): { furniture: Furniture[]; spots: HideSpot[] } {
  const def = KITS[kit];
  const decor = KIT_DECOR[kit];
  const furniture: Furniture[] = [];
  const spots: HideSpot[] = [];
  const cx = room.x + room.w / 2;
  const cy = room.y + room.h / 2;
  const marginX = Math.max(24, room.w * 0.12);
  const marginY = Math.max(24, room.h * 0.12);

  const addPiece = (piece: HidingPiece, pieceIndex: number, ox: number, oy: number) => {
    const maxW = room.w - marginX * 2 - 64;
    const maxH = room.h - marginY * 2 - 64;
    const w = clamp(room.w * piece.fw, 56, Math.min(240, maxW));
    const h = clamp(room.h * piece.fh, 34, Math.min(190, maxH));
    const x = clamp(cx + ox - w / 2, room.x + marginX, room.x + room.w - marginX - w);
    const y = clamp(cy + oy - h / 2, room.y + marginY, room.y + room.h - marginY - h);
    const f: Furniture = {
      id: `${room.id}_${pieceIndex === 0 ? "hide" : "hide2"}`,
      roomId: room.id,
      type: piece.type,
      x, y, w, h,
      tone: decor.tone,
      // Corridor benches are deliberately walk-through furniture: a solid
      // centrepiece in a 120px service corridor would seal several doorways.
      solid: kit === "hall" ? false : piece.hide !== "curtains",
    };
    furniture.push(f);
    spots.push(hiddenSpot(room, f, piece, pieceIndex));
  };

  addPiece(def.primary, 0, 0, 0);
  if (def.secondary && room.w >= 220 && room.h >= 200) {
    addPiece(def.secondary, 1, room.w * 0.27, room.h * 0.24);
  }

  // A rug and a small plant make the generated rooms read as places rather
  // than empty rectangles. Both are non-blocking.
  furniture.push({
    id: `${room.id}_rug`, roomId: room.id, type: "rug",
    x: room.x + room.w * 0.18, y: room.y + room.h * 0.18,
    w: room.w * 0.64, h: room.h * 0.64, solid: false, tone: decor.tone,
  });
  if (decor.plant && room.w > 180 && room.h > 160) {
    furniture.push({
      id: `${room.id}_plant`, roomId: room.id, type: "plant",
      x: room.x + room.w - 58, y: room.y + room.h - 58, w: 26, h: 26, solid: false,
    });
  }
  // A pair of loose chairs, deliberately non-blocking, gives the room a
  // readable human scale without creating invisible collision traps.
  if (room.w > 280 && room.h > 240 && kit !== "gym" && kit !== "hall") {
    furniture.push({
      id: `${room.id}_chair_a`, roomId: room.id, type: "chair",
      x: room.x + room.w * 0.16, y: room.y + room.h * 0.68, w: 30, h: 30, solid: false, tone: "dark",
    });
    furniture.push({
      id: `${room.id}_chair_b`, roomId: room.id, type: "chair",
      x: room.x + room.w * 0.78, y: room.y + room.h * 0.66, w: 28, h: 28, solid: false, tone: "dark",
    });
  }
  return { furniture, spots };
}

function makeMap(seed: MapSeed): MapDefinition {
  const rooms: Room[] = seed.rooms.map((r) => {
    const kit = KITS[r.kit];
    return {
      id: r.id,
      name: r.name,
      x: r.x, y: r.y, w: r.w, h: r.h,
      floor: r.floor ?? kit.floor,
      surface: r.surface ?? kit.surface,
      huntLight: r.huntLight ?? kit.huntLight,
      blurb: r.blurb ?? `A ${r.kit.replace(/([A-Z])/g, " $1").toLowerCase()} with too many places to listen.`,
      tags: [...new Set([...kit.tags, ...(r.tags ?? [])])],
    };
  });
  const byId = new Map(rooms.map((r) => [r.id, r]));
  if (byId.size !== rooms.length) throw new Error(`${seed.id}: duplicate room id`);
  if (!byId.has(seed.spawnRoom)) throw new Error(`${seed.id}: spawn room missing`);

  const furniture: Furniture[] = [];
  const hideSpots: HideSpot[] = [];
  for (const room of rooms) {
    const decorated = decorateRoom(room, seed.rooms.find((r) => r.id === room.id)!.kit);
    furniture.push(...decorated.furniture);
    hideSpots.push(...decorated.spots);
  }

  const doors: Door[] = [];
  const seenLinks = new Set<string>();
  for (const link of seed.links) {
    const a = byId.get(link.a);
    const b = byId.get(link.b);
    if (!a || !b) throw new Error(`${seed.id}: link ${link.a}-${link.b} has a missing room`);
    const key = [link.a, link.b].sort().join("|");
    if (seenLinks.has(key)) throw new Error(`${seed.id}: duplicate link ${key}`);
    seenLinks.add(key);
    const boundary = sharedBoundary(a, b);
    if (!boundary) throw new Error(`${seed.id}: ${link.a} and ${link.b} do not share a wall`);
    const kind = link.kind ?? "door";
    const maxWidth = kind === "opening" ? 160 : kind === "secret" ? 84 : 92;
    const width = Math.max(52, Math.min(maxWidth, boundary.overlap - 22));
    doors.push({
      id: `d_${link.a}_${link.b}`,
      x: boundary.x,
      y: boundary.y,
      orient: boundary.orient,
      width,
      roomA: a.id,
      roomB: b.id,
      kind,
      open: link.open ?? kind === "opening",
      hinge: boundary.orient === "h" ? "start" : "end",
      swing: 1,
      ...(kind === "secret" ? { label: "A service hatch, flush with the wall" } : {}),
    });
  }

  const windows: WindowOpening[] = [];
  const entryPoints: EntryPoint[] = [];
  const lights: LightFixture[] = [];
  let windowSeq = 0;

  for (const room of rooms) {
    const sides = roomSides(room);
    const edges = Object.entries(sides) as [Side, (typeof sides)[Side]][];
    for (const [side, edge] of edges) {
      // A side is exterior when no other room touches at least 60 units of it.
      const interior = rooms.some((other) => {
        if (other.id === room.id) return false;
        if (side === "n") return Math.abs(other.y + other.h - room.y) < 1.5 && Math.min(other.x + other.w, room.x + room.w) - Math.max(other.x, room.x) > 60;
        if (side === "s") return Math.abs(other.y - (room.y + room.h)) < 1.5 && Math.min(other.x + other.w, room.x + room.w) - Math.max(other.x, room.x) > 60;
        if (side === "w") return Math.abs(other.x + other.w - room.x) < 1.5 && Math.min(other.y + other.h, room.y + room.h) - Math.max(other.y, room.y) > 60;
        return Math.abs(other.x - (room.x + room.w)) < 1.5 && Math.min(other.y + other.h, room.y + room.h) - Math.max(other.y, room.y) > 60;
      });
      if (interior || edge.length < 120) continue;
      // Keep windows away from doors on the same side. This is checked after
      // exits are added below, so exterior doors temporarily occupy the data.
      const nearExisting = doors.some((d) => {
        if (d.roomB !== "outside" && d.roomA !== room.id && d.roomB !== room.id) return false;
        if (d.orient !== edge.orient) return false;
        if (edge.orient === "h") return Math.abs(d.y - edge.y) < 3 && Math.abs(d.x - edge.x) < 120;
        return Math.abs(d.x - edge.x) < 3 && Math.abs(d.y - edge.y) < 120;
      });
      if (nearExisting) continue;
      const width = Math.min(90, edge.length - 30);
      const win: WindowOpening = {
        id: `w_${room.id}_${side}_${windowSeq++}`,
        x: edge.x, y: edge.y, orient: edge.orient, width, roomId: room.id, tall: edge.length > 260,
      };
      windows.push(win);
    }
  }

  for (const exit of seed.exits) {
    const room = byId.get(exit.roomId);
    if (!room) throw new Error(`${seed.id}: exit room ${exit.roomId} missing`);
    const sides = roomSides(room);
    const edge = sides[exit.side];
    const exterior = !rooms.some((other) => {
      if (other.id === room.id) return false;
      if (exit.side === "n") {
        return Math.abs(other.y + other.h - room.y) < 1.5 &&
          Math.min(other.x + other.w, room.x + room.w) - Math.max(other.x, room.x) > 60;
      }
      if (exit.side === "s") {
        return Math.abs(other.y - (room.y + room.h)) < 1.5 &&
          Math.min(other.x + other.w, room.x + room.w) - Math.max(other.x, room.x) > 60;
      }
      if (exit.side === "w") {
        return Math.abs(other.x + other.w - room.x) < 1.5 &&
          Math.min(other.y + other.h, room.y + room.h) - Math.max(other.y, room.y) > 60;
      }
      return Math.abs(other.x - (room.x + room.w)) < 1.5 &&
        Math.min(other.y + other.h, room.y + room.h) - Math.max(other.y, room.y) > 60;
    });
    if (!exterior) {
      throw new Error(`${seed.id}: exit ${exit.roomId}.${exit.side} is not an exterior wall`);
    }
    const at = clamp(exit.at ?? 0.5, 0.18, 0.82);
    const along = (exit.side === "n" || exit.side === "s")
      ? room.x + room.w * at
      : room.y + room.h * at;
    const width = Math.min(exit.kind === "slider" ? 130 : 96, edge.length - 46);
    const door: Door = {
      id: `exit_${exit.roomId}_${exit.side}`,
      x: exit.side === "n" || exit.side === "s" ? along : edge.x,
      y: exit.side === "e" || exit.side === "w" ? along : edge.y,
      orient: exit.side === "n" || exit.side === "s" ? "h" : "v",
      width,
      roomA: room.id,
      roomB: "outside",
      kind: exit.kind ?? "door",
      open: false,
      label: exit.label ?? `The ${exit.side === "n" ? "north" : exit.side === "s" ? "south" : exit.side === "e" ? "east" : "west"} door`,
      hinge: "start",
      swing: -1,
    };
    doors.push(door);
    const inward = 42;
    const ex = door.x + (exit.side === "w" ? inward : exit.side === "e" ? -inward : 0);
    const ey = door.y + (exit.side === "n" ? inward : exit.side === "s" ? -inward : 0);
    entryPoints.push({
      id: `entry_${exit.roomId}_${exit.side}`,
      name: door.label ?? `The ${exit.side} door`,
      x: ex, y: ey,
      facing: exit.side === "n" ? Math.PI / 2 : exit.side === "s" ? -Math.PI / 2 : exit.side === "w" ? 0 : Math.PI,
      doorId: door.id,
    });
    const porchX = door.x + (exit.side === "w" ? -52 : exit.side === "e" ? 52 : 0);
    const porchY = door.y + (exit.side === "n" ? -52 : exit.side === "s" ? 52 : 0);
    lights.push({
      id: `l_exit_${exit.roomId}_${exit.side}`,
      roomId: "outside", x: porchX, y: porchY, radius: 170,
      color: "#ffd29a", intensity: 0.42, kind: "porch",
    });
  }

  if (entryPoints.length < 4) throw new Error(`${seed.id}: needs at least four killer entrances`);

  // A few exterior windows are also violent entry points. Pick the ones in
  // rooms farthest from the survivor spawn, so every map has multiple angles.
  const spawn = byId.get(seed.spawnRoom)!;
  const spawnCenter = { x: spawn.x + spawn.w / 2, y: spawn.y + spawn.h / 2 };
  const chosenWindows = [...windows]
    .sort((a, b) => Math.hypot(b.x - spawnCenter.x, b.y - spawnCenter.y) - Math.hypot(a.x - spawnCenter.x, a.y - spawnCenter.y))
    .filter((w, i, arr) => arr.findIndex((x) => x.roomId === w.roomId) === i)
    .slice(0, Math.min(4, Math.max(2, Math.ceil(windows.length / 8))));
  for (const win of chosenWindows) {
    const room = byId.get(win.roomId)!;
    if (!room) continue;
    const dim = roomSides(room)[Object.entries(roomSides(room)).find(([, edge]) => edge.x === win.x && edge.y === win.y)?.[0] as Side ?? "n"];
    const inward = 38;
    const ex = win.x + (dim.orient === "v" ? (win.x === room.x ? inward : -inward) : 0);
    const ey = win.y + (dim.orient === "h" ? (win.y === room.y ? inward : -inward) : 0);
    entryPoints.push({
      id: `entry_${win.id}`,
      name: `A window in ${room.name}`,
      x: ex, y: ey,
      facing: dim.orient === "v" ? (win.x === room.x ? 0 : Math.PI) : (win.y === room.y ? Math.PI / 2 : -Math.PI / 2),
      windowId: win.id,
    });
  }

  for (const room of rooms) {
    lights.push({
      id: `l_${room.id}`,
      roomId: room.id,
      x: room.x + room.w / 2,
      y: room.y + room.h / 2,
      radius: clamp(Math.min(room.w, room.h) * 0.58, 100, 280),
      color: room.huntLight === "off" ? "#aeb8b0" : "#ffd3a0",
      intensity: room.huntLight === "off" ? 0.26 : 0.46,
      kind: "ceiling",
      hunt: room.huntLight !== "off",
    });
  }

  const spawnX = spawn.x + spawn.w / 2;
  const spawnY = spawn.y + spawn.h - 44;
  const survivorSpawns: Vec2[] = [-0.22, -0.11, 0, 0.11, 0.22].map((offset) => ({
    x: clamp(spawnX + spawn.w * offset, spawn.x + 38, spawn.x + spawn.w - 38),
    y: clamp(spawnY, spawn.y + 38, spawn.y + spawn.h - 38),
  }));

  const minX = Math.min(...rooms.map((r) => r.x));
  const minY = Math.min(...rooms.map((r) => r.y));
  const maxX = Math.max(...rooms.map((r) => r.x + r.w));
  const maxY = Math.max(...rooms.map((r) => r.y + r.h));
  const bounds = { x0: minX - 280, y0: minY - 280, x1: maxX + 280, y1: maxY + 280 };
  const image = { x0: bounds.x0 - 180, y0: bounds.y0 - 180, w: maxX - minX + 920, h: maxY - minY + 920 };

  return {
    id: seed.id,
    name: seed.name,
    subtitle: seed.subtitle,
    description: seed.description,
    size: seed.size,
    theme: seed.theme,
    timings: seed.timings,
    rooms,
    furniture,
    doors,
    windows,
    hideSpots,
    lights,
    entryPoints,
    survivorSpawns,
    bounds,
    image,
  };
}

export { makeMap };
export type { Side };
