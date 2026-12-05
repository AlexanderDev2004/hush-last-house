import { KILLER_PALETTE, PALETTES } from "../shared/map.ts";
import {
  ACCESSORIES, BREATH_DRAIN, BREATH_HOLD_MIN, BREATH_MAX, BREATH_REGEN, COMPOSURE_MAX,
  COMPOSURE_RECOVER, KILLER_LISTEN_MULT, KILLER_SPEED, KILLER_SPRINT, MAX_PLAYERS,
  PRACTICE_PLAYERS, RESULTS_SECONDS, SEARCH_RECOVERY_REGEN, SEARCH_RECOVERY_SECONDS,
  SNAPSHOT_HZ, STAMINA_DRAIN, STAMINA_REGEN, STAMINA_SPRINT_MIN, SURVIVOR_SPEED,
  SURVIVOR_SPRINT, TICK_HZ,
} from "../shared/protocol.ts";
import type {
  Accessory, ClientMessage, HiddenView, NoticeMessage, PlayerView, RoomView, SearchView,
  ServerMessage, Snapshot, SoundMessage,
} from "../shared/protocol.ts";
import { dist2, getMapGeometry, type MapGeometry } from "../shared/geometry.ts";
import { PLAYER_R } from "../shared/protocol.ts";
import { getMap, isMapId } from "../shared/maps.ts";
import { HIDDEN_ACTION_BREATH_COST, hideActionForType } from "../shared/hideActions.ts";
import type { Door, HideSpot, MapDefinition, Phase, Role, Surface } from "../shared/types.ts";
import { computeAudibility, jitterPoint, labelFor } from "./sound.ts";
import {
  DISTRACTION_BY_ID, pickChainRoom, pickDistraction,
} from "./events.ts";
import type { ActiveEventRuntime } from "./events_runtime.ts";
import { getNav, type NavGrid } from "./nav.ts";
import { thunderInterval } from "./weather.ts";

export type SendFn = (playerId: string, msg: ServerMessage) => void;

export interface SearchState {
  spotId: string;
  elapsed: number;
  duration: number;
  kind: "search" | "thorough" | "check";
  /** A thorough search has already tested the occupant at its midpoint. */
  midpointChecked: boolean;
}

export interface BotBrain {
  mode: "idle" | "travel" | "hide" | "patrol" | "search" | "listen";
  target: { x: number; y: number } | null;
  path: { x: number; y: number }[];
  pathIndex: number;
  repathAt: number;
  thinkAt: number;
  chosenSpotId: string | null;
  chosenDecoy: boolean;
  roomQueue: string[];
  stuckTime: number;
  lastPos: { x: number; y: number };
  lastCueAt: number;
  holdDecision: boolean;
  nerve: number;
}

export interface PlayerState {
  id: string;
  token: string;
  name: string;
  send: SendFn;
  connected: boolean;
  disconnectedAt: number | null;
  isBot: boolean;
  role: Role;
  ready: boolean;
  palette: number;
  accessory: Accessory;
  x: number;
  y: number;
  facing: number;
  moving: boolean;
  sprinting: boolean;
  listen: boolean;
  input: { dx: number; dy: number; sprint: boolean; listen: boolean; seq: number; at: number };
  stamina: number;
  breath: number;
  composure: number;
  holdingBreath: boolean;
  /** End time of the fast breath-recovery window after a completed search. */
  recoverUntil: number;
  hidden: boolean;
  committed: boolean;
  spotId: string | null;
  alive: boolean;
  search: SearchState | null;
  searchingSpotId: string | null;
  searchesEvaded: number;
  noise: number;
  foundAt: number | null;
  survived: number;
  footstepAt: number;
  breathSoundAt: number;
  bot: BotBrain | null;
  joinedAt: number;
}

interface SpotState {
  disturbed: boolean;
  searched: boolean;
  searchedCount: number;
  /** The one-shot killer check in this spot has been spent this round. */
  checked: boolean;
  /** The one-shot decoy in this spot has been spent this round. */
  actionUsed: boolean;
}

interface PendingChain {
  at: number;
  eventId: string;
  roomId: string;
}

const BOT_NAMES = ["Mara", "Iris", "Jonah", "Vale", "Rook", "Elsie", "Noor", "Silas", "Wren", "Amos"];
const BOT_ACCESSORIES: Accessory[] = [...ACCESSORIES];

let playerSeq = 0;
let eventSeq = 0;

export interface RoomOptions {
  practice?: boolean;
  practiceRole?: Role;
  mapId?: string;
}

export class GameRoom {
  code: string;
  hostId: string;
  practice: boolean;
  practiceRole: Role | null = null;
  phase: Phase = "lobby";
  map: MapDefinition;
  geometry: MapGeometry;
  nav: NavGrid;
  players = new Map<string, PlayerState>();
  doorsOpen = new Map<string, boolean>();
  spots = new Map<string, SpotState>();
  activeEvents: ActiveEventRuntime[] = [];
  nextDistractionAt = 0;
  lastDistractionId = "";
  cooldowns: Record<string, number> = {};
  pendingChains: PendingChain[] = [];
  now = 0;
  prepLeft = 0;
  huntLeft = 0;
  huntElapsed = 0;
  introLeft = 0;
  resultsLeft = 0;
  hurryAt: number | null = null;
  seed = 1;
  entryName = "";
  entryId = "";
  thunderUntil = 0;
  nextThunderAt = 0;
  rainIntensity = 0.6;
  windIntensity = 0.5;
  rainTarget = 0.6;
  windTarget = 0.5;
  nextWeatherAt = 0;
  lastSnapshotAt = 0;
  tickCount = 0;
  roundNumber = 0;
  results: import("../shared/protocol.ts").ResultsMessage | null = null;
  distractionsTriggered = 0;
  private send: SendFn;
  private onDirty: () => void;
  private destroyed = false;
  private lastSurfaceSound = new Map<string, Surface>();
  private killerLastCue: { x: number; y: number; at: number; kind: string; roomId: string } | null = null;

  constructor(code: string, hostId: string, send: SendFn, onDirty: () => void, opts: RoomOptions = {}) {
    this.code = code;
    this.hostId = hostId;
    this.send = send;
    this.onDirty = onDirty;
    this.practice = Boolean(opts.practice);
    this.practiceRole = opts.practiceRole ?? null;
    this.map = getMap(opts.mapId);
    this.geometry = getMapGeometry(this.map);
    this.nav = getNav(this.map);
    this.seed = Math.floor(Math.random() * 1e9);
    this.resetDoors();
    this.resetSpots();
  }

  /** Hosts may change the location before the first round, never during one. */
  selectMap(mapId: string): boolean {
    if (this.phase !== "lobby" || !isMapId(mapId) || this.map.id === mapId) {
      return this.map.id === mapId;
    }
    this.map = getMap(mapId);
    this.geometry = getMapGeometry(this.map);
    this.nav = getNav(this.map);
    this.doorsOpen.clear();
    this.spots.clear();
    this.resetDoors();
    this.resetSpots();
    for (const p of this.players.values()) {
      const spawn = this.map.survivorSpawns[0];
      p.x = spawn.x;
      p.y = spawn.y;
      p.facing = -Math.PI / 2;
      p.spotId = null;
      p.hidden = false;
      p.committed = false;
      p.search = null;
      p.searchingSpotId = null;
      if (p.isBot && p.bot) this.initBot(p, p.role);
    }
    this.broadcastRoom();
    return true;
  }

  private resetDoors() {
    this.doorsOpen.clear();
    for (const d of this.map.doors) this.doorsOpen.set(d.id, d.open);
  }

  private resetSpots() {
    this.spots.clear();
    for (const s of this.map.hideSpots) {
      this.spots.set(s.id, {
        disturbed: false,
        searched: false,
        searchedCount: 0,
        checked: false,
        actionUsed: false,
      });
    }
  }

  get humanCount(): number {
    return [...this.players.values()].filter((p) => !p.isBot).length;
  }

  get connectedHumans(): number {
    return [...this.players.values()].filter((p) => !p.isBot && p.connected).length;
  }

  get isFull(): boolean {
    return this.players.size >= MAX_PLAYERS;
  }

  get aliveSurvivors(): PlayerState[] {
    return [...this.players.values()].filter((p) => p.role === "survivor" && p.alive);
  }

  get killer(): PlayerState | undefined {
    return [...this.players.values()].find((p) => p.role === "killer");
  }

  addPlayer(opts: {
    id?: string; token: string; name: string; isBot?: boolean; send?: SendFn; palette?: number;
  }): PlayerState {
    const id = opts.id ?? `p_${++playerSeq}_${Math.random().toString(36).slice(2, 6)}`;
    const clean = (opts.name || "Guest").trim().slice(0, 20) || "Guest";
    let palette = opts.palette ?? Math.floor(Math.random() * PALETTES.length);
    if (opts.isBot) palette = Math.floor(Math.random() * PALETTES.length);
    const p: PlayerState = {
      id,
      token: opts.token,
      name: clean,
      send: opts.send ?? (() => {}),
      connected: true,
      disconnectedAt: null,
      isBot: Boolean(opts.isBot),
      role: "survivor",
      ready: false,
      palette,
      accessory: opts.isBot ? BOT_ACCESSORIES[Math.floor(Math.random() * BOT_ACCESSORIES.length)] : "none",
      x: this.map.survivorSpawns[0].x,
      y: this.map.survivorSpawns[0].y,
      facing: -Math.PI / 2,
      moving: false,
      sprinting: false,
      listen: false,
      input: { dx: 0, dy: 0, sprint: false, listen: false, seq: 0, at: 0 },
      stamina: 100,
      breath: BREATH_MAX,
      composure: COMPOSURE_MAX,
      holdingBreath: false,
      recoverUntil: 0,
      hidden: false,
      committed: false,
      spotId: null,
      alive: true,
      search: null,
      searchingSpotId: null,
      searchesEvaded: 0,
      noise: 0,
      foundAt: null,
      survived: 0,
      footstepAt: 0,
      breathSoundAt: 0,
      bot: opts.isBot
        ? {
            mode: "idle", target: null, path: [], pathIndex: 0, repathAt: 0, thinkAt: 0,
            chosenSpotId: null, chosenDecoy: false, roomQueue: [], stuckTime: 0,
            lastPos: { x: 0, y: 0 }, lastCueAt: -99, holdDecision: false,
            nerve: 0.55 + Math.random() * 0.4,
          }
        : null,
      joinedAt: this.now,
    };
    this.players.set(id, p);
    if (!this.hostId && !p.isBot) this.hostId = id;
    this.onDirty();
    return p;
  }

  addBot(): PlayerState | null {
    if (this.isFull) return null;
    const used = new Set([...this.players.values()].map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `Guest ${this.players.size}`;
    const bot = this.addPlayer({ token: `bot_${Math.random().toString(36).slice(2)}`, name, isBot: true });
    this.onDirty();
    return bot;
  }

  removePlayer(id: string, permanent = false): void {
    const p = this.players.get(id);
    if (!p) return;
    if (p.isBot || permanent) {
      this.players.delete(id);
    } else {
      // Keep the body through every phase so a reload or transient network
      // failure can restore the same seat. Lobby ghosts expire in
      // tickDisconnected after the reconnect grace.
      p.connected = false;
      p.disconnectedAt = this.now;
      p.input.dx = 0;
      p.input.dy = 0;
    }
    if (this.hostId === id) {
      const next = [...this.players.values()].find((x) => !x.isBot && x.connected);
      this.hostId = next?.id ?? "";
    }
    if (this.phase === "prep" && p.role === "survivor") {
      // If the killer never enters because everyone left, end gracefully.
      if (this.aliveSurvivors.length === 0 && this.humanCount === 0) this.destroyed = true;
    }
    this.onDirty();
    this.broadcastRoom();
  }

  reattach(playerId: string, send: SendFn, name?: string): PlayerState | null {
    const p = this.players.get(playerId);
    if (!p) return null;
    p.send = send;
    p.connected = true;
    p.disconnectedAt = null;
    if (name) p.name = name.slice(0, 20);
    if (!this.hostId) this.hostId = p.id;
    this.onDirty();
    return p;
  }

  autoStartPractice(role: Role): void {
    if (!this.practice || this.phase !== "lobby") return;
    this.practiceRole = role;
    for (let i = this.players.size; i < PRACTICE_PLAYERS; i++) this.addBot();
    this.startMatch(true);
  }

  startMatch(force = false): { ok: boolean; error?: string } {
    if (this.phase !== "lobby" && this.phase !== "results" && !force) {
      return { ok: false, error: "A match is already running." };
    }
    if (this.phase === "lobby" || this.phase === "results") {
      // A held reconnect seat must not become a silent player in the match.
      for (const p of [...this.players.values()]) {
        if (!p.isBot && !p.connected) this.players.delete(p.id);
      }
      if (this.hostId && !this.players.has(this.hostId)) {
        this.hostId = [...this.players.values()].find((p) => !p.isBot && p.connected)?.id ?? "";
      }
    }
    if (this.players.size < 2) return { ok: false, error: "At least two players are needed." };
    if (!force && this.connectedHumans < 1) return { ok: false, error: "No connected host." };
    this.roundNumber++;
    this.resetDoors();
    this.resetSpots();
    this.reseedDoors();
    this.activeEvents = [];
    this.pendingChains = [];
    this.cooldowns = {};
    this.results = null;
    this.hurryAt = null;
    this.introLeft = 0;
    this.huntElapsed = 0;
    this.thunderUntil = 0;
    this.rainIntensity = 0.48 + Math.random() * 0.24;
    this.windIntensity = 0.32 + Math.random() * 0.28;
    this.rainTarget = this.rainIntensity;
    this.windTarget = this.windIntensity;
    this.nextWeatherAt = this.now + 7 + Math.random() * 8;
    this.nextThunderAt = 0;
    this.killerLastCue = null;
    this.distractionsTriggered = 0;
    this.lastSnapshotAt = this.now;
    this.phase = "prep";
    const timings = this.map.timings;
    this.prepLeft = this.practice ? timings.practicePrepSeconds : timings.prepSeconds;
    this.huntLeft = this.practice ? timings.practiceHuntSeconds : timings.huntSeconds;
    this.entryId = "";
    this.entryName = "";

    this.assignRoles();

    const survivors = [...this.players.values()].filter((p) => p.role === "survivor");
    survivors.forEach((p, i) => {
      const spawn = this.map.survivorSpawns[i % this.map.survivorSpawns.length];
      p.x = spawn.x + (Math.random() - 0.5) * 18;
      p.y = spawn.y + (Math.random() - 0.5) * 14;
      p.facing = -Math.PI / 2;
      p.alive = true;
      p.hidden = false;
      p.committed = false;
      p.spotId = null;
      p.ready = false;
      p.breath = BREATH_MAX;
      p.composure = COMPOSURE_MAX;
      p.holdingBreath = false;
      p.recoverUntil = 0;
      p.stamina = 100;
      p.search = null;
      p.searchingSpotId = null;
      p.foundAt = null;
      p.survived = 0;
      p.searchesEvaded = 0;
      p.noise = 0;
      p.footstepAt = 0;
      p.breathSoundAt = 0;
      p.moving = false;
      p.sprinting = false;
      p.listen = false;
      p.input.dx = 0;
      p.input.dy = 0;
      if (p.bot) this.initBot(p, "survivor");
    });
    const killer = this.killer;
    if (killer) {
      killer.x = this.map.survivorSpawns[0].x;
      killer.y = this.map.survivorSpawns[0].y;
      killer.facing = -Math.PI / 2;
      killer.alive = true;
      killer.hidden = false;
      killer.spotId = null;
      killer.search = null;
      killer.searchingSpotId = null;
      killer.stamina = 100;
      killer.breath = BREATH_MAX;
      killer.composure = COMPOSURE_MAX;
      killer.recoverUntil = 0;
      killer.ready = false;
      if (killer.bot) this.initBot(killer, "killer");
    }

    for (const p of this.players.values()) {
      p.ready = false;
      p.send(p.id, {
        t: "match",
        role: p.role,
        seed: this.seed,
        entryName: p.role === "killer" ? "The house is waiting." : "",
        practice: this.practice,
      });
    }
    this.onDirty();
    this.broadcastRoom();
    return { ok: true };
  }

  private assignRoles() {
    const all = [...this.players.values()];
    for (const p of all) p.role = "survivor";
    if (this.practice) {
      const humans = all.filter((p) => !p.isBot);
      const human = humans[0];
      if (this.practiceRole === "killer" && human) {
        human.role = "killer";
        return;
      }
      const botKiller = all.find((p) => p.isBot);
      if (botKiller) botKiller.role = "killer";
      else if (human) human.role = "killer";
      return;
    }
    const humans = all.filter((p) => !p.isBot && p.connected);
    const pool = humans.length ? humans : all;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) chosen.role = "killer";
  }

  private reseedDoors() {
    // Not every interior door starts the same way twice. Exterior doors stay
    // closed so the map's perimeter is never accidentally opened.
    for (const d of this.map.doors) {
      if (d.kind === "opening") continue;
      if (d.roomA === "outside" || d.roomB === "outside") continue;
      if (Math.random() < 0.16) this.doorsOpen.set(d.id, !d.open);
    }
  }

  private initBot(p: PlayerState, role: Role) {
    if (!p.bot) return;
    p.bot.mode = "idle";
    p.bot.target = null;
    p.bot.path = [];
    p.bot.pathIndex = 0;
    p.bot.thinkAt = this.now + (role === "killer" ? 1.5 : 5 + Math.random() * 4);
    p.bot.chosenSpotId = null;
    p.bot.chosenDecoy = false;
    p.bot.roomQueue = [];
    p.bot.stuckTime = 0;
    p.bot.lastPos = { x: p.x, y: p.y };
    p.bot.lastCueAt = -99;
    p.bot.holdDecision = false;
  }

  private occupiedSpotIds(exclude?: PlayerState): Set<string> {
    const set = new Set<string>();
    for (const p of this.players.values()) {
      if (p.role === "survivor" && p.alive && p.spotId && p !== exclude) set.add(p.spotId);
    }
    return set;
  }

  private spotOccupant(spotId: string): PlayerState | undefined {
    return [...this.players.values()].find(
      (p) => p.role === "survivor" && p.alive && p.hidden && p.spotId === spotId,
    );
  }

  // ---------------------------------------------------------------- networking

  broadcastRoom() {
    if (this.phase !== "lobby") return;
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      p.send(p.id, { t: "room", room: this.roomViewFor(p) });
    }
  }

  roomViewFor(p: PlayerState): RoomView {
    return {
      code: this.code,
      hostId: this.hostId,
      practice: this.practice,
      phase: this.phase,
      maxPlayers: MAX_PLAYERS,
      you: p.id,
      canStart: p.id === this.hostId && this.players.size >= 2,
      mapId: this.map.id,
      players: [...this.players.values()].map((q) => ({
        id: q.id,
        name: q.name,
        role: q.role,
        ready: q.ready,
        isBot: q.isBot,
        palette: q.palette,
        accessory: q.accessory,
        connected: q.connected,
      })),
    };
  }

  handleMessage(playerId: string, msg: ClientMessage) {
    const p = this.players.get(playerId);
    if (!p) return;
    switch (msg.t) {
      case "selectMap":
        if (p.id !== this.hostId || this.phase !== "lobby") return;
        if (!this.selectMap(String(msg.mapId))) {
          this.notice(p, "warning", "That location is not available.");
        }
        return;
      case "lobbyReady":
        if (this.phase !== "lobby") return;
        p.ready = Boolean(msg.ready);
        this.broadcastRoom();
        return;
      case "character":
        if (this.phase !== "lobby" && this.phase !== "results") return;
        p.palette = Math.max(0, Math.min(PALETTES.length - 1, Number(msg.palette) || 0));
        p.accessory = ACCESSORIES.includes(msg.accessory) ? msg.accessory : "none";
        this.broadcastRoom();
        return;
      case "start":
        if (p.id !== this.hostId) return;
        if (this.phase !== "lobby") return;
        {
          const res = this.startMatch();
          if (!res.ok) this.notice(p, "warning", res.error ?? "Cannot start.");
        }
        return;
      case "addBot":
        if (p.id !== this.hostId || this.phase !== "lobby") return;
        this.addBot();
        this.broadcastRoom();
        return;
      case "removeBot": {
        if (p.id !== this.hostId || this.phase !== "lobby") return;
        const bot = [...this.players.values()].reverse().find((q) => q.isBot);
        if (bot) this.players.delete(bot.id);
        this.onDirty();
        this.broadcastRoom();
        return;
      }
      case "input":
        p.input = {
          dx: Math.max(-1, Math.min(1, Number(msg.dx) || 0)),
          dy: Math.max(-1, Math.min(1, Number(msg.dy) || 0)),
          sprint: Boolean(msg.sprint),
          listen: Boolean(msg.listen),
          seq: Number(msg.seq) || 0,
          at: this.now,
        };
        return;
      case "use":
        this.tryUseDoor(p);
        return;
      case "hide":
        this.tryHide(p, msg.spotId);
        return;
      case "leaveHide":
        this.tryLeaveHide(p);
        return;
      case "commit":
        this.tryCommit(p);
        return;
      case "searchStart":
        this.tryStartSearch(p, msg.spotId, Boolean(msg.thorough));
        return;
      case "spotCheck":
        this.tryStartCheck(p, msg.spotId);
        return;
      case "searchCancel":
        if (p.role === "killer" && p.search) {
          p.search = null;
          p.searchingSpotId = null;
        }
        return;
      case "holdBreath":
        if (p.role !== "survivor" || !p.hidden || p.foundAt !== null) return;
        if (msg.value) {
          if (p.breath > BREATH_HOLD_MIN) p.holdingBreath = true;
        } else {
          p.holdingBreath = false;
        }
        return;
      case "hiddenAction":
        this.tryHiddenAction(p);
        return;
      case "ping":
        p.send(p.id, { t: "pong", at: Number(msg.at) || 0 });
        return;
      case "rematch":
        if (p.id !== this.hostId) return;
        if (this.phase !== "results") return;
        this.startMatch(true);
        return;
      case "toLobby":
        if (p.id !== this.hostId) return;
        if (this.phase !== "results") return;
        this.phase = "lobby";
        this.results = null;
        for (const q of this.players.values()) {
          q.role = "survivor";
          q.ready = false;
          q.alive = true;
          q.hidden = false;
          q.committed = false;
          q.spotId = null;
          q.foundAt = null;
          q.search = null;
          q.recoverUntil = 0;
        }
        this.resetDoors();
        this.resetSpots();
        this.broadcastRoom();
        return;
      default:
        return;
    }
  }

  private notice(p: PlayerState, tone: NoticeMessage["tone"], text: string) {
    p.send(p.id, { t: "notice", tone, text, at: this.now });
  }

  // ---------------------------------------------------------------- interaction

  private tryUseDoor(p: PlayerState) {
    if (p.search) return;
    const allowed =
      (p.role === "survivor" && this.phase === "prep" && !p.hidden) ||
      (p.role === "killer" && this.phase === "hunt" && this.introLeft <= 0);
    if (!allowed) return;
    const door = this.geometry.nearestDoor(p.x, p.y, 96);
    if (!door) {
      this.notice(p, "info", "Nothing within reach.");
      return;
    }
    if (door.roomB === "outside") {
      this.notice(p, "info", "The house is sealed. That door will not move for you.");
      return;
    }
    const open = this.doorsOpen.get(door.id) ?? false;
    this.doorsOpen.set(door.id, !open);
    const kind = door.kind === "slider" ? "slider" : door.kind === "secret" ? "secret" : !open ? "door_open" : "door_close";
    this.emitSound(kind, door.x, door.y, {
      source: "world",
      gain: door.kind === "secret" ? 0.8 : 0.65,
      jitter: 12,
      roomId: door.roomA,
      excludeId: p.id,
    });
    if (door.kind === "secret") {
      this.notice(p, "info", open ? "The shelf slides back into place." : "The shelf swings inward. A cold passage.");
    }
  }

  private tryHide(p: PlayerState, spotId?: string) {
    if (p.role !== "survivor" || this.phase !== "prep" || p.hidden || p.committed) return;
    let spot: HideSpot | undefined;
    if (spotId) spot = this.map.hideSpots.find((s) => s.id === spotId);
    if (!spot) {
      let best = 92 * 92;
      for (const s of this.map.hideSpots) {
        const d = dist2(p.x, p.y, s.ax, s.ay);
        if (d < best) { best = d; spot = s; }
      }
    }
    if (!spot) {
      this.notice(p, "info", "There is nowhere to hide here.");
      return;
    }
    if (dist2(p.x, p.y, spot.ax, spot.ay) > 100 * 100) {
      this.notice(p, "warning", "Too far from that hiding place.");
      return;
    }
    if (this.occupiedSpotIds(p).has(spot.id)) {
      this.notice(p, "warning", "Someone is already in there.");
      return;
    }
    p.hidden = true;
    p.spotId = spot.id;
    p.x = spot.x;
    p.y = spot.y;
    p.facing = spot.facing;
    p.moving = false;
    p.sprinting = false;
    p.input.dx = 0;
    p.input.dy = 0;
    p.holdingBreath = false;
    const st = this.spots.get(spot.id);
    if (st) st.disturbed = true;
    this.emitSound("creak", spot.ax, spot.ay, {
      source: "player", gain: 0.42, jitter: 24, roomId: spot.roomId, excludeId: p.id,
    });
    this.notice(p, "info", `You slip into ${spot.name.toLowerCase()}. Press R when you are ready to stay.`);
  }

  private tryLeaveHide(p: PlayerState) {
    if (p.role !== "survivor" || this.phase !== "prep" || !p.hidden || p.committed) return;
    const spot = this.map.hideSpots.find((s) => s.id === p.spotId);
    if (!spot) return;
    p.hidden = false;
    p.spotId = null;
    p.x = spot.ax;
    p.y = spot.ay;
    p.facing = spot.facing;
    p.holdingBreath = false;
    this.emitSound("creak", spot.ax, spot.ay, {
      source: "player", gain: 0.35, jitter: 24, roomId: spot.roomId, excludeId: p.id,
    });
  }

  private tryCommit(p: PlayerState) {
    if (p.role !== "survivor" || this.phase !== "prep" || !p.hidden || p.committed) return;
    p.committed = true;
    p.ready = true;
    p.holdingBreath = false;
    this.notice(p, "info", "Locked in. Now be still. Breathe only when you must.");
    const survivors = [...this.players.values()].filter((q) => q.role === "survivor" && q.alive);
    const humanWaiting = survivors.some((q) => q.alive && !q.isBot && !q.committed);
    if (!humanWaiting && survivors.every((q) => q.committed)) {
      this.hurryAt = this.now + 1.6;
    }
  }

  /**
   * A hidden survivor spends one breath-costed action to create a decoy in a
   * different room. The source is selected server-side and jittered; the sound
   * never carries the survivor's exact hiding position.
   */
  private tryHiddenAction(p: PlayerState) {
    if (p.role !== "survivor" || !p.hidden || p.foundAt !== null) return;
    if (this.phase !== "hunt") return;
    const spot = this.map.hideSpots.find((s) => s.id === p.spotId);
    if (!spot) return;
    if (this.killer?.search?.spotId === spot.id) {
      this.notice(p, "warning", "Not while he is tearing the hiding place apart.");
      return;
    }
    const st = this.spots.get(spot.id);
    if (!st || st.actionUsed) {
      this.notice(p, "info", "That hiding place has already given all the sound it can.");
      return;
    }
    if (p.breath < HIDDEN_ACTION_BREATH_COST) {
      this.notice(p, "warning", "You do not have enough breath for that.");
      return;
    }
    const target = this.pickHiddenActionRoom(spot);
    if (!target) {
      this.notice(p, "info", "There is nowhere for the sound to go.");
      return;
    }
    const action = hideActionForType(spot.type);
    st.actionUsed = true;
    p.breath = Math.max(0, p.breath - HIDDEN_ACTION_BREATH_COST);
    p.noise += 1;
    const x = target.x + target.w / 2;
    const y = target.y + target.h / 2;
    this.emitSound(action.sound, x, y, {
      source: "world",
      gain: 0.92,
      jitter: 60,
      roomId: target.id,
      forceAll: true,
    });
    this.notice(p, "info", `${action.label}. The answer comes from another room.`);
  }

  private pickHiddenActionRoom(spot: HideSpot) {
    const killer = this.killer;
    const killerRoom = killer ? this.geometry.roomAt(killer.x, killer.y)?.id ?? null : null;
    const occupiedRooms = new Set(
      [...this.players.values()]
        .filter((p) => p.role === "survivor" && p.alive && p.hidden && p.spotId !== spot.id)
        .map((p) => this.map.hideSpots.find((s) => s.id === p.spotId)?.roomId ?? "")
        .filter(Boolean),
    );
    const neighbours = new Set<string>();
    for (const d of this.map.doors) {
      if (d.roomA === spot.roomId && d.roomB !== "outside") neighbours.add(d.roomB);
      if (d.roomB === spot.roomId && d.roomA !== "outside") neighbours.add(d.roomA);
    }
    const candidates = this.map.rooms.filter(
      (r) => r.id !== spot.roomId && r.id !== killerRoom && !occupiedRooms.has(r.id),
    );
    if (!candidates.length) return null;

    const weighted = candidates.map((room) => {
      const cx = room.x + room.w / 2;
      const cy = room.y + room.h / 2;
      const dSpot = Math.hypot(cx - spot.x, cy - spot.y);
      const dKiller = killer ? Math.hypot(cx - killer.x, cy - killer.y) : 9999;
      let weight = 1;
      if (neighbours.has(room.id)) weight *= 2.1;
      if (dSpot > 150 && dSpot < 900) weight *= 1.3;
      if (dKiller < 180) weight *= 0.05;
      else if (dKiller < 300) weight *= 0.4;
      else if (dKiller <= 900) weight *= 1.45;
      else if (dKiller > 1500) weight *= 0.45;
      if (room.tags.includes("hall")) weight *= 0.8;
      return { room, weight };
    });
    const total = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * total;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll <= 0) return item.room;
    }
    return weighted[weighted.length - 1].room;
  }

  private tryStartSearch(p: PlayerState, spotId: string, thorough = false) {
    if (p.role !== "killer" || this.phase !== "hunt" || this.introLeft > 0) return;
    if (p.search) return;
    const spot = this.map.hideSpots.find((s) => s.id === spotId);
    if (!spot) return;
    if (dist2(p.x, p.y, spot.ax, spot.ay) > 105 * 105) {
      this.notice(p, "warning", "Get closer to search there.");
      return;
    }
    p.search = {
      spotId,
      elapsed: 0,
      duration: thorough ? 2.1 + spot.quality * 0.4 : 1.35 + spot.quality * 0.28,
      kind: thorough ? "thorough" : "search",
      midpointChecked: false,
    };
    p.searchingSpotId = spotId;
    p.moving = false;
    p.input.dx = 0;
    p.input.dy = 0;
    this.emitSound(thorough ? "search_thorough" : "search", spot.ax, spot.ay, {
      source: "player", gain: thorough ? 0.82 : 0.7, jitter: thorough ? 18 : 14, roomId: spot.roomId, excludeId: p.id,
    });
    const st = this.spots.get(spotId);
    if (st) st.searchedCount++;
  }

  /**
   * A quick, non-lethal probe of a hiding place. It is spent on the attempt:
   * a survivor who holds their breath can give the killer nothing, while an
   * unheld breath is exposed but still requires a full search to resolve.
   */
  private tryStartCheck(p: PlayerState, spotId: string) {
    if (p.role !== "killer" || this.phase !== "hunt" || this.introLeft > 0) return;
    if (p.search) return;
    const spot = this.map.hideSpots.find((s) => s.id === spotId);
    if (!spot) return;
    if (dist2(p.x, p.y, spot.ax, spot.ay) > 105 * 105) {
      this.notice(p, "warning", "Get closer to check there.");
      return;
    }
    const st = this.spots.get(spotId);
    if (!st || st.checked) {
      this.notice(p, "info", "You have already checked that hiding place.");
      return;
    }
    p.search = {
      spotId,
      elapsed: 0,
      duration: 0.72 + spot.quality * 0.06,
      kind: "check",
      midpointChecked: false,
    };
    p.searchingSpotId = spotId;
    p.moving = false;
    p.input.dx = 0;
    p.input.dy = 0;
    st.checked = true;
    this.emitSound("check", spot.ax, spot.ay, {
      source: "player", gain: 0.46, jitter: 10, roomId: spot.roomId, excludeId: p.id,
    });
  }

  // ---------------------------------------------------------------- sound

  emitSound(
    kind: string,
    x: number,
    y: number,
    opts: {
      gain?: number;
      jitter?: number;
      source?: SoundMessage["source"];
      roomId?: string;
      excludeId?: string;
      /** Deliver a private cue to one listener, never the whole room. */
      onlyId?: string;
      forceAll?: boolean;
    } = {},
  ) {
    const srcRoom = opts.roomId ?? this.geometry.roomAt(x, y)?.id ?? null;
    const jitter = jitterPoint(x, y, opts.jitter ?? 30);
    const room = srcRoom ?? "outside";
    const label = labelFor(kind);
    let baseGain = opts.gain ?? 0.7;
    if (this.now < this.thunderUntil && (kind.startsWith("footstep") || kind === "gasp" || kind === "breath")) {
      baseGain *= 0.38;
    }
    for (const listener of this.players.values()) {
      if (opts.onlyId && listener.id !== opts.onlyId) continue;
      if (listener.isBot) {
        if (listener.role === "killer") {
          const aud = computeAudibility(
            { x: jitter.x, y: jitter.y, roomId: room },
            { x: listener.x, y: listener.y, facing: listener.facing, roomId: this.geometry.roomAt(listener.x, listener.y)?.id ?? null },
            this.doorsOpen,
            baseGain,
            this.map,
          );
          if (aud.gain > 0.12 || opts.forceAll) {
            this.killerLastCue = { x: jitter.x, y: jitter.y, at: this.now, kind, roomId: room };
            if (listener.bot) listener.bot.lastCueAt = this.now;
          } else if (listener.bot) {
            // still remember faint cues when listening
          }
        }
        continue;
      }
      if (listener.id === opts.excludeId) continue;
      if (!listener.connected) continue;
      if (this.phase === "prep" && listener.role === "killer") continue;
      if (listener.role === "survivor" && listener.foundAt !== null) continue;
      if (listener.role === "survivor" && listener.hidden) {
        const spot = this.map.hideSpots.find((s) => s.id === listener.spotId);
        if (!spot) continue;
      }
      const facing = listener.hidden
        ? this.map.hideSpots.find((s) => s.id === listener.spotId)?.facing ?? listener.facing
        : listener.facing;
      const roomId = this.geometry.roomAt(listener.x, listener.y)?.id ?? null;
      const aud = computeAudibility(
        { x: jitter.x, y: jitter.y, roomId: room },
        { x: listener.x, y: listener.y, facing, roomId },
        this.doorsOpen,
        baseGain,
        this.map,
      );
      if (aud.gain < 0.025 && !opts.forceAll) continue;
      // Some world cues are deliberately pushed to every listener (thunder,
      // entry breaks, hidden decoys). Preserve their direction, but give the
      // client a faint floor so the cue cannot disappear into the mixer.
      const audibleGain = opts.forceAll ? Math.max(aud.gain, 0.08) : aud.gain;
      // Directions are quantised to 16 sectors. The client gets no source
      // coordinates, so even a tampered client cannot recover a body precisely.
      const rawBearing = Math.atan2(jitter.y - listener.y, jitter.x - listener.x);
      const bearing = Math.round(rawBearing / (Math.PI / 8)) * (Math.PI / 8);
      const msg: SoundMessage = {
        t: "sound",
        id: eventSeq++,
        kind,
        label,
        roomId: room,
        bearing,
        gain: audibleGain,
        pan: aud.pan,
        muffle: aud.muffle,
        at: Date.now(),
        source: opts.source,
      };
      listener.send(listener.id, msg);
    }
  }

  private emitFootstep(p: PlayerState, surface: Surface, sprinting: boolean) {
    const kind = `footstep_${surface}`;
    this.emitSound(kind, p.x, p.y, {
      gain: sprinting ? 1.0 : 0.62,
      jitter: 20,
      source: "player",
      roomId: this.geometry.roomAt(p.x, p.y)?.id,
      excludeId: p.id,
    });
    p.footstepAt = this.now;
  }

  // ---------------------------------------------------------------- match flow

  private beginHunt() {
    if (this.phase !== "prep") return;
    const survivors = [...this.players.values()].filter((p) => p.role === "survivor");
    for (const p of survivors) {
      if (!p.hidden) this.autoHide(p);
      p.committed = true;
      p.ready = true;
      p.holdingBreath = false;
      p.breath = BREATH_MAX;
      p.composure = COMPOSURE_MAX;
      p.moving = false;
      p.sprinting = false;
      p.input.dx = 0;
      p.input.dy = 0;
    }
    const entry = this.chooseEntry();
    const killer = this.killer;
    if (killer) {
      killer.x = entry.x;
      killer.y = entry.y;
      killer.facing = entry.facing;
      killer.hidden = false;
      killer.committed = false;
      killer.alive = true;
      this.entryName = entry.name;
      this.entryId = entry.id;
      const doorId = entry.doorId;
      if (doorId) {
        const door = this.map.doors.find((d) => d.id === doorId);
        if (door) {
          this.doorsOpen.set(doorId, true);
          this.emitSound(door.kind === "slider" ? "slider" : "door_open", door.x, door.y, {
            source: "world", gain: 0.9, jitter: 8, roomId: door.roomA, excludeId: killer.id, forceAll: true,
          });
        }
      }
      const window = entry.windowId ? this.map.windows.find((w) => w.id === entry.windowId) : undefined;
      if (window) {
        this.emitSound("glass", window.x, window.y, {
          source: "world", gain: 1, jitter: 10, roomId: window.roomId, excludeId: killer.id, forceAll: true,
        });
      }
      this.introLeft = 2.2;
      killer.send(killer.id, { t: "match", role: "killer", seed: this.seed, entryName: entry.name, practice: this.practice });
    }
    this.phase = "hunt";
    this.huntLeft = this.practice ? this.map.timings.practiceHuntSeconds : this.map.timings.huntSeconds;
    this.huntElapsed = 0;
    this.nextDistractionAt = this.now + 10;
    this.scheduleNextThunder();
    for (const p of this.players.values()) {
      if (p.role === "survivor") {
        p.holdingBreath = false;
        p.recoverUntil = 0;
      }
      if (p.isBot) this.initBot(p, p.role);
    }
    this.onDirty();
    this.broadcastRoom();
  }

  private chooseEntry() {
    const survivors = [...this.players.values()].filter((p) => p.role === "survivor" && p.alive);
    const scored = this.map.entryPoints.map((e) => {
      const minD = survivors.length
        ? Math.min(...survivors.map((s) => Math.sqrt(dist2(e.x, e.y, s.x, s.y))))
        : 9999;
      return { e, minD };
    }).sort((a, b) => b.minD - a.minD);
    const pool = scored.slice(0, Math.min(3, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].e;
  }

  private autoHide(p: PlayerState) {
    const occupied = this.occupiedSpotIds(p);
    let best: HideSpot | null = null;
    let bestD = Infinity;
    for (const s of this.map.hideSpots) {
      if (occupied.has(s.id)) continue;
      const d = dist2(p.x, p.y, s.ax, s.ay);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (!best) return;
    p.hidden = true;
    p.spotId = best.id;
    p.x = best.x;
    p.y = best.y;
    p.facing = best.facing;
    p.holdingBreath = false;
    const st = this.spots.get(best.id);
    if (st) st.disturbed = true;
  }

  private endMatch(winner: "survivors" | "killer", reason: string) {
    if (this.phase === "results") return;
    this.phase = "results";
    this.resultsLeft = RESULTS_SECONDS;
    const killer = this.killer;
    const survivors = [...this.players.values()].filter((p) => p.role === "survivor");
    for (const p of survivors) {
      p.survived = p.alive ? this.huntElapsed : (p.foundAt ?? this.huntElapsed);
    }
    const results: import("../shared/protocol.ts").ResultsMessage = {
      t: "results",
      winner,
      reason,
      duration: Math.round(this.huntElapsed),
      survivors: survivors.map((p) => ({
        id: p.id,
        name: p.name,
        alive: p.alive,
        survivedSeconds: Math.round(p.survived),
        spotName: this.map.hideSpots.find((s) => s.id === p.spotId)?.name ?? null,
        searchesEvaded: p.searchesEvaded,
        noise: Math.round(p.noise),
        isBot: p.isBot,
        palette: p.palette,
      })),
      killer: {
        id: killer?.id ?? "",
        name: killer?.name ?? "The Killer",
        isBot: Boolean(killer?.isBot),
        found: survivors.filter((p) => !p.alive).length,
        searches: [...this.spots.values()].reduce((n, s) => n + s.searchedCount, 0),
        distractions: this.distractionsTriggered,
      },
      events: this.distractionsTriggered,
    };
    this.results = results;
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      p.send(p.id, results);
    }
    this.onDirty();
    this.broadcastRoom();
  }

  private finishSearch(p: PlayerState) {
    if (!p.search) return;
    const { spotId, kind } = p.search;
    const spot = this.map.hideSpots.find((s) => s.id === spotId);
    p.search = null;
    p.searchingSpotId = null;
    if (!spot) return;
    if (kind === "check") {
      this.finishCheck(p, spot);
      return;
    }
    const st = this.spots.get(spotId);
    if (st) st.searched = true;
    const occupant = this.spotOccupant(spotId);
    if (!occupant) {
      this.notice(
        p,
        "info",
        st?.disturbed ? "Nothing. But the handle is still warm." : Math.random() < 0.4 ? "Nothing. Only dust." : "Empty.",
      );
      return;
    }
    if (occupant.holdingBreath && occupant.breath > 0) {
      occupant.searchesEvaded++;
      occupant.composure = Math.max(0, occupant.composure - 18);
      occupant.noise = Math.max(0, occupant.noise - 1);
      occupant.recoverUntil = this.now + SEARCH_RECOVERY_SECONDS;
      this.notice(p, "info", "Nothing. Just coats and old air.");
      this.notice(occupant, "good", "He searches. You hold. Now let your lungs refill.");
      this.emitSound("recovery", spot.x, spot.y, {
        source: "player", gain: 0.36, jitter: 0, roomId: spot.roomId, onlyId: occupant.id,
      });
      this.emitSound("breath", spot.ax, spot.ay, {
        source: "player", gain: 0.18, jitter: 30, roomId: spot.roomId,
      });
      return;
    }
    // Found.
    occupant.alive = false;
    occupant.foundAt = this.huntElapsed;
    occupant.survived = this.huntElapsed;
    occupant.holdingBreath = false;
    occupant.moving = false;
    this.emitSound("gasp", spot.x, spot.y, {
      source: "player", gain: 1, jitter: 12, roomId: spot.roomId, excludeId: occupant.id,
    });
    this.notice(p, "danger", `FOUND: ${occupant.name}. ${occupant.isBot ? "They were hiding in" : "They were in"} ${spot.name.toLowerCase()}.`);
    this.notice(occupant, "danger", "The light finds you. You do not even have time to scream.");
    for (const other of this.players.values()) {
      if (other.id === occupant.id || other.id === p.id || other.isBot) continue;
      this.notice(other, "warning", `A scream, from somewhere ${Math.random() < 0.5 ? "close" : "far"}. Then silence.`);
    }
    if (this.aliveSurvivors.length === 0) {
      this.endMatch("killer", "The house gives up every name.");
    }
  }

  /**
   * Resolve a quick check. This never eliminates: it either gives the killer
   * a clue that someone is holding a breath, or confirms a breath that got
   * away. The survivor can still make the killer commit to a full search.
   */
  private finishCheck(p: PlayerState, spot: HideSpot) {
    const occupant = this.spotOccupant(spot.id);
    if (!occupant) {
      this.notice(p, "info", "Empty. The dark inside gives nothing back.");
      return;
    }
    if (occupant.holdingBreath && occupant.breath > 0) {
      this.notice(p, "info", "Nothing. If someone is in there, they are holding their breath.");
      return;
    }
    this.notice(
      p,
      "danger",
      `A breath catches behind the ${spot.name.toLowerCase()}. Someone is in there.`,
    );
    this.notice(occupant, "danger", "He hears the breath you could not hold.");
  }

  // ---------------------------------------------------------------- tick

  tick(dt: number) {
    if (this.destroyed) return;
    this.now += dt;
    this.tickCount++;
    if (this.phase === "prep") {
      this.prepLeft = Math.max(0, this.prepLeft - dt);
      this.tickMovement(dt, "prep");
      this.tickBots(dt);
      this.tickWeather(dt);
      if (this.hurryAt !== null && this.now >= this.hurryAt) {
        this.hurryAt = null;
        this.beginHunt();
      } else if (this.prepLeft <= 0) {
        this.beginHunt();
      }
    } else if (this.phase === "hunt") {
      this.huntLeft = Math.max(0, this.huntLeft - dt);
      this.huntElapsed += dt;
      this.introLeft = Math.max(0, this.introLeft - dt);
      this.tickMovement(dt, "hunt");
      this.tickBots(dt);
      this.tickHiddenSurvivors(dt);
      this.tickSearch(dt);
      this.tickEvents(dt);
      this.tickWeather(dt);
      this.cleanupDisconnects();
      if (this.huntLeft <= 0) {
        this.endMatch("survivors", "Dawn. The survivors outlast the house.");
      }
    } else if (this.phase === "results") {
      this.resultsLeft = Math.max(0, this.resultsLeft - dt);
    }

    this.lastSnapshotAt += dt;
    this.tickDisconnected();
    if (this.lastSnapshotAt >= 1 / SNAPSHOT_HZ) {
      this.lastSnapshotAt = 0;
      this.broadcastSnapshots();
    }
  }

  private tickMovement(dt: number, phase: Phase) {
    for (const p of this.players.values()) {
      if (p.isBot) continue;
      if (!p.connected) continue;
      if (p.role === "survivor") {
        if (phase !== "prep" || p.hidden || p.committed) {
          p.moving = false;
          continue;
        }
      } else {
        if (phase !== "hunt" || this.introLeft > 0) {
          p.moving = false;
          continue;
        }
      }
      if (p.search) {
        if (Math.abs(p.input.dx) + Math.abs(p.input.dy) > 0.1) {
          p.search = null;
          p.searchingSpotId = null;
        } else {
          p.moving = false;
          continue;
        }
      }
      if (this.now - p.input.at > 0.9) {
        p.input.dx = 0;
        p.input.dy = 0;
      }
      let dx = p.input.dx;
      let dy = p.input.dy;
      const len = Math.hypot(dx, dy);
      if (len > 1) { dx /= len; dy /= len; }
      const wantsMove = Math.hypot(dx, dy) > 0.06;
      const listen = p.role === "killer" && p.input.listen;
      const isSprinting =
        p.input.sprint && wantsMove && p.stamina > STAMINA_SPRINT_MIN && !listen;
      const speedBase = p.role === "killer" ? KILLER_SPEED : SURVIVOR_SPEED;
      const speedSprint = p.role === "killer" ? KILLER_SPRINT : SURVIVOR_SPRINT;
      let speed = isSprinting ? speedSprint : speedBase;
      if (listen) speed *= KILLER_LISTEN_MULT;
      p.listen = listen;
      p.moving = wantsMove && speed > 0;
      p.sprinting = isSprinting && wantsMove;
      if (p.sprinting) {
        p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
      } else {
        p.stamina = Math.min(100, p.stamina + STAMINA_REGEN * dt);
      }
      if (!p.moving) continue;
      if (wantsMove) {
        p.facing = Math.atan2(dy, dx);
        this.geometry.moveCircle(p, dx * speed * dt, dy * speed * dt, PLAYER_R, this.geometry.closedDoorSolids(this.doorsOpen));
      }
      const surface = this.geometry.roomAt(p.x, p.y)?.surface ?? "wood";
      const interval = p.sprinting ? 0.27 : 0.4;
      if (this.now - p.footstepAt >= interval) {
        this.emitFootstep(p, surface, p.sprinting);
        // Rushing past furniture knocks something small out of place.
        if (p.sprinting && Math.random() < 0.08) {
          this.emitSound("thud", p.x, p.y, {
            source: "player", gain: 0.5, jitter: 35, roomId: this.geometry.roomAt(p.x, p.y)?.id, excludeId: p.id,
          });
        }
      }
    }
  }

  private tickHiddenSurvivors(dt: number) {
    const killer = this.killer;
    for (const p of this.players.values()) {
      if (p.role !== "survivor" || !p.alive || !p.hidden) continue;
      p.survived = this.huntElapsed;
      if (!killer || killer.foundAt !== null) continue;
      const d = Math.sqrt(dist2(p.x, p.y, killer.x, killer.y));
      const menace = Math.max(0, 1 - d / 320);
      const spot = this.map.hideSpots.find((s) => s.id === p.spotId);
      const quality = spot?.quality ?? 2;
      const spotAction = killer.search?.spotId === p.spotId ? killer.search : null;
      const beingSearched = spotAction?.kind === "search" || spotAction?.kind === "thorough";
      const beingChecked = spotAction?.kind === "check";
      const thorough = spotAction?.kind === "thorough";
      if (p.holdingBreath) {
        p.breath = Math.max(0, p.breath - BREATH_DRAIN * dt);
        if (p.breath <= 0) {
          p.holdingBreath = false;
          p.breath = 0;
          p.composure = Math.max(0, p.composure - 12);
          this.gasp(p, "Your lungs give out.");
        }
      } else {
        const recovering = p.recoverUntil > this.now;
        const regen = recovering ? SEARCH_RECOVERY_REGEN : BREATH_REGEN;
        p.breath = Math.min(BREATH_MAX, p.breath + regen * dt);
        if (menace > 0.02) {
          const drain = (3.5 + menace * 10 + (thorough ? 16 : beingSearched ? 12 : beingChecked ? 5 : 0)) * dt * (1.12 - quality * 0.08);
          p.composure = Math.max(0, p.composure - drain);
        } else {
          p.composure = Math.min(COMPOSURE_MAX, p.composure + COMPOSURE_RECOVER * dt);
        }
        if (p.composure <= 0) {
          p.composure = 35;
          this.gasp(p, "You cannot keep it in.");
        }
        if (menace > 0.25 && this.now - p.breathSoundAt > (menace > 0.6 ? 3.4 : 5.2)) {
          p.breathSoundAt = this.now;
          this.emitSound("breath", p.x, p.y, {
            source: "player", gain: 0.3 + menace * 0.35, jitter: 42, roomId: spot?.roomId,
            excludeId: p.id,
          });
        }
      }
    }
  }

  private gasp(p: PlayerState, text: string) {
    const spot = this.map.hideSpots.find((s) => s.id === p.spotId);
    p.noise++;
    this.emitSound("gasp", p.x, p.y, {
      source: "player", gain: 0.95, jitter: 70, roomId: spot?.roomId, excludeId: p.id,
    });
    this.notice(p, "danger", text);
  }

  private tickSearch(dt: number) {
    const killer = this.killer;
    if (!killer || !killer.search) return;
    // A search can only continue while the killer is close to the spot.
    const spot = this.map.hideSpots.find((s) => s.id === killer.search?.spotId);
    if (!spot) { killer.search = null; return; }
    if (dist2(killer.x, killer.y, spot.ax, spot.ay) > 118 * 118) {
      const wasCheck = killer.search.kind === "check";
      killer.search = null;
      killer.searchingSpotId = null;
      this.notice(killer, "info", wasCheck ? "You step away from the check." : "You step away from the search.");
      return;
    }
    const search = killer.search;
    search.elapsed += dt;
    if (search.kind === "thorough" && !search.midpointChecked && search.elapsed >= search.duration * 0.5) {
      search.midpointChecked = true;
      const occupant = this.spotOccupant(spot.id);
      if (occupant && !(occupant.holdingBreath && occupant.breath > 0)) {
        this.finishSearch(killer);
        return;
      }
      if (occupant) this.notice(occupant, "warning", "The search deepens. Do not let go.");
    }
    if (search.elapsed >= search.duration) {
      this.finishSearch(killer);
    }
  }

  private tickEvents(dt: number) {
    if (this.now >= this.nextDistractionAt) {
      this.triggerDistraction();
    }
    for (const ev of this.activeEvents) {
      if (!ev.pulseEvery) continue;
      while (ev.nextPulseAt <= this.now && ev.nextPulseAt < ev.endsAt) {
        ev.nextPulseAt += ev.pulseEvery;
        if (ev.sound) {
          this.emitSound(ev.sound, ev.x, ev.y, {
            source: "event", gain: ev.gain, jitter: ev.jitter ?? 48, roomId: ev.roomId,
          });
        }
      }
    }
    const ended = this.activeEvents.filter((e) => this.now >= e.endsAt);
    if (ended.length) {
      this.activeEvents = this.activeEvents.filter((e) => this.now < e.endsAt);
      for (const ev of ended) {
        const def = DISTRACTION_BY_ID[ev.defId];
        if (def?.chain && Math.random() < def.chain.chance) {
          this.pendingChains.push({
            at: this.now + def.chain.delay,
            eventId: def.chain.id,
            roomId: ev.roomId,
          });
        }
      }
    }
    const due = this.pendingChains.filter((c) => c.at <= this.now);
    if (due.length) {
      this.pendingChains = this.pendingChains.filter((c) => c.at > this.now);
      for (const chain of due) this.spawnEvent(chain.eventId, chain.roomId, true);
    }
    void dt;
  }

  private triggerDistraction() {
    if (this.phase !== "hunt") return;
    this.nextDistractionAt = this.now + 8 + Math.random() * 9;
    if (this.activeEvents.length >= 2) return;
    const killer = this.killer;
    if (!killer) return;
    const occupiedRooms = new Set(
      [...this.players.values()]
        .filter((p) => p.role === "survivor" && p.alive && p.hidden)
        .map((p) => this.map.hideSpots.find((s) => s.id === p.spotId)?.roomId ?? "")
        .filter(Boolean),
    );
    const picked = pickDistraction({
      now: this.now,
      cooldowns: this.cooldowns,
      lastEventId: this.lastDistractionId,
      killer: { x: killer.x, y: killer.y, roomId: this.geometry.roomAt(killer.x, killer.y)?.id ?? null },
      occupiedRooms,
    }, this.map.rooms);
    if (!picked) return;
    this.spawnEvent(picked.def.id, picked.room.id, false, picked.x, picked.y);
  }

  private spawnEvent(defId: string, roomId: string, chained: boolean, forceX?: number, forceY?: number) {
    const def = DISTRACTION_BY_ID[defId];
    if (!def) return;
    if (this.activeEvents.length >= 3) return;
    if (!chained && (this.cooldowns[defId] ?? 0) > this.now) return;
    this.distractionsTriggered++;
    let targetRoomId = roomId;
    if (chained) {
      const target = pickChainRoom(def, roomId, this.map.rooms);
      if (target) targetRoomId = target.id;
    }
    const room = this.map.rooms.find((r) => r.id === targetRoomId) ?? this.map.rooms[0];
    const x = forceX ?? room.x + room.w / 2;
    const y = forceY ?? room.y + room.h / 2;
    this.cooldowns[defId] = this.now + def.cooldown;
    this.lastDistractionId = defId;
    const id = `ev_${++eventSeq}`;
    const ev: ActiveEventRuntime = {
      id,
      defId,
      roomId: room.id,
      x,
      y,
      startsAt: this.now,
      endsAt: this.now + def.duration,
      sound: def.sound,
      gain: def.gain,
      pulseEvery: def.repeat,
      nextPulseAt: this.now + (def.repeat || 999),
      jitter: def.id === "footsteps_empty" ? 26 : 48,
      intensity: 0.8,
    };
    this.activeEvents.push(ev);
    if (def.sound) {
      this.emitSound(def.sound, x, y, {
        source: "event", gain: def.gain, jitter: 45, roomId: room.id,
      });
    }
    this.onDirty();
  }

  private scheduleNextThunder() {
    const rain = Math.max(this.rainIntensity, this.rainTarget);
    this.nextThunderAt = this.now + thunderInterval(rain);
  }

  private tickWeather(dt: number) {
    if (this.now >= this.nextWeatherAt) {
      this.nextWeatherAt = this.now + 9 + Math.random() * 12;
      this.rainTarget = 0.28 + Math.random() * 0.68;
      this.windTarget = Math.max(0.18, Math.min(1, this.rainTarget * 0.65 + (Math.random() * 0.35 - 0.12)));
      // A sudden downpour should pull the next strike forward, not wait out a
      // calm-weather interval already on the calendar.
      if (this.rainTarget >= 0.72 && this.nextThunderAt > this.now + 18) {
        this.scheduleNextThunder();
      }
    }
    const ease = Math.min(1, dt * 0.24);
    this.rainIntensity += (this.rainTarget - this.rainIntensity) * ease;
    this.windIntensity += (this.windTarget - this.windIntensity) * ease;

    if (this.nextThunderAt > 0 && this.now >= this.nextThunderAt) {
      this.thunderUntil = this.now + 3.2;
      this.rainTarget = Math.min(1, Math.max(this.rainTarget, this.rainIntensity + 0.2));
      this.windTarget = Math.min(1, Math.max(this.windTarget, this.windIntensity + 0.24));
      this.scheduleNextThunder();
      this.emitSound("thunder", 1300, -220, {
        source: "event", gain: 1, jitter: 120, roomId: "outside", forceAll: true,
      });
      this.activeEvents.push({
        id: `strike_${++eventSeq}`,
        defId: "thunder",
        roomId: "outside",
        x: 1300,
        y: -220,
        startsAt: this.now,
        endsAt: this.now + 1.4,
        sound: "",
        gain: 0,
        pulseEvery: 0,
        nextPulseAt: 1e9,
        jitter: 0,
        intensity: 1,
      });
    }
  }

  private cleanupDisconnects() {
    // handled in tickDisconnected to allow reconnects
  }

  private tickDisconnected() {
    for (const p of [...this.players.values()]) {
      if (p.isBot || p.connected) continue;
      if (p.disconnectedAt !== null && this.now - p.disconnectedAt > 45) {
        if (this.phase === "lobby" || this.phase === "results") {
          this.players.delete(p.id);
          if (this.hostId === p.id) {
            const next = [...this.players.values()].find((x) => !x.isBot && x.connected);
            this.hostId = next?.id ?? "";
          }
          this.onDirty();
          this.broadcastRoom();
          continue;
        }
        if (p.role === "killer") {
          this.endMatch("survivors", "The killer never came back.");
        }
        if (p.role === "survivor" && p.alive) {
          p.alive = false;
          p.foundAt = this.huntElapsed;
          if (this.aliveSurvivors.length === 0) this.endMatch("killer", "The last of them let go.");
        }
        this.players.delete(p.id);
      }
    }
  }

  // ---------------------------------------------------------------- snapshots

  private broadcastSnapshots() {
    for (const p of this.players.values()) {
      if (p.isBot || !p.connected) continue;
      p.send(p.id, { t: "snapshot", snapshot: this.snapshotFor(p) });
    }
  }

  snapshotFor(p: PlayerState): Snapshot {
    const roomId = this.geometry.roomAt(p.x, p.y)?.id ?? null;
    const spot = p.spotId ? this.map.hideSpots.find((s) => s.id === p.spotId) : undefined;
    const killer = this.killer;
    const hidden = p.role === "survivor" && p.hidden;
    const dead = p.role === "survivor" && p.foundAt !== null;
    const allSurvivors = [...this.players.values()].filter((q) => q.role === "survivor");
    const aliveSurvivors = allSurvivors.filter((q) => q.alive);

    const visiblePlayers: PlayerView[] = [];
    if (this.phase === "prep" && p.role === "survivor" && !p.hidden) {
      for (const q of allSurvivors) {
        if (q.id === p.id || q.hidden || !q.connected) continue;
        if (dist2(p.x, p.y, q.x, q.y) < 620 * 620) {
          visiblePlayers.push(this.playerView(q));
        }
      }
    }

    let hiddenView: HiddenView | null = null;
    if (hidden && spot && !dead) {
      const d = killer ? Math.sqrt(dist2(p.x, p.y, killer.x, killer.y)) : 9999;
      const action = hideActionForType(spot.type);
      let presence = null;
      if (killer && this.phase === "hunt" && d < 360) {
        const ang = Math.atan2(killer.y - p.y, killer.x - p.x);
        let bearing = ang - spot.facing;
        while (bearing > Math.PI) bearing -= Math.PI * 2;
        while (bearing < -Math.PI) bearing += Math.PI * 2;
        presence = {
          intensity: Math.min(1, 1 - d / 360),
          bearing,
          near: d < 95 ? ("very close" as const) : d < 200 ? ("close" as const) : ("near" as const),
        };
      }
      hiddenView = {
        spotId: spot.id,
        spotName: spot.name,
        spotType: spot.type,
        roomId: spot.roomId,
        facing: spot.facing,
        sense: spot.sense,
        killer: presence,
        beingSearched: Boolean(killer?.search?.spotId === spot.id && killer?.search),
        recoverySeconds: Math.max(0, p.recoverUntil - this.now),
        action: this.phase === "hunt"
          ? {
              id: action.id,
              label: action.label,
              used: Boolean(this.spots.get(spot.id)?.actionUsed),
              cost: HIDDEN_ACTION_BREATH_COST,
            }
          : null,
      };
    }

    let search: SearchView | null = null;
    if (p.role === "killer" && p.search) {
      search = {
        spotId: p.search.spotId,
        progress: Math.min(1, p.search.elapsed / p.search.duration),
        duration: p.search.duration,
        kind: p.search.kind,
      };
    } else if (p.role === "survivor" && hidden && killer?.search?.spotId === p.spotId) {
      search = {
        spotId: p.spotId,
        progress: Math.min(1, killer.search.elapsed / killer.search.duration),
        duration: killer.search.duration,
        kind: killer.search.kind,
        beingSearched: true,
      };
    }

    let attune: { bearing: number; intensity: number } | null = null;
    if (p.role === "killer" && this.phase === "hunt" && p.listen && killer) {
      let nearest: PlayerState | null = null;
      let nd = Infinity;
      for (const q of aliveSurvivors) {
        if (q.composure > 62) continue;
        const d = dist2(killer.x, killer.y, q.x, q.y);
        if (d < nd) { nd = d; nearest = q; }
      }
      if (nearest && nd < 520 * 520) {
        let bearing = Math.atan2(nearest.y - killer.y, nearest.x - killer.x) - killer.facing;
        while (bearing > Math.PI) bearing -= Math.PI * 2;
        while (bearing < -Math.PI) bearing += Math.PI * 2;
        attune = { bearing, intensity: Math.min(1, 1 - Math.sqrt(nd) / 520) };
      }
    }

    const doors = this.phase === "hunt" || this.phase === "prep"
      ? (hidden || dead ? [] : [...this.doorsOpen.entries()].map(([id, open]) => ({
          id,
          open,
          kind: this.map.doors.find((d) => d.id === id)?.kind ?? "door",
        })))
      : [];

    const spotStates = hidden || dead || p.role === "killer" && this.phase === "hunt"
      ? this.spotViewsFor(p)
      : [...this.spots.entries()].map(([id, s]) => ({
          id,
          disturbed: s.disturbed,
          searched: s.searched,
          checked: s.checked,
        }));

    const events = this.activeEvents
      .filter((e) => {
        if (this.phase !== "hunt" || dead) return false;
        const def = DISTRACTION_BY_ID[e.defId];
        // Sound-only events are never drawn. Seeing a source requires being in
        // the same room; the killer gets the rest through sound and deduction.
        if (!def || def.visual === "none") return false;
        if (e.roomId === "outside") return false;
        if (p.role === "killer") return e.roomId === roomId;
        if (hidden) return e.roomId === spot?.roomId;
        return e.roomId === roomId;
      })
      .map((e) => ({
        id: e.id,
        kind: e.defId,
        roomId: e.roomId,
        x: e.x,
        y: e.y,
        ttl: Math.max(0, e.endsAt - this.now),
        intensity: e.intensity,
      }));

    return {
      t: this.now,
      phase: this.phase,
      mapId: this.map.id,
      timeLeft: this.phase === "prep" ? this.prepLeft : this.phase === "hunt" ? this.huntLeft : Math.max(0, this.resultsLeft),
      self: {
        id: p.id,
        name: p.name,
        role: p.role,
        x: p.x,
        y: p.y,
        facing: p.facing,
        roomId,
        hidden: p.hidden,
        committed: p.committed,
        spotId: p.spotId,
        alive: p.alive,
        ready: p.ready,
        stamina: p.stamina,
        breath: p.breath,
        composure: p.composure,
        holdingBreath: p.holdingBreath,
        isBot: p.isBot,
        palette: p.palette,
        accessory: p.accessory,
        listen: p.listen,
        foundAt: p.foundAt ?? undefined,
      },
      players: visiblePlayers,
      doors,
      spots: spotStates,
      events,
      weather: {
        rain: Math.round(this.rainIntensity * 100) / 100,
        wind: Math.round(this.windIntensity * 100) / 100,
      },
      hiddenView,
      search,
      attune,
      intro: p.role === "killer" && this.phase === "hunt" && this.introLeft > 0 ? this.introLeft : null,
      survivorsLeft: aliveSurvivors.length,
      survivorsTotal: allSurvivors.length,
    };
  }

  private spotViewsFor(p: PlayerState) {
    if (p.role === "killer" && this.phase === "hunt") {
      return [...this.spots.entries()]
        .filter(([id]) => {
          const s = this.map.hideSpots.find((x) => x.id === id);
          return s ? dist2(p.x, p.y, s.ax, s.ay) < 640 * 640 : false;
        })
        .map(([id, s]) => ({ id, disturbed: s.disturbed, searched: s.searched, checked: s.checked }));
    }
    return [];
  }

  private playerView(p: PlayerState): PlayerView {
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      x: p.x,
      y: p.y,
      facing: p.facing,
      moving: p.moving,
      sprinting: p.sprinting,
      hidden: p.hidden,
      alive: p.alive,
      isBot: p.isBot,
      palette: p.palette,
      accessory: p.accessory,
    };
  }

  // ---------------------------------------------------------------- bots

  private tickBots(dt: number) {
    for (const p of this.players.values()) {
      if (!p.isBot || !p.bot) continue;
      if (this.phase === "prep" && p.role === "killer") continue;
      if (this.phase === "prep" && p.role === "survivor") this.botSurvivorPrep(p, dt);
      else if (this.phase === "hunt" && p.role === "survivor") this.botSurvivorHunt(p, dt);
      else if (this.phase === "hunt" && p.role === "killer") this.botKillerHunt(p, dt);
    }
  }

  private botSurvivorPrep(p: PlayerState, dt: number) {
    const bot = p.bot!;
    if (p.committed) return;
    if (this.now < bot.thinkAt && !bot.chosenSpotId) return;
    if (p.hidden) {
      const humanWaiting = [...this.players.values()].some(
        (q) => q.role === "survivor" && q.alive && !q.isBot && !q.committed,
      );
      if (!humanWaiting || this.prepLeft < 12) this.tryCommit(p);
      return;
    }
    if (!bot.chosenSpotId) {
      const occupied = this.occupiedSpotIds(p);
      const options = this.map.hideSpots.filter((s) => !occupied.has(s.id));
      const preferred = options.filter((s) => s.quality >= 2);
      const list = preferred.length ? preferred : options;
      const spot = list[Math.floor(Math.random() * list.length)];
      bot.chosenSpotId = spot?.id ?? null;
      if (spot) {
        bot.target = { x: spot.ax, y: spot.ay };
        bot.path = this.nav.findPath(p, bot.target);
        bot.pathIndex = 0;
        bot.mode = "travel";
        bot.thinkAt = this.now + 10;
      }
    }
    if (!bot.chosenSpotId) return;
    const spot = this.map.hideSpots.find((s) => s.id === bot.chosenSpotId);
    if (!spot) return;
    if (!p.hidden) {
      const d = Math.sqrt(dist2(p.x, p.y, spot.ax, spot.ay));
      if (d < 55 || this.prepLeft < 5) {
        this.tryHide(p, spot.id);
        if (p.hidden) {
          const humanWaiting = [...this.players.values()].some(
            (q) => q.role === "survivor" && q.alive && !q.isBot && !q.committed,
          );
          if (!humanWaiting || this.prepLeft < 12) this.tryCommit(p);
        }
        return;
      }
      this.botMoveTo(p, spot.ax, spot.ay, this.prepLeft < 20 ? 210 : 155, dt);
      if (Math.random() < 0.001) {
        // Bot looks into a decoy, leaving a disturbed spot for the killer.
        const decoys = this.map.hideSpots.filter((s) => s.id !== spot.id && !this.occupiedSpotIds(p).has(s.id));
        const dspot = decoys[Math.floor(Math.random() * decoys.length)];
        if (dspot) {
          const st = this.spots.get(dspot.id);
          if (st) st.disturbed = true;
        }
      }
    }
  }

  private botSurvivorHunt(p: PlayerState, dt: number) {
    if (!p.alive || !p.hidden) return;
    const killer = this.killer;
    if (!killer) return;
    const bot = p.bot!;
    const d = Math.sqrt(dist2(p.x, p.y, killer.x, killer.y));
    const beingProbed = Boolean(killer.search?.spotId === p.spotId);
    if (beingProbed && p.holdingBreath === false && p.breath > 20) {
      if (bot.nerve > 0.25) p.holdingBreath = true;
      bot.nerve -= 0.02 * dt;
    }
    if (!beingProbed) {
      if (d < 210 && p.breath > 40 && !p.holdingBreath && Math.random() < dt * 0.35) {
        p.holdingBreath = true;
      }
      if ((d > 260 || p.breath < 18) && p.holdingBreath) {
        p.holdingBreath = false;
      }
    }
    if (this.now - p.footstepAt > 3.5) {
      p.footstepAt = this.now;
      if (p.composure < 22 && !p.holdingBreath) {
        this.gasp(p, "");
      }
    }
  }

  private botKillerHunt(p: PlayerState, dt: number) {
    const bot = p.bot!;
    if (this.introLeft > 0) return;
    if (p.search) {
      p.moving = false;
      return;
    }
    if (this.killerLastCue && this.killerLastCue.at > bot.lastCueAt && this.now - this.killerLastCue.at < 12) {
      bot.lastCueAt = this.killerLastCue.at;
      bot.target = { x: this.killerLastCue.x, y: this.killerLastCue.y };
      bot.mode = "travel";
      bot.roomQueue = [];
      bot.path = this.nav.findPath(p, bot.target);
      bot.pathIndex = 0;
      bot.thinkAt = this.now + 6;
    }

    // Search the nearest hiding place that is close enough.
    const nearSpot = this.map.hideSpots
      .map((s) => ({ s, d: Math.sqrt(dist2(p.x, p.y, s.ax, s.ay)) }))
      .sort((a, b) => a.d - b.d)[0];
    if (nearSpot && nearSpot.d < 115) {
      const st = this.spots.get(nearSpot.s.id);
      if (!st?.checked && Math.random() < dt * 1.8) {
        this.tryStartCheck(p, nearSpot.s.id);
        return;
      }
      if (Math.random() < dt * 1.4) {
        this.tryStartSearch(p, nearSpot.s.id, Boolean(st?.checked) && Math.random() < 0.35);
        return;
      }
    }

    if (bot.mode === "travel" || bot.mode === "patrol") {
      const target = bot.target;
      if (!target) {
        this.botChoosePatrol(p);
        return;
      }
      const dist = Math.sqrt(dist2(p.x, p.y, target.x, target.y));
      if (dist < 38) {
        // Arrived: search the room's spots, then move on.
        const room = this.geometry.roomAt(target.x, target.y);
        if (room) {
          const roomSpots = this.map.hideSpots.filter((s) => s.roomId === room.id)
            .sort((a, b) => {
              const sa = this.spots.get(a.id);
              const sb = this.spots.get(b.id);
              return Number(Boolean(sb?.disturbed)) - Number(Boolean(sa?.disturbed));
            });
          for (const s of roomSpots) {
            if (Math.sqrt(dist2(p.x, p.y, s.ax, s.ay)) < 120) {
              this.tryStartSearch(p, s.id);
              return;
            }
          }
        }
        bot.target = null;
        bot.mode = "patrol";
        bot.thinkAt = this.now + 1.2;
        return;
      }
      this.botMoveTo(p, target.x, target.y, 178, dt);
    } else if (bot.mode === "listen") {
      p.moving = false;
      if (this.now >= bot.thinkAt) this.botChoosePatrol(p);
    } else {
      this.botChoosePatrol(p);
    }
  }

  private botChoosePatrol(p: PlayerState) {
    const bot = p.bot!;
    const rooms = [...new Set(this.map.hideSpots.map((s) => s.roomId))];
    const weights = rooms.map((id) => {
      const room = this.map.rooms.find((r) => r.id === id);
      const spots = this.map.hideSpots.filter((s) => s.roomId === id);
      let w = spots.length;
      if (room?.tags.includes("hall")) w += 2;
      if (room?.tags.includes("bedroom")) w += 2;
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let roomId = rooms[0];
    for (let i = 0; i < rooms.length; i++) {
      r -= weights[i];
      if (r <= 0) { roomId = rooms[i]; break; }
    }
    const room = this.map.rooms.find((x) => x.id === roomId) ?? this.map.rooms[0];
    bot.target = { x: room.x + 30 + Math.random() * (room.w - 60), y: room.y + 30 + Math.random() * (room.h - 60) };
    bot.path = this.nav.findPath(p, bot.target);
    bot.pathIndex = 0;
    bot.mode = "travel";
  }

  private botMoveTo(p: PlayerState, tx: number, ty: number, speed: number, dt: number) {
    const bot = p.bot!;
    if (!bot.path.length || this.now >= bot.repathAt) {
      bot.path = this.nav.findPath(p, { x: tx, y: ty });
      bot.pathIndex = 0;
      bot.repathAt = this.now + 1.4 + Math.random() * 0.6;
    }
    // Open doors in the way.
    for (const d of this.map.doors) {
      if (this.doorsOpen.get(d.id)) continue;
      if (d.roomA === "outside" || d.roomB === "outside") continue;
      if (dist2(p.x, p.y, d.x, d.y) < 95 * 95) {
        this.doorsOpen.set(d.id, true);
        this.emitSound(d.kind === "slider" ? "slider" : "door_open", d.x, d.y, {
          source: "world", gain: 0.55, jitter: 16, roomId: d.roomA, excludeId: p.id,
        });
      }
    }
    let wp = bot.path[bot.pathIndex];
    while (wp && Math.sqrt(dist2(p.x, p.y, wp.x, wp.y)) < 24) {
      bot.pathIndex++;
      wp = bot.path[bot.pathIndex];
    }
    if (!wp) {
      wp = { x: tx, y: ty };
    }
    const dx = wp.x - p.x;
    const dy = wp.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) { p.moving = false; return; }
    p.facing = Math.atan2(dy, dx);
    p.moving = true;
    p.sprinting = speed > 200;
    this.geometry.moveCircle(p, (dx / len) * speed * dt, (dy / len) * speed * dt, PLAYER_R, this.geometry.closedDoorSolids(this.doorsOpen));
    const surface = this.geometry.roomAt(p.x, p.y)?.surface ?? "wood";
    if (this.now - p.footstepAt > (speed > 200 ? 0.3 : 0.44)) {
      this.emitFootstep(p, surface, speed > 200);
    }
    const moved = Math.sqrt(dist2(p.x, p.y, bot.lastPos.x, bot.lastPos.y));
    if (moved < 0.2) {
      bot.stuckTime += dt;
      if (bot.stuckTime > 0.8) {
        bot.path = this.nav.findPath(p, { x: tx, y: ty });
        bot.pathIndex = 0;
        bot.stuckTime = 0;
        bot.repathAt = this.now + 0.8;
      }
    } else {
      bot.stuckTime = 0;
    }
    bot.lastPos = { x: p.x, y: p.y };
  }

  destroy() {
    this.destroyed = true;
  }

  get isDestroyed() {
    return this.destroyed;
  }
}
