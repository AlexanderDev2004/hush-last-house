import type { HideView, Phase, Role } from "./types.ts";

export const PROTOCOL_VERSION = 7;
export const TICK_HZ = 30;
export const SNAPSHOT_HZ = 15;

// Preparation and hunt lengths live on each MapDefinition. Keeping a second
// set of global clocks here made it too easy to change one map and silently
// start another with the wrong timer.
export const RESULTS_SECONDS = 18;
export const MAX_PLAYERS = 6;
export const PRACTICE_PLAYERS = 5;

export const SURVIVOR_SPEED = 158;
export const SURVIVOR_SPRINT = 232;
export const KILLER_SPEED = 170;
export const KILLER_SPRINT = 214;
export const KILLER_LISTEN_MULT = 0.52;
export const STAMINA_DRAIN = 25;
export const STAMINA_REGEN = 14;
export const STAMINA_SPRINT_MIN = 12;

export const BREATH_MAX = 100;
export const BREATH_DRAIN = 27;
export const BREATH_REGEN = 19;
/** Breath refills faster after a completed search, if the survivor releases. */
export const SEARCH_RECOVERY_SECONDS = 3.5;
export const SEARCH_RECOVERY_REGEN = 36;
export const BREATH_HOLD_MIN = 8;
export const COMPOSURE_MAX = 100;
export const COMPOSURE_RECOVER = 5.5;
export const GASP_NOISE = 1;

export const PLAYER_R = 14;

export const SOUND_LABELS: Record<string, string> = {
  footstep_wood: "footsteps on wood",
  footstep_tile: "footsteps on tile",
  footstep_carpet: "muffled footsteps",
  footstep_stone: "footsteps on stone",
  footstep_concrete: "footsteps on concrete",
  door_open: "a door opening",
  door_close: "a door closing",
  door_slam: "a door slamming",
  slider: "glass sliding",
  search: "someone searching",
  search_thorough: "a thorough search",
  check: "a careful check",
  glass: "breaking glass",
  phone: "a telephone ringing",
  chair: "a chair dragging",
  tv: "television static",
  washer: "a washing machine starting",
  faucet: "running water",
  thud: "something falling",
  creak: "a floorboard creaking",
  gasp: "a stifled gasp",
  breath: "shallow breathing",
  recovery: "a chance to breathe",
  thunder: "thunder",
  radio: "radio static",
  pipe: "knocking pipes",
  clock: "a clock chiming",
  music: "a music box",
  curtain: "fabric moving",
  steps_empty: "footsteps in an empty room",
  secret: "stone sliding on stone",
  window_rattle: "a window rattling",
  drawer: "a drawer sliding open",
  electric: "an electrical buzz",
  drip: "water dripping",
  knock: "three knocks",
};

export const ACCESSORIES = [
  "none", "scarf", "hat", "glasses", "beanie", "mask", "headphones", "earrings",
] as const;
export type Accessory = (typeof ACCESSORIES)[number];

export interface PaletteView {
  coat: string;
  skin: string;
  hair: string;
  accent: string;
}

export interface PlayerSummary {
  id: string;
  name: string;
  role: Role;
  ready: boolean;
  isBot: boolean;
  palette: number;
  accessory: Accessory;
  connected: boolean;
}

export interface RoomView {
  code: string;
  hostId: string;
  practice: boolean;
  phase: Phase;
  maxPlayers: number;
  players: PlayerSummary[];
  you: string;
  canStart: boolean;
  mapId: string;
}

export interface SelfView {
  id: string;
  name: string;
  role: Role;
  x: number;
  y: number;
  facing: number;
  roomId: string | null;
  hidden: boolean;
  committed: boolean;
  spotId: string | null;
  alive: boolean;
  ready: boolean;
  stamina: number;
  breath: number;
  composure: number;
  holdingBreath: boolean;
  isBot: boolean;
  palette: number;
  accessory: Accessory;
  listen: boolean;
  foundAt?: number;
}

export interface PlayerView {
  id: string;
  name: string;
  role: Role;
  x: number;
  y: number;
  facing: number;
  moving: boolean;
  sprinting: boolean;
  hidden: boolean;
  alive: boolean;
  isBot: boolean;
  palette: number;
  accessory: Accessory;
}

export interface DoorView {
  id: string;
  open: boolean;
  kind: string;
}

export interface SpotView {
  id: string;
  disturbed: boolean;
  searched: boolean;
  /** The killer has spent this spot's one quick check for the round. */
  checked: boolean;
}

export interface EventView {
  id: string;
  kind: string;
  roomId: string;
  x: number;
  y: number;
  ttl: number;
  intensity: number;
}

export interface PresenceView {
  /** 0..1, rises as the killer gets close. Direction is relative to the view slit. */
  intensity: number;
  bearing: number;
  near: "near" | "close" | "very close";
}

export interface WeatherView {
  /** 0..1 rain bed density; shared by audio and rendering. */
  rain: number;
  /** 0..1 wind bed density; rises with rough weather. */
  wind: number;
}

export interface SearchView {
  spotId: string | null;
  progress: number;
  duration: number;
  /** "check" is non-lethal; "thorough" checks breath at the midpoint. */
  kind: "search" | "thorough" | "check";
  beingSearched?: boolean;
}

export interface HiddenView {
  spotId: string;
  spotName: string;
  spotType: HideView;
  roomId: string;
  facing: number;
  sense: string;
  killer: PresenceView | null;
  beingSearched: boolean;
  /** Seconds left in the faster breath-recovery window, or 0. */
  recoverySeconds: number;
  /** One-use decoy available from this hiding place. */
  action: HiddenActionView | null;
}

export interface HiddenActionView {
  id: string;
  label: string;
  used: boolean;
  /** Breath required to make the decoy. */
  cost: number;
}

export interface Snapshot {
  t: number;
  phase: Phase;
  /** Active location; clients resolve its layout from the shared map registry. */
  mapId: string;
  timeLeft: number;
  self: SelfView;
  players: PlayerView[];
  doors: DoorView[];
  spots: SpotView[];
  events: EventView[];
  weather: WeatherView;
  hiddenView: HiddenView | null;
  search: SearchView | null;
  /** killer only: bearing to a distressed survivor while listening */
  attune: { bearing: number; intensity: number } | null;
  intro: number | null;
  survivorsLeft: number;
  survivorsTotal: number;
}

export interface SoundMessage {
  t: "sound";
  id: number;
  kind: string;
  label: string;
  roomId: string;
  /** World bearing from the listener to the source. Quantised, never a position. */
  bearing: number;
  gain: number;
  pan: number;
  muffle: number;
  at: number;
  source?: "player" | "event" | "world";
}

export interface NoticeMessage {
  t: "notice";
  tone: "info" | "warning" | "danger" | "good";
  text: string;
  at: number;
}

export interface ResultsMessage {
  t: "results";
  winner: "survivors" | "killer";
  reason: string;
  duration: number;
  survivors: {
    id: string;
    name: string;
    alive: boolean;
    survivedSeconds: number;
    spotName: string | null;
    searchesEvaded: number;
    noise: number;
    isBot: boolean;
    palette: number;
  }[];
  killer: {
    id: string;
    name: string;
    isBot: boolean;
    found: number;
    searches: number;
    distractions: number;
  };
  events: number;
}

export interface HiddenInfo {
  spotId: string;
  spotName: string;
  spotType: HideView;
  facing: number;
  sense: string;
  roomId: string;
}

export type ClientMessage =
  | { t: "enter"; name: string; code?: string; practice?: boolean; role?: Role; token?: string; mapId?: string }
  | { t: "leave" }
  | { t: "selectMap"; mapId: string }
  | { t: "lobbyReady"; ready: boolean }
  | { t: "character"; palette: number; accessory: Accessory }
  | { t: "start" }
  | { t: "addBot" }
  | { t: "removeBot" }
  | { t: "input"; seq: number; dx: number; dy: number; sprint: boolean; listen: boolean }
  | { t: "use" }
  | { t: "hide"; spotId?: string }
  | { t: "leaveHide" }
  | { t: "commit" }
  | { t: "searchStart"; spotId: string; thorough?: boolean }
  | { t: "spotCheck"; spotId: string }
  | { t: "searchCancel" }
  | { t: "holdBreath"; value: boolean }
  | { t: "hiddenAction" }
  | { t: "ping"; at: number }
  | { t: "rematch" }
  | { t: "toLobby" };

export type ServerMessage =
  | { t: "welcome"; playerId: string; token: string; name: string; protocol: number }
  | { t: "error"; message: string }
  | { t: "room"; room: RoomView }
  | { t: "snapshot"; snapshot: Snapshot }
  | SoundMessage
  | NoticeMessage
  | ResultsMessage
  | { t: "pong"; at: number }
  | { t: "left" }
  | { t: "match"; role: Role; seed: number; entryName: string; practice: boolean };

export interface Client {
  id: string;
  token: string;
  name: string;
  connected: boolean;
  socket: unknown;
}

export function isClientMessage(value: unknown): value is ClientMessage {
  return typeof value === "object" && value !== null && typeof (value as { t?: unknown }).t === "string";
}
