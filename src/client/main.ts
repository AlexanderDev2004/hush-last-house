import "./style.css";
import { chooseNearbyInteraction, dist2 } from "../shared/geometry.ts";
import { getMap, randomMapId } from "../shared/maps.ts";
import type { HideSpot, Role } from "../shared/types.ts";
import type { ResultsMessage, RoomView, Snapshot, SoundMessage } from "../shared/protocol.ts";
import {
  BREATH_MAX, COMPOSURE_MAX, KILLER_LISTEN_MULT, KILLER_SPEED, KILLER_SPRINT,
  PLAYER_R, STAMINA_DRAIN, STAMINA_REGEN, SURVIVOR_SPEED, SURVIVOR_SPRINT,
} from "../shared/protocol.ts";
import { AudioEngine } from "./audio.ts";
import { InputManager } from "./input.ts";
import { Net } from "./net.ts";
import { Renderer } from "./renderer.ts";
import { UI, nearestSpotLabel } from "./ui.ts";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const postCanvas = document.getElementById("post") as HTMLCanvasElement;
const renderer = new Renderer(canvas, postCanvas);
const audio = new AudioEngine();
const input = new InputManager();
const buildVersion = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";
const versionEl = document.getElementById("build-version");
if (versionEl) {
  versionEl.textContent = buildVersion;
  versionEl.title = `HUSH ${buildVersion}`;
}

interface AppState {
  room: RoomView | null;
  snapshot: Snapshot | null;
  prevPhase: string | null;
  role: Role | null;
  entryName: string;
  playerId: string;
  name: string;
  local: { x: number; y: number; facing: number };
  server: { x: number; y: number };
  localMoving: boolean;
  localSprinting: boolean;
  results: ResultsMessage | null;
  started: boolean;
  enteredFrom: "menu" | "practice" | "lobby" | null;
  devWalk: { x: number; y: number; hideAfter?: boolean; hideDone?: boolean } | null;
  deadNotified: boolean;
}

const state: AppState = {
  room: null,
  snapshot: null,
  prevPhase: null,
  role: null,
  entryName: "",
  playerId: "",
  name: localStorage.getItem("hush.name") ?? "",
  local: { x: 1250, y: 1215, facing: -Math.PI / 2 },
  server: { x: 1250, y: 1215 },
  localMoving: false,
  localSprinting: false,
  results: null,
  started: false,
  enteredFrom: null,
  devWalk: null,
  deadNotified: false,
};

let ui!: UI;
let lastInputAt = 0;
let lastStepAt = 0;
let lastMapAt = 0;
let mapOpen = false;
let devMode = new URLSearchParams(location.search).has("dev");
const devWalkEnabled = devMode;

const net = new Net({
  onWelcome: (playerId, token, name) => {
    state.playerId = playerId;
    state.name = name;
    localStorage.setItem("hush.name", name);
    ui.finishLoading();
  },
  onRoom: (room) => {
    state.room = room;
    input.enabled = false;
    if (room.phase === "lobby") {
      state.snapshot = null;
      state.role = null;
      state.started = false;
      if (state.enteredFrom === "practice") {
        ui.finishLoading();
        return;
      }
      ui.lobby(room);
      audio.setMode("menu");
    } else if (room.phase === "results" && state.results) {
      ui.showResults(state.results, room);
    }
    ui.finishLoading();
  },
  onMatch: (role, seed, entryName) => {
    state.role = role;
    state.entryName = entryName;
    state.results = null;
    state.deadNotified = false;
    ui.hideResults();
    renderer.setMode("game");
    audio.ensure();
    void seed;
  },
  onSnapshot: (snap) => handleSnapshot(snap),
  onSound: (sound) => handleSound(sound),
  onNotice: (notice) => {
    ui.toast(notice.text, notice.tone);
    if (notice.tone === "danger" && state.snapshot && !state.snapshot.self.alive) {
      // spectator detail is already generic; never expose another player's spot here
    }
  },
  onResults: (results) => {
    state.results = results;
    input.enabled = false;
    state.devWalk = null;
    audio.setMode("dead");
    const myResult = results.survivors.find((s) => s.id === state.playerId);
    const killerWon = results.winner === "killer";
    const iWon = state.role === "killer" ? killerWon : Boolean(myResult?.alive);
    audio.sting(iWon);
    ui.showResults(results, state.room);
    renderer.setMode("results");
  },
  onError: (message) => {
    ui.toast(message, "danger");
    ui.finishLoading();
    if (!state.snapshot) {
      net.disconnect();
      ui.menu();
      renderer.setMode("menu");
    }
  },
  onStatus: (status) => {
    if (status === "reconnecting") ui.toast("Reconnecting to the house…", "warning");
    else if (status === "closed" && state.started && !state.results) {
      // The Net class schedules its own retry.
    } else if (status === "open" && state.started) {
      ui.toast("Connection restored.", "good");
    }
  },
  onPong: () => {},
});

ui = new UI(renderer, audio, {
  onSolo: () => {
    state.enteredFrom = "practice";
    ui.practiceSetup();
  },
  onCreate: () => {
    state.enteredFrom = "menu";
    ui.setLoadingText("Opening a new house…");
    net.start({ name: currentName() });
    renderer.setMode("menu");
  },
  onJoin: (code) => {
    state.enteredFrom = "menu";
    ui.setLoadingText("Finding that house…");
    net.start({ name: currentName(), code });
    renderer.setMode("menu");
  },
  onPractice: (role, mapId) => {
    state.enteredFrom = "practice";
    const resolvedMapId = !mapId || mapId === "random" ? randomMapId() : mapId;
    renderer.setMap(getMap(resolvedMapId));
    ui.setLoadingText(role === "killer" ? "You are the one outside." : "Choosing a house with many rooms…");
    net.start({ name: currentName(), practice: true, role, mapId: resolvedMapId });
    renderer.setMode("lobby");
  },
  onStart: () => net.send({ t: "start" }),
  onSelectMap: (mapId) => net.send({ t: "selectMap", mapId }),
  onLobbyReady: (ready) => net.send({ t: "lobbyReady", ready }),
  onPalette: (index) => net.send({ t: "character", palette: index, accessory: ui.currentAccessory }),
  onAccessory: (accessory) => net.send({ t: "character", palette: ui.currentPalette, accessory }),
  onAddBot: () => net.send({ t: "addBot" }),
  onRemoveBot: () => net.send({ t: "removeBot" }),
  onLeave: () => leaveToMenu(),
  onRematch: () => {
    net.send({ t: "rematch" });
    ui.hideResults();
    renderer.setMode("game");
  },
  onResultsLobby: () => {
    net.send({ t: "toLobby" });
    ui.hideResults();
  },
  onResume: () => {
    input.enabled = true;
    audio.resume();
  },
  onOpenMap: () => {
    if (!state.snapshot || state.snapshot.self.hidden || !state.snapshot.self.alive) return;
    mapOpen = !mapOpen;
    ui.setMapOpen(mapOpen);
  },
  onHiddenAction: requestHiddenAction,
  onVisualSettings: (settings) => {
    renderer.setShaderEnabled(settings.shader);
    renderer.setGrain(settings.grain);
    document.querySelector<HTMLElement>(".grain")
      ?.classList.toggle("off", !settings.grain || renderer.shaderActive);
  },
  onName: () => {},
});

function currentName(): string {
  const raw = (document.getElementById("name-input") as HTMLInputElement).value.trim().slice(0, 20);
  return raw || "Guest";
}

// ------------------------------------------------------------------ snapshots

function handleSnapshot(snap: Snapshot) {
  const prev = state.snapshot;
  state.snapshot = snap;
  state.role = snap.self.role;
  state.server = { x: snap.self.x, y: snap.self.y };
  state.room = state.room ? { ...state.room, phase: snap.phase } : state.room;
  audio.setWeather(snap.weather?.rain ?? 0.6, snap.weather?.wind ?? 0.5);
  if (!state.playerId) state.playerId = snap.self.id;

  const server = { x: snap.self.x, y: snap.self.y };
  if (!prev) {
    state.local.x = server.x;
    state.local.y = server.y;
    state.local.facing = snap.self.facing;
  } else {
    const dx = server.x - state.local.x;
    const dy = server.y - state.local.y;
    const err = Math.hypot(dx, dy);
    if (snap.self.hidden || !snap.self.alive || err > 110 || snap.phase === "results") {
      state.local.x = server.x;
      state.local.y = server.y;
      if (!state.localMoving) state.local.facing = snap.self.facing;
    } else if (err > 1.2) {
      state.local.x += dx * 0.18;
      state.local.y += dy * 0.18;
    }
  }

  renderer.setSnapshot(snap);

  const phaseChanged = !prev || prev.phase !== snap.phase;
  const roleChanged = !prev || prev.self.role !== snap.self.role;
  if (!state.started || phaseChanged || roleChanged) {
    state.started = true;
    if (snap.phase === "prep" || snap.phase === "hunt") {
      ui.game();
    }
    if (snap.phase === "prep") {
      renderer.setMode("game");
      if (snap.self.role === "killer") {
        renderer.setMode("lobby");
        ui.setKillerWaiting(true, snap.survivorsTotal);
        input.enabled = false;
      } else {
        ui.setKillerWaiting(false, 0);
        input.enabled = true;
      }
      audio.setMode("prep");
    } else if (snap.phase === "hunt") {
      renderer.setMode("game");
      ui.setKillerWaiting(false, 0);
      input.enabled = true;
      audio.setMode(snap.self.role === "survivor" && snap.self.hidden ? "hide" : "hunt");
      if (snap.self.role === "killer") {
        ui.showIntro(state.entryName);
      }
    } else if (snap.phase === "results") {
      renderer.setMode("results");
      input.enabled = false;
    }
  } else if (snap.phase === "hunt") {
    const hidden = snap.self.hidden;
    audio.setMode(snap.self.role === "survivor" && hidden ? "hide" : "hunt");
    if (snap.self.role === "killer" && snap.intro !== null) ui.showIntro(state.entryName);
    if (snap.self.role === "survivor" && hidden) renderer.setMode("game");
  }

  if (snap.self.role === "survivor" && !snap.self.alive && !state.deadNotified) {
    state.deadNotified = true;
    input.enabled = false;
    mapOpen = false;
    ui.setMapOpen(false);
    audio.setMode("dead");
  }
  if (snap.self.hidden && mapOpen) {
    mapOpen = false;
    ui.setMapOpen(false);
  }

  if (snap.self.role === "killer" && snap.phase === "prep") {
    ui.setKillerWaiting(true, snap.survivorsTotal);
  }
  ui.updateHud(snap, state.entryName);
  if (mapOpen) renderer.drawMinimap(document.getElementById("minimap") as HTMLCanvasElement);
}

function handleSound(sound: SoundMessage) {
  audio.sound(sound.kind, {
    gain: sound.gain,
    pan: sound.pan,
    muffle: sound.muffle,
    seed: Math.random(),
  });
  renderer.addCue(sound);
  if (sound.kind === "thunder") {
    renderer.flashScreen();
    audio.settings.shake && renderer.addShake(7);
  } else if (sound.gain > 0.55) {
    audio.settings.shake && renderer.addShake(1.8 * sound.gain);
  }
  if (state.snapshot) ui.addSound(sound, state.snapshot);
}

// ------------------------------------------------------------------ input actions

function getNearestSpot(x: number, y: number, range = 100): HideSpot | null {
  return nearestSpotLabel(x, y, renderer.map.hideSpots, range) as HideSpot | null;
}

function handleUse() {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen) return;
  const role = snap.self.role;
  if (role === "survivor") {
    if (snap.phase !== "prep") return;
    if (snap.self.hidden) {
      if (!snap.self.committed) net.send({ t: "leaveHide" });
      return;
    }
    const target = chooseNearbyInteraction(
      state.local.x, state.local.y, renderer.map.hideSpots, renderer.map.doors, 105, 95,
    );
    if (target?.kind === "spot") {
      net.send({ t: "hide", spotId: target.spot.id });
      return;
    }
    if (target?.kind === "door") {
      net.send({ t: "use" });
      return;
    }
    ui.toast("Nothing here to open, and nowhere to hide.", "info");
    return;
  }
  if (role === "killer") {
    if (snap.phase !== "hunt") return;
    if (snap.search) {
      net.send({ t: "searchCancel" });
      return;
    }
    const target = chooseNearbyInteraction(
      state.local.x, state.local.y, renderer.map.hideSpots, renderer.map.doors, 100, 95,
    );
    if (target?.kind === "spot") {
      net.send({ t: "searchStart", spotId: target.spot.id });
      audio.sound("search", { gain: 0.35, pan: 0, muffle: 0.1 });
      return;
    }
    if (target?.kind === "door") net.send({ t: "use" });
  }
}

function requestHiddenAction() {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen || !snap.self.hidden || snap.self.role !== "survivor") return;
  if (snap.phase !== "hunt" || !snap.hiddenView?.action || snap.hiddenView.action.used) return;
  net.send({ t: "hiddenAction" });
}

function requestKillerCheck() {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen || snap.self.role !== "killer") return;
  if (snap.phase !== "hunt" || snap.intro !== null || snap.search) return;
  const spot = getNearestSpot(state.local.x, state.local.y, 100);
  if (!spot) return;
  const spotState = snap.spots.find((s) => s.id === spot.id);
  if (spotState?.checked) return;
  net.send({ t: "spotCheck", spotId: spot.id });
  audio.sound("check", { gain: 0.3, pan: 0, muffle: 0.1 });
}

function requestKillerThoroughSearch() {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen || snap.self.role !== "killer") return;
  if (snap.phase !== "hunt" || snap.intro !== null || snap.search) return;
  const spot = getNearestSpot(state.local.x, state.local.y, 100);
  if (!spot) return;
  net.send({ t: "searchStart", spotId: spot.id, thorough: true });
  audio.sound("search_thorough", { gain: 0.4, pan: 0, muffle: 0.1 });
}

function handleSecondary() {
  const snap = state.snapshot;
  if (!snap) return;
  if (snap.self.role === "survivor") requestHiddenAction();
  else requestKillerCheck();
}

input.onUse = handleUse;
input.onSecondary = handleSecondary;
input.onReady = () => {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen) return;
  if (snap.self.role === "killer") {
    requestKillerThoroughSearch();
    return;
  }
  if (snap.self.role === "survivor" && snap.phase === "prep" && snap.self.hidden && !snap.self.committed) {
    net.send({ t: "commit" });
  }
};
input.onHoldBreath = (holding) => {
  const snap = state.snapshot;
  if (!snap) return;
  if (snap.self.role === "survivor" && snap.self.hidden) {
    net.send({ t: "holdBreath", value: holding });
  }
};
input.onMap = () => {
  const snap = state.snapshot;
  if (!snap || snap.self.hidden || !snap.self.alive || snap.phase === "results") return;
  mapOpen = !mapOpen;
  ui.setMapOpen(mapOpen);
};
input.onPause = () => {
  if (!state.snapshot || state.snapshot.phase === "results") return;
  if (ui.isModalOpen) {
    ui.closeAllModals();
    input.enabled = true;
    audio.resume();
    return;
  }
  ui.openPause();
  input.clear();
  input.enabled = false;
};

// ------------------------------------------------------------------ prompt

function updatePrompt() {
  const snap = state.snapshot;
  if (!snap || ui.isModalOpen) {
    ui.setPrompt("");
    return;
  }
  if (snap.phase === "results") {
    ui.setPrompt("");
    return;
  }
  if (snap.self.role === "killer" && snap.phase === "prep") {
    ui.setPrompt("");
    return;
  }
  if (!snap.self.alive) {
    ui.setPrompt("");
    return;
  }
  if (snap.self.hidden) {
    ui.setPrompt("");
    return;
  }
  if (snap.self.role === "killer") {
    if (snap.intro !== null) {
      ui.setPrompt("You are inside. Find them.");
      return;
    }
    if (snap.search) {
      const pct = ` ${Math.round(snap.search.progress * 100)}%`;
      const label = snap.search.kind === "check"
        ? "Checking"
        : snap.search.kind === "thorough"
          ? "Searching deeply"
          : "Searching";
      ui.setPrompt(`${label}…${pct}`);
      return;
    }
    const target = chooseNearbyInteraction(
      state.local.x, state.local.y, renderer.map.hideSpots, renderer.map.doors, 100, 95,
    );
    if (target?.kind === "spot") {
      const checked = snap.spots.find((s) => s.id === target.spot.id)?.checked;
      ui.setPrompt(`E search · R thorough · F ${checked ? "checked" : "check"} ${target.spot.name.toLowerCase()}`);
      return;
    }
    if (target?.kind === "door") {
      const open = snap.doors.find((d) => d.id === target.door.id)?.open;
      ui.setPrompt(`E   ${open ? "close" : "open"} ${target.door.label?.toLowerCase() ?? "door"}`);
      return;
    }
    ui.setPrompt("");
    return;
  }
  const target = chooseNearbyInteraction(
    state.local.x, state.local.y, renderer.map.hideSpots, renderer.map.doors, 105, 95,
  );
  if (target?.kind === "spot") {
    ui.setPrompt(`E   hide in ${target.spot.name.toLowerCase()}`);
    return;
  }
  if (target?.kind === "door") {
    const open = snap.doors.find((d) => d.id === target.door.id)?.open;
    ui.setPrompt(`E   ${open ? "close" : "open"} ${target.door.label?.toLowerCase() ?? "door"}`);
    return;
  }
  if (snap.phase === "prep") ui.setPrompt("Find a door. Find a place to breathe.");
  else ui.setPrompt("");
}

// ------------------------------------------------------------------ loop

let lastTime = performance.now();
let stepAudioAt = 0;
let mapRefreshAt = 0;

function loop(now: number) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const snap = state.snapshot;

  if (snap) {
    const modal = ui.isModalOpen;
    const canMove = Boolean(
      !modal &&
      snap.self.alive &&
      !snap.self.hidden &&
      !snap.search &&
      ((snap.self.role === "survivor" && snap.phase === "prep") ||
        (snap.self.role === "killer" && snap.phase === "hunt" && snap.intro === null)),
    );
    let dx = 0;
    let dy = 0;
    let sprint = false;
    let listen = false;
    if (canMove) {
      const m = input.move;
      dx = m.x;
      dy = m.y;
      sprint = input.sprint;
      listen = snap.self.role === "killer" && input.listen;
      if (devWalkEnabled && state.devWalk) {
        const tx = state.devWalk.x - state.local.x;
        const ty = state.devWalk.y - state.local.y;
        const d = Math.hypot(tx, ty);
        if (d < 16) {
          const w = state.devWalk;
          state.devWalk = null;
          dx = 0;
          dy = 0;
          if (w.hideAfter && !w.hideDone) {
            w.hideDone = true;
            const spot = getNearestSpot(state.local.x, state.local.y, 120);
            if (spot) {
              net.send({ t: "hide", spotId: spot.id });
              setTimeout(() => net.send({ t: "commit" }), 450);
            }
          }
        } else {
          dx = tx / d;
          dy = ty / d;
          sprint = d > 150;
        }
      }
      if (Math.hypot(dx, dy) > 0.02) {
        state.local.facing = Math.atan2(dy, dx);
      }
      state.localMoving = Math.hypot(dx, dy) > 0.05;
      state.localSprinting = sprint && state.localMoving;
      if (state.localMoving) {
        const speedBase = snap.self.role === "killer" ? KILLER_SPEED : SURVIVOR_SPEED;
        const speedSprint = snap.self.role === "killer" ? KILLER_SPRINT : SURVIVOR_SPRINT;
        let speed = state.localSprinting ? speedSprint : speedBase;
        if (listen) speed *= KILLER_LISTEN_MULT;
        const len = Math.hypot(dx, dy) || 1;
        const openDoors = new Set(snap.doors.filter((d) => d.open).map((d) => d.id));
        renderer.geometry.moveCircle(
          state.local,
          (dx / len) * speed * dt,
          (dy / len) * speed * dt,
          PLAYER_R,
          renderer.geometry.closedDoorSolids(openDoors),
        );
      }
      const interval = state.localSprinting ? 280 : 410;
      if (state.localMoving && now - lastStepAt > interval) {
        lastStepAt = now;
        const surface = renderer.geometry.roomAt(state.local.x, state.local.y)?.surface ?? "wood";
        audio.ownFootstep(surface, state.localSprinting);
      }
    } else {
      state.localMoving = false;
      state.localSprinting = false;
      if (snap.self.hidden && snap.hiddenView?.killer) {
        audio.heartbeat(Math.max(0.12, snap.hiddenView.killer.intensity));
      } else if (snap.self.hidden) {
        audio.heartbeat(0.14);
      }
    }

    // send input at 30Hz
    if (now - lastInputAt > 32) {
      lastInputAt = now;
      net.input(dx, dy, sprint, listen, Math.floor(now));
    }

    renderer.local = state.local;
    renderer.localMoving = state.localMoving;
    renderer.localSprinting = state.localSprinting;
    if (mapOpen && now - mapRefreshAt > 180) {
      mapRefreshAt = now;
      renderer.drawMinimap(document.getElementById("minimap") as HTMLCanvasElement);
    }
    updatePrompt();
  } else {
    state.localMoving = false;
    state.localSprinting = false;
    ui.setPrompt("");
  }

  renderer.render(now, dt);
  if (devMode) drawDev();
  requestAnimationFrame(loop);
}

function drawDev() {
  // no visual debug overlay; hook only
  void stepAudioAt;
}

// ------------------------------------------------------------------ leaving / dev

function leaveToMenu() {
  net.leave();
  state.snapshot = null;
  state.room = null;
  state.role = null;
  state.started = false;
  state.results = null;
  state.devWalk = null;
  mapOpen = false;
  input.enabled = false;
  input.clear();
  ui.menu();
  renderer.setMode("menu");
  audio.setMode("menu");
}

// network reconnect bookkeeping
window.addEventListener("online", () => audio.resume());

// Remove loading once the menu has been painted
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    ui.finishLoading();
    // A reload in the same tab is a temporary disconnection. Resume the seat
    // before showing the menu, if the server still holds it.
    if (net.hasToken) {
      ui.setLoadingText("Returning to the house…");
      net.resume(state.name || "Guest");
    }
  });
});

requestAnimationFrame(loop);

// ------------------------------------------------------------------ dev harness

if (devMode) {
  const w = window as unknown as {
    __hush?: {
      state: AppState;
      net: Net;
      ui: UI;
      renderer: Renderer;
      audio: AudioEngine;
      walkTo: (x: number, y: number) => void;
      autoHide: () => void;
      showFakeResults: () => void;
    };
  };
  w.__hush = {
    state,
    net,
    ui,
    renderer,
    audio,
    walkTo: (x: number, y: number) => {
      state.devWalk = { x, y };
    },
    autoHide: () => {
      const snap = state.snapshot;
      if (!snap) return;
      const preferred = [...renderer.map.hideSpots]
        .sort((a, b) => dist2(a.ax, a.ay, state.local.x, state.local.y) - dist2(b.ax, b.ay, state.local.x, state.local.y))[0];
      state.devWalk = { x: preferred.ax, y: preferred.ay, hideAfter: true };
    },
    showFakeResults: () => {
      const now = 122;
      const result: ResultsMessage = {
        t: "results",
        winner: "survivors",
        reason: "Dawn. The survivors outlast the house.",
        duration: now,
        survivors: [
          { id: "a", name: "Mara", alive: true, survivedSeconds: now, spotName: "Linen Cupboard", searchesEvaded: 2, noise: 1, isBot: false, palette: 0 },
          { id: "b", name: "Jonah", alive: false, survivedSeconds: 74, spotName: "Under the Guest Bed", searchesEvaded: 1, noise: 3, isBot: true, palette: 1 },
          { id: "c", name: "Iris", alive: true, survivedSeconds: now, spotName: "Garden Wardrobe", searchesEvaded: 0, noise: 0, isBot: true, palette: 2 },
          { id: "d", name: "Vale", alive: false, survivedSeconds: 43, spotName: "Laundry Cupboard", searchesEvaded: 0, noise: 2, isBot: true, palette: 3 },
        ],
        killer: { id: "k", name: "Rook", isBot: true, found: 2, searches: 14, distractions: 9 },
        events: 11,
      };
      ui.showResults(result, state.room);
    },
  };
}

void BREATH_MAX;
void COMPOSURE_MAX;
void STAMINA_DRAIN;
void STAMINA_REGEN;
void net;
