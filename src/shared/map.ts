import type { Door, EntryPoint, Furniture, HideSpot, LightFixture, Room, WindowOpening } from "./types.ts";

/**
 * THE LAST HOUSE
 *
 * Coordinates are world units (roughly centimetres). North is up (negative Y).
 * The plan is original, but follows the room programme of the reference mansion:
 * west bedroom wing, central living/kitchen/foyer, east service wing and garage.
 *
 *   +--------------------------------------------------------------+
 *   | master | hall | breakfast |  patio / terrace   | den | beds   |
 *   | bath   |      | gallery   | kitchen            | lib | hall   |
 *   | office |      |           | foyer | living     | laundry     |
 *   | bed4/2 | bed3 |           |       | dining     | garage      |
 *   +--------------------------------------------------------------+
 */
export const ROOMS: Room[] = [
  {
    id: "master_suite",
    name: "Master Suite",
    x: 220, y: 180, w: 480, h: 360,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "A big bed, too many pillows, and a wardrobe with a door that never quite clicks.",
    tags: ["bedroom", "curtains", "music", "phone"],
  },
  {
    id: "master_bath",
    name: "Master Bath",
    x: 220, y: 540, w: 280, h: 220,
    floor: "marble", surface: "stone", huntLight: "off",
    blurb: "Cold marble. Water ticking somewhere behind the wall.",
    tags: ["bath", "water", "pipe"],
  },
  {
    id: "closet",
    name: "Walk-in Closet",
    x: 500, y: 540, w: 200, h: 160,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "Long coats. Old perfume. A narrow bench under the shelves.",
    tags: ["bedroom", "closet", "music"],
  },
  {
    id: "office",
    name: "Study",
    x: 220, y: 760, w: 280, h: 180,
    floor: "oak", surface: "wood", huntLight: "off",
    blurb: "Paperwork, a dead radio, and a cabinet that sticks.",
    tags: ["study", "radio", "phone", "chair"],
  },
  {
    id: "bath2",
    name: "Bath",
    x: 500, y: 700, w: 200, h: 240,
    floor: "tile", surface: "tile", huntLight: "off",
    blurb: "A deep tub and a linen cabinet that smells of cedar.",
    tags: ["bath", "water", "pipe"],
  },
  {
    id: "west_hall",
    name: "West Hall",
    x: 220, y: 940, w: 480, h: 70,
    floor: "walnut", surface: "wood", huntLight: "dim",
    blurb: "A thin corridor lined with family portraits. None of them look familiar.",
    tags: ["hall", "footsteps", "picture"],
  },
  {
    id: "bedroom4",
    name: "Bedroom One",
    x: 220, y: 1010, w: 280, h: 280,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "A guest room. The bed is made too tightly.",
    tags: ["bedroom", "radio"],
  },
  {
    id: "bedroom2",
    name: "Bedroom Two",
    x: 500, y: 1010, w: 200, h: 280,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "Narrow, warm, and close to the garden door.",
    tags: ["bedroom"],
  },
  {
    id: "corridor",
    name: "Long Corridor",
    x: 700, y: 180, w: 120, h: 1110,
    floor: "walnut", surface: "wood", huntLight: "dim",
    blurb: "The spine of the house. Every floorboard has an opinion.",
    tags: ["hall", "footsteps", "picture", "shadow"],
  },
  {
    id: "bedroom3",
    name: "Bedroom Three",
    x: 820, y: 1040, w: 300, h: 250,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "Someone left a suitcase open on the floor.",
    tags: ["bedroom"],
  },
  {
    id: "breakfast",
    name: "Breakfast Room",
    x: 820, y: 300, w: 300, h: 320,
    floor: "tile", surface: "tile", huntLight: "off",
    blurb: "A round table for four, and a window seat facing the rain.",
    tags: ["kitchen", "glass", "chair", "window"],
  },
  {
    id: "gallery",
    name: "Gallery",
    x: 820, y: 620, w: 300, h: 420,
    floor: "walnut", surface: "wood", huntLight: "dim",
    blurb: "Family photographs, a stopped clock, and too many doors.",
    tags: ["hall", "phone", "picture", "clock", "footsteps", "shadow"],
  },
  {
    id: "foyer",
    name: "Foyer",
    x: 1120, y: 840, w: 260, h: 480,
    floor: "marble", surface: "stone", huntLight: "dim",
    blurb: "A chandelier worth more than the car outside. The front door is locked from the inside.",
    tags: ["hall", "phone", "echo", "shadow", "picture"],
  },
  {
    id: "kitchen",
    name: "Kitchen",
    x: 1120, y: 460, w: 620, h: 380,
    floor: "stone", surface: "stone", huntLight: "off",
    blurb: "Steel, stone, and a fridge that hums a little too loudly.",
    tags: ["kitchen", "glass", "water", "phone", "chair"],
  },
  {
    id: "pantry",
    name: "Pantry",
    x: 1120, y: 300, w: 140, h: 160,
    floor: "tile", surface: "tile", huntLight: "off",
    blurb: "Shelves of preserves. A smell of dust and sugar.",
    tags: ["kitchen", "storage", "glass"],
  },
  {
    id: "living",
    name: "Living Room",
    x: 1380, y: 840, w: 260, h: 480,
    floor: "walnut", surface: "wood", huntLight: "off",
    blurb: "The fireplace is cold, but the room still feels occupied.",
    tags: ["living", "curtains", "fire", "clock"],
  },
  {
    id: "dining",
    name: "Dining Room",
    x: 1640, y: 900, w: 220, h: 300,
    floor: "walnut", surface: "wood", huntLight: "off",
    blurb: "Eight chairs. Seven place settings.",
    tags: ["dining", "chair", "glass", "echo"],
  },
  {
    id: "den",
    name: "Television Room",
    x: 1740, y: 180, w: 260, h: 280,
    floor: "walnut", surface: "wood", huntLight: "off",
    blurb: "A dark television, a deep sofa, and curtains drawn against the garden.",
    tags: ["living", "tv", "curtains", "electronic"],
  },
  {
    id: "east_hall",
    name: "East Hall",
    x: 2000, y: 180, w: 100, h: 520,
    floor: "walnut", surface: "wood", huntLight: "dim",
    blurb: "A servant's corridor. The carpet has been worn thin by patient feet.",
    tags: ["hall", "footsteps", "shadow"],
  },
  {
    id: "bedroom_e",
    name: "Garden Bedroom",
    x: 2100, y: 180, w: 260, h: 260,
    floor: "carpet", surface: "carpet", huntLight: "off",
    blurb: "Pale curtains, a writing desk, and a view of the black garden.",
    tags: ["bedroom", "curtains", "music"],
  },
  {
    id: "linen",
    name: "Linen Room",
    x: 2100, y: 440, w: 110, h: 180,
    floor: "oak", surface: "wood", huntLight: "off",
    blurb: "Stacks of folded sheets, tied with ribbon. The air is impossibly dry.",
    tags: ["storage", "closet"],
  },
  {
    id: "bath4",
    name: "Garden Bath",
    x: 2210, y: 440, w: 150, h: 180,
    floor: "marble", surface: "stone", huntLight: "off",
    blurb: "A small bath with a claw-foot tub and a mirror that fogs for no reason.",
    tags: ["bath", "water", "pipe"],
  },
  {
    id: "library",
    name: "Reading Room",
    x: 1740, y: 460, w: 260, h: 240,
    floor: "walnut", surface: "wood", huntLight: "off",
    blurb: "Books to the ceiling. One shelf sits a little too far from the wall.",
    tags: ["study", "radio", "chair", "curtains", "secret"],
  },
  {
    id: "laundry",
    name: "Laundry",
    x: 1740, y: 700, w: 260, h: 200,
    floor: "tile", surface: "tile", huntLight: "off",
    blurb: "Two quiet machines, a folding table, and the smell of clean cotton.",
    tags: ["utility", "washer", "water", "pipe"],
  },
  {
    id: "mudroom",
    name: "Mudroom",
    x: 2000, y: 700, w: 360, h: 200,
    floor: "slate", surface: "stone", huntLight: "dim",
    blurb: "Boots, coats, and a bench that remembers who sat there last.",
    tags: ["utility", "hall", "phone", "door"],
  },
  {
    id: "garage",
    name: "Garage",
    x: 2000, y: 900, w: 360, h: 420,
    floor: "concrete", surface: "concrete", huntLight: "off",
    blurb: "Cold concrete, two cars, and a smell of petrol and rain.",
    tags: ["garage", "metal", "echo", "car"],
  },
  {
    id: "backhall",
    name: "Back Hall",
    x: 1860, y: 900, w: 140, h: 300,
    floor: "walnut", surface: "wood", huntLight: "off",
    blurb: "A service passage between the dining room and the garage.",
    tags: ["hall", "footsteps", "storage"],
  },
];

export const ROOM_BY_ID: Record<string, Room> = Object.fromEntries(ROOMS.map((r) => [r.id, r]));

export const FURNITURE: Furniture[] = [
  // Master suite
  { id: "ms_rug", roomId: "master_suite", type: "rug", x: 280, y: 200, w: 340, h: 250, solid: false, tone: "red" },
  { id: "ms_bed", roomId: "master_suite", type: "bed", x: 300, y: 220, w: 180, h: 180, tone: "light" },
  { id: "ms_ns1", roomId: "master_suite", type: "nightstand", x: 270, y: 225, w: 28, h: 45 },
  { id: "ms_ns2", roomId: "master_suite", type: "nightstand", x: 490, y: 225, w: 28, h: 45 },
  { id: "ms_lamp", roomId: "master_suite", type: "lamp", x: 500, y: 230, w: 16, h: 16, solid: false, tone: "brass" },
  { id: "ms_wardrobe", roomId: "master_suite", type: "wardrobe", x: 550, y: 205, w: 120, h: 110, tone: "dark" },
  { id: "ms_dresser", roomId: "master_suite", type: "dresser", x: 560, y: 470, w: 130, h: 40 },
  { id: "ms_chair", roomId: "master_suite", type: "armchair", x: 255, y: 455, w: 65, h: 65, tone: "green" },
  { id: "ms_plant", roomId: "master_suite", type: "plant", x: 655, y: 480, w: 32, h: 32 },

  // Master bath
  { id: "mb_tub", roomId: "master_bath", type: "tub", x: 380, y: 560, w: 105, h: 90 },
  { id: "mb_vanity", roomId: "master_bath", type: "vanity", x: 225, y: 560, w: 85, h: 60 },
  { id: "mb_toilet", roomId: "master_bath", type: "toilet", x: 225, y: 680, w: 50, h: 50 },
  { id: "mb_shower", roomId: "master_bath", type: "shower", x: 390, y: 680, w: 90, h: 50 },
  { id: "mb_cabinet", roomId: "master_bath", type: "cabinet", x: 305, y: 700, w: 55, h: 35 },

  // Closet
  { id: "cl_shelfN", roomId: "closet", type: "shelves", x: 510, y: 550, w: 180, h: 30 },
  { id: "cl_shelfS", roomId: "closet", type: "shelves", x: 600, y: 650, w: 80, h: 30 },
  { id: "cl_island", roomId: "closet", type: "dresser", x: 575, y: 590, w: 70, h: 40, solid: false },
  { id: "cl_wardrobe", roomId: "closet", type: "wardrobe", x: 510, y: 640, w: 80, h: 50, tone: "light" },
  { id: "cl_mirror", roomId: "closet", type: "mirror", x: 684, y: 570, w: 12, h: 60, solid: false },

  // Study
  { id: "of_rug", roomId: "office", type: "rug", x: 250, y: 780, w: 230, h: 150, solid: false, tone: "green" },
  { id: "of_desk", roomId: "office", type: "desk", x: 290, y: 790, w: 150, h: 70 },
  { id: "of_chair", roomId: "office", type: "chair", x: 345, y: 868, w: 35, h: 35, tone: "red" },
  { id: "of_shelf", roomId: "office", type: "bookshelf", x: 230, y: 780, w: 40, h: 130 },
  { id: "of_cabinet", roomId: "office", type: "cabinet", x: 440, y: 870, w: 50, h: 60 },
  { id: "of_phone", roomId: "office", type: "phone", x: 400, y: 800, w: 22, h: 18, solid: false },

  // Bath 2
  { id: "b2_shower", roomId: "bath2", type: "shower", x: 620, y: 710, w: 70, h: 85 },
  { id: "b2_toilet", roomId: "bath2", type: "toilet", x: 520, y: 700, w: 50, h: 50 },
  { id: "b2_vanity", roomId: "bath2", type: "vanity", x: 520, y: 780, w: 80, h: 40 },
  { id: "b2_tub", roomId: "bath2", type: "tub", x: 535, y: 840, w: 95, h: 50 },
  { id: "b2_cabinet", roomId: "bath2", type: "cabinet", x: 645, y: 845, w: 45, h: 55 },

  // West hall
  { id: "wh_rug", roomId: "west_hall", type: "rug", x: 240, y: 958, w: 440, h: 42, solid: false, tone: "red" },
  { id: "wh_console", roomId: "west_hall", type: "console", x: 420, y: 955, w: 100, h: 30 },

  // Bedroom 4
  { id: "b4_rug", roomId: "bedroom4", type: "rug", x: 280, y: 1030, w: 190, h: 190, solid: false, tone: "blue" },
  { id: "b4_bed", roomId: "bedroom4", type: "bed", x: 340, y: 1060, w: 150, h: 170, tone: "light" },
  { id: "b4_ns", roomId: "bedroom4", type: "nightstand", x: 300, y: 1060, w: 25, h: 40 },
  { id: "b4_plant", roomId: "bedroom4", type: "plant", x: 460, y: 1024, w: 28, h: 28 },

  // Bedroom 2
  { id: "b2r_rug", roomId: "bedroom2", type: "rug", x: 515, y: 1030, w: 170, h: 190, solid: false, tone: "green" },
  { id: "b2r_bed", roomId: "bedroom2", type: "bed", x: 510, y: 1040, w: 120, h: 140, tone: "red" },
  { id: "b2r_ns", roomId: "bedroom2", type: "nightstand", x: 638, y: 1050, w: 20, h: 35 },
  { id: "b2r_wardrobe", roomId: "bedroom2", type: "wardrobe", x: 505, y: 1200, w: 50, h: 80, tone: "dark" },

  // Corridor
  { id: "co_rug1", roomId: "corridor", type: "rug", x: 718, y: 240, w: 84, h: 480, solid: false, tone: "red" },
  { id: "co_rug2", roomId: "corridor", type: "rug", x: 718, y: 800, w: 84, h: 400, solid: false, tone: "red" },
  { id: "co_bench", roomId: "corridor", type: "bench", x: 710, y: 1050, w: 90, h: 35 },
  { id: "co_plant", roomId: "corridor", type: "plant", x: 770, y: 1240, w: 30, h: 30 },

  // Breakfast
  { id: "br_rug", roomId: "breakfast", type: "rug", x: 880, y: 360, w: 200, h: 160, solid: false, tone: "blue" },
  { id: "br_table", roomId: "breakfast", type: "diningTable", x: 925, y: 395, w: 110, h: 85, tone: "light" },
  { id: "br_c1", roomId: "breakfast", type: "diningChair", x: 900, y: 405, w: 30, h: 30 },
  { id: "br_c2", roomId: "breakfast", type: "diningChair", x: 1035, y: 405, w: 30, h: 30 },
  { id: "br_c3", roomId: "breakfast", type: "diningChair", x: 900, y: 470, w: 30, h: 30 },
  { id: "br_c4", roomId: "breakfast", type: "diningChair", x: 1035, y: 470, w: 30, h: 30 },
  { id: "br_seat", roomId: "breakfast", type: "windowSeat", x: 840, y: 555, w: 240, h: 45, tone: "green" },
  { id: "br_sideboard", roomId: "breakfast", type: "sideboard", x: 840, y: 320, w: 90, h: 45 },
  { id: "br_plant", roomId: "breakfast", type: "plant", x: 1078, y: 330, w: 30, h: 30 },

  // Gallery
  { id: "ga_rug", roomId: "gallery", type: "rug", x: 860, y: 700, w: 120, h: 140, solid: false, tone: "red" },
  { id: "ga_console", roomId: "gallery", type: "console", x: 890, y: 650, w: 120, h: 35 },
  { id: "ga_phone", roomId: "gallery", type: "phone", x: 940, y: 660, w: 22, h: 18, solid: false },
  { id: "ga_clock", roomId: "gallery", type: "clock", x: 1045, y: 650, w: 45, h: 90 },
  { id: "ga_bench", roomId: "gallery", type: "bench", x: 845, y: 900, w: 95, h: 35 },
  { id: "ga_cabinet", roomId: "gallery", type: "cabinet", x: 1030, y: 940, w: 80, h: 60 },
  { id: "ga_plant", roomId: "gallery", type: "plant", x: 840, y: 990, w: 30, h: 30 },

  // Foyer
  { id: "fo_rug", roomId: "foyer", type: "rug", x: 1170, y: 990, w: 160, h: 200, solid: false, tone: "red" },
  { id: "fo_console", roomId: "foyer", type: "console", x: 1135, y: 880, w: 120, h: 35 },
  { id: "fo_coat", roomId: "foyer", type: "wardrobe", x: 1290, y: 880, w: 70, h: 100, tone: "dark" },
  { id: "fo_bench", roomId: "foyer", type: "bench", x: 1160, y: 1120, w: 80, h: 35 },
  { id: "fo_plant", roomId: "foyer", type: "plant", x: 1145, y: 1240, w: 32, h: 32 },

  // Kitchen
  { id: "ki_island", roomId: "kitchen", type: "island", x: 1300, y: 610, w: 220, h: 85, tone: "light" },
  { id: "ki_stools", roomId: "kitchen", type: "stools", x: 1320, y: 570, w: 170, h: 30 },
  { id: "ki_counterW", roomId: "kitchen", type: "counter", x: 1120, y: 510, w: 65, h: 270 },
  { id: "ki_counterN", roomId: "kitchen", type: "counter", x: 1290, y: 470, w: 300, h: 55 },
  { id: "ki_stove", roomId: "kitchen", type: "stove", x: 1590, y: 470, w: 95, h: 60 },
  { id: "ki_fridge", roomId: "kitchen", type: "fridge", x: 1685, y: 470, w: 55, h: 100 },
  { id: "ki_cupboard", roomId: "kitchen", type: "cabinet", x: 1625, y: 760, w: 90, h: 65, tone: "dark" },
  { id: "ki_cart", roomId: "kitchen", type: "barCart", x: 1595, y: 600, w: 45, h: 70 },
  { id: "ki_plant", roomId: "kitchen", type: "plant", x: 1685, y: 720, w: 30, h: 30 },

  // Pantry
  { id: "pa_shelfN", roomId: "pantry", type: "pantryShelf", x: 1135, y: 315, w: 110, h: 30 },
  { id: "pa_shelfS", roomId: "pantry", type: "pantryShelf", x: 1125, y: 350, w: 30, h: 90 },
  { id: "pa_box", roomId: "pantry", type: "boxes", x: 1220, y: 405, w: 30, h: 40, solid: false },

  // Living
  { id: "li_rug", roomId: "living", type: "rug", x: 1420, y: 975, w: 190, h: 220, solid: false, tone: "red" },
  { id: "li_sofa", roomId: "living", type: "sofa", x: 1400, y: 1130, w: 180, h: 75, tone: "green" },
  { id: "li_table", roomId: "living", type: "coffeeTable", x: 1460, y: 1005, w: 100, h: 55 },
  { id: "li_chair", roomId: "living", type: "armchair", x: 1555, y: 1050, w: 60, h: 60, tone: "red", solid: false },
  { id: "li_fire", roomId: "living", type: "fireplace", x: 1582, y: 895, w: 55, h: 90 },
  { id: "li_side", roomId: "living", type: "sideTable", x: 1570, y: 1130, w: 45, h: 45 },
  { id: "li_curtains", roomId: "living", type: "curtains", x: 1598, y: 1215, w: 42, h: 85, solid: false },
  { id: "li_plant", roomId: "living", type: "plant", x: 1398, y: 1260, w: 32, h: 32 },

  // Dining
  { id: "di_rug", roomId: "dining", type: "rug", x: 1685, y: 950, w: 145, h: 150, solid: false, tone: "blue" },
  { id: "di_table", roomId: "dining", type: "diningTable", x: 1705, y: 975, w: 110, h: 95, tone: "dark" },
  { id: "di_c1", roomId: "dining", type: "diningChair", x: 1680, y: 985, w: 30, h: 30 },
  { id: "di_c2", roomId: "dining", type: "diningChair", x: 1810, y: 985, w: 30, h: 30 },
  { id: "di_c3", roomId: "dining", type: "diningChair", x: 1680, y: 1035, w: 30, h: 30 },
  { id: "di_c4", roomId: "dining", type: "diningChair", x: 1810, y: 1035, w: 30, h: 30 },
  { id: "di_c5", roomId: "dining", type: "diningChair", x: 1740, y: 945, w: 30, h: 30 },
  { id: "di_c6", roomId: "dining", type: "diningChair", x: 1740, y: 1080, w: 30, h: 30 },
  { id: "di_buffet", roomId: "dining", type: "buffet", x: 1670, y: 1120, w: 120, h: 50 },
  { id: "di_side", roomId: "dining", type: "sideboard", x: 1798, y: 920, w: 50, h: 110 },

  // Den
  { id: "de_rug", roomId: "den", type: "rug", x: 1790, y: 250, w: 160, h: 140, solid: false, tone: "green" },
  { id: "de_tv", roomId: "den", type: "tv", x: 1780, y: 198, w: 160, h: 32, tone: "dark" },
  { id: "de_sofa", roomId: "den", type: "sofa", x: 1790, y: 330, w: 145, h: 60, tone: "dark" },
  { id: "de_coffee", roomId: "den", type: "coffeeTable", x: 1825, y: 268, w: 72, h: 40 },
  { id: "de_chair", roomId: "den", type: "armchair", x: 1950, y: 330, w: 45, h: 45, tone: "red", solid: false },
  { id: "de_media", roomId: "den", type: "cabinet", x: 1785, y: 395, w: 85, h: 45, tone: "dark" },
  { id: "de_plant", roomId: "den", type: "plant", x: 1945, y: 200, w: 30, h: 30 },

  // Library
  { id: "lb_rug", roomId: "library", type: "rug", x: 1800, y: 545, w: 180, h: 120, solid: false, tone: "red" },
  { id: "lb_shelfW", roomId: "library", type: "bookshelf", x: 1745, y: 470, w: 40, h: 60 },
  { id: "lb_shelfN", roomId: "library", type: "bookshelf", x: 1800, y: 465, w: 180, h: 35 },
  { id: "lb_table", roomId: "library", type: "desk", x: 1835, y: 570, w: 110, h: 65 },
  { id: "lb_chair", roomId: "library", type: "chair", x: 1875, y: 645, w: 30, h: 30, tone: "green" },
  { id: "lb_arm", roomId: "library", type: "armchair", x: 1815, y: 640, w: 40, h: 40, tone: "red", solid: false },
  { id: "lb_curtains", roomId: "library", type: "curtains", x: 1958, y: 480, w: 38, h: 100, solid: false },
  { id: "lb_plant", roomId: "library", type: "plant", x: 1965, y: 630, w: 28, h: 28 },

  // Laundry
  { id: "la_washer", roomId: "laundry", type: "washer", x: 1745, y: 710, w: 55, h: 55 },
  { id: "la_dryer", roomId: "laundry", type: "dryer", x: 1745, y: 770, w: 55, h: 55 },
  { id: "la_cupboard", roomId: "laundry", type: "cabinet", x: 1815, y: 840, w: 70, h: 50, tone: "light" },
  { id: "la_basket", roomId: "laundry", type: "boxes", x: 1860, y: 710, w: 35, h: 35, solid: false },

  // Mudroom
  { id: "mu_rug", roomId: "mudroom", type: "rug", x: 2030, y: 715, w: 300, h: 165, solid: false, tone: "green" },
  { id: "mu_bench", roomId: "mudroom", type: "bench", x: 2040, y: 720, w: 170, h: 40 },
  { id: "mu_locker", roomId: "mudroom", type: "locker", x: 2200, y: 815, w: 140, h: 65, tone: "dark" },
  { id: "mu_rack", roomId: "mudroom", type: "coatRack", x: 2050, y: 830, w: 35, h: 35 },
  { id: "mu_shelf", roomId: "mudroom", type: "shelves", x: 2040, y: 840, w: 80, h: 35 },
  { id: "mu_plant", roomId: "mudroom", type: "plant", x: 2320, y: 710, w: 30, h: 30 },

  // Garage
  { id: "ga_car1", roomId: "garage", type: "car", x: 2060, y: 950, w: 100, h: 230, tone: "blue" },
  { id: "ga_car2", roomId: "garage", type: "car", x: 2240, y: 950, w: 100, h: 230, tone: "light" },
  { id: "ga_boxes", roomId: "garage", type: "boxes", x: 2010, y: 1230, w: 70, h: 70 },
  { id: "ga_box2", roomId: "garage", type: "boxes", x: 2310, y: 1240, w: 40, h: 55, solid: false },

  // East hall
  { id: "eh_rug", roomId: "east_hall", type: "rug", x: 2006, y: 240, w: 88, h: 380, solid: false, tone: "red" },
  { id: "eh_console", roomId: "east_hall", type: "console", x: 2035, y: 600, w: 50, h: 30 },
  { id: "eh_plant", roomId: "east_hall", type: "plant", x: 2010, y: 655, w: 28, h: 28 },

  // Garden bedroom
  { id: "be_rug", roomId: "bedroom_e", type: "rug", x: 2180, y: 200, w: 170, h: 190, solid: false, tone: "green" },
  { id: "be_bed", roomId: "bedroom_e", type: "bed", x: 2200, y: 210, w: 150, h: 160, tone: "light" },
  { id: "be_wardrobe", roomId: "bedroom_e", type: "wardrobe", x: 2110, y: 180, w: 70, h: 75, tone: "light" },
  { id: "be_plant", roomId: "bedroom_e", type: "plant", x: 2325, y: 405, w: 25, h: 25 },

  // Linen
  { id: "ln_shelfN", roomId: "linen", type: "shelves", x: 2110, y: 450, w: 80, h: 30 },
  { id: "ln_shelfS", roomId: "linen", type: "shelves", x: 2110, y: 590, w: 80, h: 30 },
  { id: "ln_box", roomId: "linen", type: "boxes", x: 2120, y: 500, w: 55, h: 70, solid: false },

  // Bath 4
  { id: "bt4_tub", roomId: "bath4", type: "tub", x: 2303, y: 455, w: 45, h: 80 },
  { id: "bt4_toilet", roomId: "bath4", type: "toilet", x: 2215, y: 560, w: 40, h: 45 },
  { id: "bt4_vanity", roomId: "bath4", type: "vanity", x: 2300, y: 560, w: 50, h: 55 },

  // Back hall
  { id: "bh_rug", roomId: "backhall", type: "rug", x: 1870, y: 990, w: 120, h: 160, solid: false, tone: "red" },
  { id: "bh_cupboard", roomId: "backhall", type: "cabinet", x: 1872, y: 918, w: 70, h: 60 },
  { id: "bh_box", roomId: "backhall", type: "boxes", x: 1955, y: 1120, w: 30, h: 50, solid: false },
];

export const DOORS: Door[] = [
  // exterior
  { id: "front_door", x: 1250, y: 1320, orient: "h", width: 90, roomA: "foyer", roomB: "outside", kind: "door", open: false, hinge: "start", swing: -1, label: "Front Door" },
  { id: "patio_slider", x: 940, y: 300, orient: "h", width: 140, roomA: "breakfast", roomB: "outside", kind: "slider", open: false, label: "Patio Slider" },
  { id: "kitchen_slider", x: 1520, y: 460, orient: "h", width: 130, roomA: "kitchen", roomB: "outside", kind: "slider", open: false, label: "Terrace Door" },
  { id: "master_garden", x: 420, y: 180, orient: "h", width: 100, roomA: "master_suite", roomB: "outside", kind: "door", open: false, label: "Garden Doors" },
  { id: "den_garden", x: 1850, y: 180, orient: "h", width: 100, roomA: "den", roomB: "outside", kind: "door", open: false, label: "Garden Doors" },
  { id: "mudroom_out", x: 2360, y: 800, orient: "v", width: 90, roomA: "mudroom", roomB: "outside", kind: "door", open: false, label: "Side Door" },
  { id: "garage_out", x: 2180, y: 1320, orient: "h", width: 220, roomA: "garage", roomB: "outside", kind: "door", open: false, label: "Garage Door" },

  // west wing
  { id: "d_master_corridor", x: 700, y: 360, orient: "v", width: 86, roomA: "master_suite", roomB: "corridor", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_master_bath", x: 330, y: 540, orient: "h", width: 78, roomA: "master_suite", roomB: "master_bath", kind: "door", open: false, hinge: "start", swing: 1 },
  { id: "d_closet_master", x: 590, y: 540, orient: "h", width: 80, roomA: "master_suite", roomB: "closet", kind: "door", open: true, hinge: "end", swing: -1 },
  { id: "d_closet_corridor", x: 700, y: 620, orient: "v", width: 80, roomA: "closet", roomB: "corridor", kind: "door", open: false, hinge: "end", swing: 1 },
  { id: "d_closet_bath", x: 590, y: 700, orient: "h", width: 80, roomA: "closet", roomB: "bath2", kind: "door", open: false, hinge: "start", swing: 1 },
  { id: "d_office_hall", x: 330, y: 940, orient: "h", width: 80, roomA: "office", roomB: "west_hall", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_bath2_hall", x: 590, y: 940, orient: "h", width: 80, roomA: "bath2", roomB: "west_hall", kind: "door", open: false, hinge: "end", swing: -1 },
  { id: "d_westhall_corridor", x: 700, y: 975, orient: "v", width: 80, roomA: "west_hall", roomB: "corridor", kind: "opening", open: true },
  { id: "d_bed4_hall", x: 270, y: 1010, orient: "h", width: 80, roomA: "bedroom4", roomB: "west_hall", kind: "door", open: false, hinge: "start", swing: -1 },
  { id: "d_bed2_corridor", x: 700, y: 1120, orient: "v", width: 86, roomA: "bedroom2", roomB: "corridor", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_bed3_corridor", x: 820, y: 1140, orient: "v", width: 86, roomA: "bedroom3", roomB: "corridor", kind: "door", open: false, hinge: "end", swing: -1 },
  { id: "d_bed3_foyer", x: 1120, y: 1160, orient: "v", width: 86, roomA: "bedroom3", roomB: "foyer", kind: "door", open: false, hinge: "start", swing: 1 },

  // centre
  { id: "d_corridor_breakfast", x: 820, y: 420, orient: "v", width: 86, roomA: "corridor", roomB: "breakfast", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_corridor_gallery", x: 820, y: 720, orient: "v", width: 100, roomA: "corridor", roomB: "gallery", kind: "opening", open: true },
  { id: "d_breakfast_gallery", x: 960, y: 620, orient: "h", width: 130, roomA: "breakfast", roomB: "gallery", kind: "opening", open: true },
  { id: "d_pantry_kitchen", x: 1200, y: 460, orient: "h", width: 80, roomA: "pantry", roomB: "kitchen", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_gallery_kitchen", x: 1120, y: 730, orient: "v", width: 120, roomA: "gallery", roomB: "kitchen", kind: "opening", open: true },
  { id: "d_gallery_foyer", x: 1120, y: 920, orient: "v", width: 110, roomA: "gallery", roomB: "foyer", kind: "opening", open: true },
  { id: "d_foyer_kitchen", x: 1240, y: 840, orient: "h", width: 120, roomA: "foyer", roomB: "kitchen", kind: "opening", open: true },
  { id: "d_foyer_living", x: 1380, y: 1080, orient: "v", width: 160, roomA: "foyer", roomB: "living", kind: "opening", open: true },
  { id: "d_living_dining", x: 1640, y: 1020, orient: "v", width: 140, roomA: "living", roomB: "dining", kind: "opening", open: true },
  { id: "d_dining_backhall", x: 1860, y: 1050, orient: "v", width: 100, roomA: "dining", roomB: "backhall", kind: "opening", open: true },

  // east wing
  { id: "d_kitchen_library", x: 1740, y: 600, orient: "v", width: 120, roomA: "kitchen", roomB: "library", kind: "opening", open: true },
  { id: "d_library_den", x: 1850, y: 460, orient: "h", width: 90, roomA: "library", roomB: "den", kind: "door", open: false, hinge: "start", swing: 1 },
  { id: "d_den_easthall", x: 2000, y: 300, orient: "v", width: 86, roomA: "den", roomB: "east_hall", kind: "door", open: false, hinge: "start", swing: -1 },
  { id: "d_easthall_bedroom", x: 2100, y: 300, orient: "v", width: 86, roomA: "east_hall", roomB: "bedroom_e", kind: "door", open: true, hinge: "end", swing: 1 },
  { id: "d_easthall_linen", x: 2100, y: 530, orient: "v", width: 70, roomA: "east_hall", roomB: "linen", kind: "door", open: false, hinge: "start", swing: 1 },
  { id: "d_bedroom_bath4", x: 2270, y: 440, orient: "h", width: 70, roomA: "bedroom_e", roomB: "bath4", kind: "door", open: false, hinge: "end", swing: -1 },
  { id: "d_easthall_mudroom", x: 2050, y: 700, orient: "h", width: 86, roomA: "east_hall", roomB: "mudroom", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_library_laundry", x: 1840, y: 700, orient: "h", width: 80, roomA: "library", roomB: "laundry", kind: "door", open: false, hinge: "end", swing: -1 },
  { id: "d_mudroom_laundry", x: 2000, y: 800, orient: "v", width: 86, roomA: "mudroom", roomB: "laundry", kind: "door", open: true, hinge: "start", swing: 1 },
  { id: "d_mudroom_garage", x: 2180, y: 900, orient: "h", width: 86, roomA: "mudroom", roomB: "garage", kind: "door", open: false, hinge: "start", swing: -1 },
  { id: "d_laundry_backhall", x: 1920, y: 900, orient: "h", width: 86, roomA: "laundry", roomB: "backhall", kind: "door", open: true, hinge: "end", swing: 1 },
  { id: "d_backhall_garage", x: 2000, y: 1080, orient: "v", width: 86, roomA: "backhall", roomB: "garage", kind: "door", open: false, hinge: "start", swing: 1 },
  { id: "d_library_secret", x: 2000, y: 650, orient: "v", width: 80, roomA: "library", roomB: "east_hall", kind: "secret", open: false, label: "A shelf, slightly proud of the wall" },
];

export const WINDOWS: WindowOpening[] = [
  { id: "w_ms_n", x: 560, y: 180, orient: "h", width: 70, roomId: "master_suite" },
  { id: "w_ms_w", x: 220, y: 300, orient: "v", width: 90, roomId: "master_suite", tall: true },
  { id: "w_mb_w", x: 220, y: 640, orient: "v", width: 70, roomId: "master_bath" },
  { id: "w_of_w", x: 220, y: 850, orient: "v", width: 70, roomId: "office" },
  { id: "w_b4_w", x: 220, y: 1120, orient: "v", width: 80, roomId: "bedroom4" },
  { id: "w_b4_s", x: 350, y: 1290, orient: "h", width: 90, roomId: "bedroom4" },
  { id: "w_b2_s", x: 600, y: 1290, orient: "h", width: 70, roomId: "bedroom2" },
  { id: "w_pantry_n", x: 1190, y: 300, orient: "h", width: 80, roomId: "pantry" },
  { id: "w_kitchen_n1", x: 1350, y: 460, orient: "h", width: 90, roomId: "kitchen" },
  { id: "w_kitchen_n2", x: 1660, y: 460, orient: "h", width: 70, roomId: "kitchen" },
  { id: "w_b3_s", x: 965, y: 1290, orient: "h", width: 90, roomId: "bedroom3" },
  { id: "w_living_s", x: 1470, y: 1320, orient: "h", width: 100, roomId: "living", tall: true },
  { id: "w_dining_s", x: 1750, y: 1200, orient: "h", width: 100, roomId: "dining" },
  { id: "w_back_s", x: 1930, y: 1200, orient: "h", width: 50, roomId: "backhall" },
  { id: "w_den_n", x: 1930, y: 180, orient: "h", width: 80, roomId: "den" },
  { id: "w_be_n", x: 2280, y: 180, orient: "h", width: 90, roomId: "bedroom_e" },
  { id: "w_be_e", x: 2360, y: 300, orient: "v", width: 90, roomId: "bedroom_e", tall: true },
  { id: "w_bath4_e", x: 2360, y: 540, orient: "v", width: 60, roomId: "bath4" },
  { id: "w_garage_e", x: 2360, y: 1100, orient: "v", width: 80, roomId: "garage" },
];

export const HIDE_SPOTS: HideSpot[] = [
  { id: "hs_master_bed", name: "Under the Master Bed", roomId: "master_suite", type: "underbed", x: 390, y: 310, ax: 390, ay: 448, facing: Math.PI / 2, quality: 2, furnitureId: "ms_bed", sense: "Dust. A dropped earring. The floorboards carry every step." },
  { id: "hs_master_wardrobe", name: "Master Wardrobe", roomId: "master_suite", type: "slats", x: 610, y: 250, ax: 610, ay: 345, facing: Math.PI / 2, quality: 3, furnitureId: "ms_wardrobe", sense: "Dry-cleaned wool and old cedar. Through the slats: the bed, the door, nothing else." },
  { id: "hs_master_bath", name: "Bath Cabinet", roomId: "master_bath", type: "cabinet", x: 332, y: 717, ax: 332, ay: 672, facing: Math.PI / 2, quality: 1, furnitureId: "mb_cabinet", sense: "Bottles knock together when you breathe. The pipes are loud." },
  { id: "hs_closet", name: "Coat Cupboard", roomId: "closet", type: "slats", x: 550, y: 665, ax: 590, ay: 620, facing: -Math.PI / 2, quality: 2, furnitureId: "cl_wardrobe", sense: "A row of shoulders in the dark. You cannot tell coats from people." },
  { id: "hs_office", name: "Filing Cabinet", roomId: "office", type: "cabinet", x: 465, y: 900, ax: 410, ay: 900, facing: Math.PI, quality: 1, furnitureId: "of_cabinet", sense: "The drawer will not close all the way. You can see the desk lamp." },
  { id: "hs_bath2", name: "Cedar Cabinet", roomId: "bath2", type: "cabinet", x: 667, y: 872, ax: 620, ay: 872, facing: Math.PI, quality: 1, furnitureId: "b2_cabinet", sense: "Warm towels and the tick of the radiator." },
  { id: "hs_bed4_under", name: "Under the Guest Bed", roomId: "bedroom4", type: "underbed", x: 415, y: 1145, ax: 415, ay: 1245, facing: Math.PI / 2, quality: 2, furnitureId: "b4_bed", sense: "A low world of dust and suitcase wheels. Feet will fill the doorway." },
  { id: "hs_bed2_wardrobe", name: "Narrow Wardrobe", roomId: "bedroom2", type: "slats", x: 530, y: 1240, ax: 590, ay: 1240, facing: 0, quality: 2, furnitureId: "b2r_wardrobe", sense: "Your back against the wall. The door has a gap the width of a finger." },
  { id: "hs_bed2_under", name: "Under the Bed", roomId: "bedroom2", type: "underbed", x: 575, y: 1110, ax: 590, ay: 1230, facing: Math.PI / 2, quality: 2, furnitureId: "b2r_bed", sense: "The springs are inches above your face. Every footstep travels through the floor." },
  { id: "hs_breakfast", name: "Window Seat", roomId: "breakfast", type: "seat", x: 960, y: 575, ax: 960, ay: 530, facing: -Math.PI / 2, quality: 1, furnitureId: "br_seat", sense: "Rain on the glass behind you. The cushion smells faintly of someone else." },
  { id: "hs_gallery", name: "Hall Cabinet", roomId: "gallery", type: "cabinet", x: 1070, y: 970, ax: 1070, ay: 910, facing: -Math.PI / 2, quality: 2, furnitureId: "ga_cabinet", sense: "A gap under the door. You can see the foyer light and hear the clock." },
  { id: "hs_pantry", name: "Behind the Shelves", roomId: "pantry", type: "pantry", x: 1140, y: 395, ax: 1180, ay: 395, facing: Math.PI, quality: 2, furnitureId: "pa_shelfS", sense: "Glass jars. A smell of sugar. The shelves hide you from the door." },
  { id: "hs_kitchen", name: "Broom Cupboard", roomId: "kitchen", type: "cabinet", x: 1672, y: 795, ax: 1672, ay: 735, facing: -Math.PI / 2, quality: 1, furnitureId: "ki_cupboard", sense: "Bleach, mop water, and a gap where the door no longer latches." },
  { id: "hs_foyer", name: "Coat Closet", roomId: "foyer", type: "slats", x: 1325, y: 935, ax: 1278, ay: 935, facing: Math.PI, quality: 3, furnitureId: "fo_coat", sense: "A dead man's overcoat, still shaped like shoulders. The foyer light leaks in." },
  { id: "hs_living_curtains", name: "Behind the Curtains", roomId: "living", type: "curtains", x: 1600, y: 1250, ax: 1555, ay: 1250, facing: Math.PI, quality: 1, furnitureId: "li_curtains", sense: "Velvet against your face. You can see the whole room through a seam." },
  { id: "hs_living_sofa", name: "Under the Sofa", roomId: "living", type: "underbed", x: 1490, y: 1170, ax: 1490, ay: 1240, facing: Math.PI / 2, quality: 2, furnitureId: "li_sofa", sense: "Loose change and a child's marble. The cushions sag above you." },
  { id: "hs_dining", name: "Dining Buffet", roomId: "dining", type: "cabinet", x: 1730, y: 1145, ax: 1730, ay: 1085, facing: -Math.PI / 2, quality: 1, furnitureId: "di_buffet", sense: "Silverware. The smell of polish. The table is a dark shape nearby." },
  { id: "hs_den_media", name: "Media Cabinet", roomId: "den", type: "cabinet", x: 1810, y: 415, ax: 1905, ay: 420, facing: Math.PI, quality: 1, furnitureId: "de_media", sense: "Coiled cables and the dead television. You can see its black screen." },
  { id: "hs_den_sofa", name: "Under the Sofa", roomId: "den", type: "underbed", x: 1855, y: 360, ax: 1965, ay: 360, facing: Math.PI, quality: 2, furnitureId: "de_sofa", sense: "Crumbs, a lighter, and a smell of old smoke." },
  { id: "hs_library_curtains", name: "Reading Curtains", roomId: "library", type: "curtains", x: 1978, y: 530, ax: 1915, ay: 530, facing: Math.PI, quality: 1, furnitureId: "lb_curtains", sense: "Heavy fabric, and behind it, a shelf that is not flush with the wall." },
  { id: "hs_laundry_cupboard", name: "Laundry Cupboard", roomId: "laundry", type: "cabinet", x: 1850, y: 865, ax: 1920, ay: 865, facing: 0, quality: 2, furnitureId: "la_cupboard", sense: "Powder, lint, and the low hum of the pipes." },
  { id: "hs_laundry_machines", name: "Behind the Machines", roomId: "laundry", type: "machines", x: 1812, y: 775, ax: 1875, ay: 775, facing: Math.PI, quality: 1, furnitureId: "la_washer", sense: "A narrow gap. You can feel the cold drum against your back." },
  { id: "hs_mudroom", name: "Mudroom Locker", roomId: "mudroom", type: "slats", x: 2270, y: 850, ax: 2270, ay: 790, facing: -Math.PI / 2, quality: 2, furnitureId: "mu_locker", sense: "Someone's boots, someone's coat. The side door is close." },
  { id: "hs_garage_trunk", name: "Car Trunk", roomId: "garage", type: "trunk", x: 2110, y: 1210, ax: 2110, ay: 1260, facing: Math.PI / 2, quality: 2, furnitureId: "ga_car1", sense: "Dark. Petrol. The metal is cold and the latch is loose." },
  { id: "hs_garage_boxes", name: "Behind the Boxes", roomId: "garage", type: "cabinet", x: 2045, y: 1265, ax: 2115, ay: 1265, facing: Math.PI, quality: 1, furnitureId: "ga_boxes", sense: "Cardboard, old paint, a smell of mice. You can see the garage door." },
  { id: "hs_bed_e_wardrobe", name: "Garden Wardrobe", roomId: "bedroom_e", type: "slats", x: 2145, y: 217, ax: 2145, ay: 300, facing: Math.PI / 2, quality: 3, furnitureId: "be_wardrobe", sense: "Linen and lavender. Through the slats: the bed, the window, the dark garden." },
  { id: "hs_bed_e_under", name: "Under the Garden Bed", roomId: "bedroom_e", type: "underbed", x: 2275, y: 290, ax: 2275, ay: 400, facing: Math.PI / 2, quality: 2, furnitureId: "be_bed", sense: "The floor is cold. A curtain moves against the window." },
  { id: "hs_bath4", name: "Vanity Cupboard", roomId: "bath4", type: "cabinet", x: 2325, y: 588, ax: 2278, ay: 588, facing: Math.PI, quality: 1, furnitureId: "bt4_vanity", sense: "Pills, cotton, a leaking pipe. Your knees are against the door." },
  { id: "hs_linen", name: "Linen Cupboard", roomId: "linen", type: "cabinet", x: 2150, y: 520, ax: 2150, ay: 560, facing: Math.PI / 2, quality: 3, furnitureId: "ln_box", sense: "Sheets on every side. The air is so dry it hurts to breathe." },
  { id: "hs_backhall", name: "Service Cupboard", roomId: "backhall", type: "cabinet", x: 1905, y: 950, ax: 1905, ay: 1005, facing: Math.PI / 2, quality: 1, furnitureId: "bh_cupboard", sense: "Fuse boxes and a smell of hot dust. You can hear the garage." },
  { id: "hs_bed3_under", name: "Under the Bed", roomId: "bedroom3", type: "underbed", x: 945, y: 1125, ax: 945, ay: 1220, facing: Math.PI / 2, quality: 2, furnitureId: "b3_bed", sense: "A suitcase blocks half the light. Dust drifts when you breathe." },
  { id: "hs_bed3_wardrobe", name: "Bedroom Wardrobe", roomId: "bedroom3", type: "slats", x: 1070, y: 1230, ax: 1070, ay: 1160, facing: Math.PI / 2, quality: 2, furnitureId: "b3_wardrobe", sense: "A child's coat and the smell of chalk. The door gap shows the corridor." },
];

// Bedroom three furniture is appended so the spot list above reads in room order.
FURNITURE.push(
  { id: "b3_rug", roomId: "bedroom3", type: "rug", x: 840, y: 1050, w: 200, h: 190, solid: false, tone: "green" },
  { id: "b3_bed", roomId: "bedroom3", type: "bed", x: 880, y: 1070, w: 130, h: 110, tone: "light" },
  { id: "b3_wardrobe", roomId: "bedroom3", type: "wardrobe", x: 1040, y: 1190, w: 60, h: 80, tone: "dark" },
  { id: "b3_desk", roomId: "bedroom3", type: "desk", x: 1035, y: 1050, w: 65, h: 45 },
  { id: "b3_chair", roomId: "bedroom3", type: "chair", x: 1035, y: 1105, w: 30, h: 30 },
);

export const LIGHTS: LightFixture[] = [
  { id: "l_porch", roomId: "foyer", x: 1250, y: 1380, radius: 190, color: "#ffd9a0", intensity: 0.8, kind: "porch" },
  { id: "l_pool", roomId: "outside", x: 1350, y: -160, radius: 260, color: "#9fe8ff", intensity: 0.65, kind: "pool" },
  { id: "l_patio1", roomId: "outside", x: 1010, y: 250, radius: 170, color: "#ffce8a", intensity: 0.45, kind: "porch" },
  { id: "l_patio2", roomId: "outside", x: 1640, y: 250, radius: 170, color: "#ffce8a", intensity: 0.45, kind: "porch" },
  { id: "l_foyer", roomId: "foyer", x: 1250, y: 1060, radius: 230, color: "#ffd7a1", intensity: 0.65, kind: "ceiling", hunt: true },
  { id: "l_corridor1", roomId: "corridor", x: 760, y: 480, radius: 140, color: "#ffc985", intensity: 0.5, kind: "sconce", hunt: true },
  { id: "l_corridor2", roomId: "corridor", x: 760, y: 980, radius: 140, color: "#ffc985", intensity: 0.5, kind: "sconce", hunt: true },
  { id: "l_gallery", roomId: "gallery", x: 970, y: 780, radius: 160, color: "#ffd7a1", intensity: 0.45, kind: "sconce", hunt: true },
  { id: "l_fire", roomId: "living", x: 1610, y: 940, radius: 130, color: "#ff9c5a", intensity: 0.55, kind: "fire", hunt: true },
  { id: "l_fridge", roomId: "kitchen", x: 1712, y: 520, radius: 90, color: "#cfe8ff", intensity: 0.35, kind: "fridge" },
  { id: "l_tv", roomId: "den", x: 1860, y: 300, radius: 150, color: "#8fb9ff", intensity: 0.4, kind: "tv" },
  { id: "l_library", roomId: "library", x: 1900, y: 600, radius: 120, color: "#ffcf94", intensity: 0.5, kind: "lamp", hunt: true },
  { id: "l_mud", roomId: "mudroom", x: 2180, y: 800, radius: 160, color: "#ffe0b0", intensity: 0.55, kind: "ceiling", hunt: true },
  { id: "l_garage", roomId: "garage", x: 2180, y: 1100, radius: 190, color: "#d8ecff", intensity: 0.45, kind: "ceiling", hunt: true },
  { id: "l_easthall", roomId: "east_hall", x: 2050, y: 480, radius: 120, color: "#ffc985", intensity: 0.4, kind: "sconce", hunt: true },
];

export const ENTRY_POINTS: EntryPoint[] = [
  { id: "entry_front", name: "The front door", x: 1250, y: 1265, facing: -Math.PI / 2, doorId: "front_door" },
  { id: "entry_patio", name: "The patio slider", x: 940, y: 350, facing: Math.PI / 2, doorId: "patio_slider" },
  { id: "entry_terrace", name: "The kitchen terrace", x: 1520, y: 560, facing: Math.PI / 2, doorId: "kitchen_slider" },
  { id: "entry_master", name: "The master garden doors", x: 420, y: 470, facing: Math.PI / 2, doorId: "master_garden" },
  { id: "entry_den", name: "The garden doors", x: 1955, y: 250, facing: Math.PI / 2, doorId: "den_garden" },
  { id: "entry_mudroom", name: "The mudroom side door", x: 2280, y: 790, facing: Math.PI, doorId: "mudroom_out" },
  { id: "entry_garage", name: "The garage", x: 2180, y: 1275, facing: -Math.PI / 2, doorId: "garage_out" },
  // Windows are not walk-through routes; they are violent, one-way entrances
  // that put the killer inside a room without announcing which door opened.
  { id: "entry_study_window", name: "The study window", x: 275, y: 900, facing: 0, windowId: "w_of_w" },
  { id: "entry_living_window", name: "The living-room window", x: 1470, y: 1245, facing: -Math.PI / 2, windowId: "w_living_s" },
  { id: "entry_den_window", name: "The television-room window", x: 1930, y: 270, facing: Math.PI / 2, windowId: "w_den_n" },
  { id: "entry_bath_window", name: "The guest-bath window", x: 2270, y: 540, facing: Math.PI, windowId: "w_bath4_e" },
];

export const SURVIVOR_SPAWNS = [
  { x: 1250, y: 1215 },
  { x: 1180, y: 1190 },
  { x: 1330, y: 1190 },
  { x: 1205, y: 1025 },
  { x: 1305, y: 1025 },
];

export const KILLER_WAIT_TEXT = [
  "The house has been waiting for you.",
  "Somewhere inside, someone is deciding where to breathe.",
  "The door is unlocked. It was always unlocked.",
];

export const PALETTES = [
  { name: "Cedar", coat: "#9a6a4c", skin: "#d8a77e", hair: "#2a211b", accent: "#d6b27a" },
  { name: "Sage", coat: "#506b63", skin: "#c9946b", hair: "#241b16", accent: "#c8a56c" },
  { name: "Mulberry", coat: "#7c5b72", skin: "#e0b18a", hair: "#3a241a", accent: "#d0a86a" },
  { name: "Slate", coat: "#6b727e", skin: "#b9825f", hair: "#1b1714", accent: "#b9c3bd" },
  { name: "Wheat", coat: "#a6804f", skin: "#e3b892", hair: "#4a2e1d", accent: "#e1cfae" },
  { name: "Brick", coat: "#8c4f4b", skin: "#c58d68", hair: "#211915", accent: "#d4ad74" },
  { name: "Harbor", coat: "#3f4b5e", skin: "#8f5b3f", hair: "#161210", accent: "#c9b28a" },
  { name: "Oat", coat: "#b0a18b", skin: "#e8c3a0", hair: "#6b4a2f", accent: "#8d6c4a" },
  { name: "Pine", coat: "#4f6f6b", skin: "#b97f58", hair: "#241812", accent: "#d9c39b" },
  { name: "Wine", coat: "#6b3e4a", skin: "#6f4933", hair: "#100e0d", accent: "#c99d6a" },
];

export const KILLER_PALETTE = { coat: "#262b29", skin: "#b9b2a4", hair: "#0d0f0e", accent: "#8a9a8c" };
