import { PALETTES } from "../shared/map.ts";
import { getMap, MAP_LIST } from "../shared/maps.ts";
import { SEARCH_RECOVERY_SECONDS } from "../shared/protocol.ts";
import type { Accessory, ResultsMessage, RoomView, Snapshot, SoundMessage } from "../shared/protocol.ts";
import type { HideSpot, Role } from "../shared/types.ts";
import type { AudioEngine, AudioSettings } from "./audio.ts";
import type { Renderer } from "./renderer.ts";

export interface UIHooks {
  onSolo: () => void;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onPractice: (role: Role, mapId: string) => void;
  onStart: () => void;
  onSelectMap: (mapId: string) => void;
  onLobbyReady: (ready: boolean) => void;
  onPalette: (index: number) => void;
  onAccessory: (accessory: Accessory) => void;
  onAddBot: () => void;
  onRemoveBot: () => void;
  onLeave: () => void;
  onRematch: () => void;
  onResultsLobby: () => void;
  onResume: () => void;
  onOpenMap: () => void;
  onHiddenAction: () => void;
  onVisualSettings: (settings: AudioSettings) => void;
  onName: (name: string) => void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

export class UI {
  private renderer: Renderer;
  private audio: AudioEngine;
  private hooks: UIHooks;
  private screens = ["screen-menu", "screen-practice", "screen-lobby", "screen-results"];
  private modals: string[] = [];
  private mapOpen = false;
  private soundLog: { id: number; el: HTMLElement; at: number }[] = [];
  private lastPrompt = "";
  private currentRoom: RoomView | null = null;
  private selectedPalette = 0;
  private selectedAccessory: Accessory = "none";
  private previewTimer = 0;
  private toastTimers = new Set<number>();
  private killerWaiting = false;
  settings: AudioSettings;
  name: string;
  currentPalette = 0;
  currentAccessory: Accessory = "none";

  constructor(renderer: Renderer, audio: AudioEngine, hooks: UIHooks) {
    this.renderer = renderer;
    this.audio = audio;
    this.hooks = hooks;
    this.settings = audio.settings;
    this.name = localStorage.getItem("hush.name") ?? "";
    this.bind();
    this.restoreSettings();
    $("name-input").setAttribute("value", this.name);
    ($("name-input") as HTMLInputElement).value = this.name;
    this.show("screen-menu");
    this.generatePalettes();
    this.fillMapSelect("practice-map", "random");
    this.updateAttribution();
  }

  // ------------------------------------------------------------------ binding

  private bind() {
    $("btn-solo").addEventListener("click", () => {
      this.audio.ensure();
      this.hooks.onSolo();
    });
    $("btn-create").addEventListener("click", () => {
      this.audio.ensure();
      this.hooks.onCreate();
    });
    $("btn-join").addEventListener("click", () => {
      this.audio.ensure();
      this.openModal("modal-join");
      ($("code-input") as HTMLInputElement).value = "";
      $("join-error").textContent = "";
      setTimeout(() => ($("code-input") as HTMLInputElement).focus(), 40);
    });
    $("btn-join-confirm").addEventListener("click", () => this.submitJoin());
    $("code-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.submitJoin();
      e.stopPropagation();
    });
    $("btn-how").addEventListener("click", () => this.openModal("modal-how"));
    $("btn-settings").addEventListener("click", () => this.openModal("modal-settings"));
    $("btn-report").addEventListener("click", () => this.openReport());
    $("btn-lobby-report").addEventListener("click", () => this.openReport());
    $("btn-pause-report").addEventListener("click", () => this.openReport());
    $("report-form").addEventListener("submit", (e) => {
      e.preventDefault();
      void this.submitReport();
    });
    $("btn-report-another").addEventListener("click", () => this.resetReportForm(true));
    const practiceMap = () => ($("practice-map") as HTMLSelectElement)?.value ?? "residence";
    $("practice-survivor").addEventListener("click", () => this.hooks.onPractice("survivor", practiceMap()));
    $("practice-killer").addEventListener("click", () => this.hooks.onPractice("killer", practiceMap()));
    $("practice-begin-survivor").addEventListener("click", () => this.hooks.onPractice("survivor", practiceMap()));
    $("practice-begin-killer").addEventListener("click", () => this.hooks.onPractice("killer", practiceMap()));
    $("lobby-map").addEventListener("change", (e) => {
      this.hooks.onSelectMap((e.target as HTMLSelectElement).value);
    });

    $("btn-lobby-ready").addEventListener("click", () => {
      const you = this.currentRoom?.players.find((p) => p.id === this.currentRoom?.you);
      this.hooks.onLobbyReady(!you?.ready);
    });
    $("btn-start").addEventListener("click", () => this.hooks.onStart());
    $("btn-add-bot").addEventListener("click", () => this.hooks.onAddBot());
    $("btn-remove-bot").addEventListener("click", () => this.hooks.onRemoveBot());
    $("btn-lobby-leave").addEventListener("click", () => this.hooks.onLeave());
    $("room-code").addEventListener("click", async () => {
      if (!this.currentRoom) return;
      try {
        await navigator.clipboard.writeText(this.currentRoom.code);
        $("copy-status").textContent = "Copied";
      } catch {
        $("copy-status").textContent = this.currentRoom.code;
      }
    });
    $("btn-pause").addEventListener("click", () => this.openPause());
    $("btn-resume").addEventListener("click", () => this.closePause());
    $("btn-pause-how").addEventListener("click", () => this.openModal("modal-how"));
    $("btn-pause-settings").addEventListener("click", () => this.openModal("modal-settings"));
    $("btn-pause-leave").addEventListener("click", () => {
      this.closeAllModals();
      this.hooks.onLeave();
    });
    $("btn-map").addEventListener("click", () => this.hooks.onOpenMap());
    $("btn-rematch").addEventListener("click", () => this.hooks.onRematch());
    $("btn-results-lobby").addEventListener("click", () => this.hooks.onResultsLobby());
    $("btn-results-leave").addEventListener("click", () => this.hooks.onLeave());
    $("hide-action").addEventListener("click", () => this.hooks.onHiddenAction());

    for (const el of document.querySelectorAll<HTMLElement>("[data-close]")) {
      el.addEventListener("click", () => {
        const id = el.dataset.close;
        if (id) this.closeModal(id);
      });
    }
    for (const modal of document.querySelectorAll<HTMLElement>(".modal")) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) this.closeModal(modal.id);
      });
    }
    $("name-input").addEventListener("input", (e) => {
      this.name = (e.target as HTMLInputElement).value.trim().slice(0, 20);
      localStorage.setItem("hush.name", this.name);
      this.hooks.onName(this.name);
    });

    // Settings
    const bindRange = (id: string, key: "master" | "ambience" | "effects") => {
      const el = $(id) as HTMLInputElement;
      el.addEventListener("input", () => {
        this.audio.setSettings({ [key]: Number(el.value) } as Partial<AudioSettings>);
        this.settings = this.audio.settings;
      });
    };
    bindRange("set-master", "master");
    bindRange("set-ambience", "ambience");
    bindRange("set-effects", "effects");
    const bindToggle = (id: string, key: "shake" | "captions" | "grain" | "shader") => {
      const el = $(id) as HTMLInputElement;
      el.addEventListener("change", () => {
        this.audio.setSettings({ [key]: el.checked } as Partial<AudioSettings>);
        this.settings = this.audio.settings;
        this.hooks.onVisualSettings(this.settings);
      });
    };
    bindToggle("set-shake", "shake");
    bindToggle("set-captions", "captions");
    bindToggle("set-grain", "grain");
    bindToggle("set-shader", "shader");
    for (const el of document.querySelectorAll<HTMLElement>("[data-test-sound]")) {
      el.addEventListener("click", () => {
        this.audio.preview(el.dataset.testSound ?? "glass");
        el.classList.add("playing");
        window.setTimeout(() => el.classList.remove("playing"), 500);
      });
    }
  }

  private submitJoin() {
    const code = ($("code-input") as HTMLInputElement).value.trim().toUpperCase();
    if (code.length < 4) {
      $("join-error").textContent = "A house code is four letters.";
      return;
    }
    $("join-error").textContent = "";
    this.closeModal("modal-join");
    this.audio.ensure();
    this.hooks.onJoin(code);
  }

  private openReport() {
    this.openModal("modal-report");
    this.resetReportForm(false);
    window.setTimeout(() => ($("report-title") as HTMLInputElement).focus(), 40);
  }

  private resetReportForm(focus = false) {
    const form = $("report-form") as HTMLFormElement;
    form.reset();
    form.classList.remove("is-hidden");
    $("report-success").classList.add("is-hidden");
    $("report-error").textContent = "";
    if (focus) window.setTimeout(() => ($("report-title") as HTMLInputElement).focus(), 40);
  }

  private readReportFile(file: File): Promise<{ name: string; type: string; data: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({
        name: file.name,
        type: file.type || "application/octet-stream",
        data: String(reader.result),
      });
      reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
      reader.readAsDataURL(file);
    });
  }

  private async submitReport() {
    const title = ($("report-title") as HTMLInputElement).value.trim();
    const description = ($("report-description") as HTMLTextAreaElement).value.trim();
    const kind = ($("report-kind") as HTMLSelectElement).value === "feature" ? "feature" : "bug";
    const files = Array.from(($("report-files") as HTMLInputElement).files ?? []);
    const error = $("report-error");
    const submit = $("btn-report-submit") as HTMLButtonElement;
    const label = submit.querySelector("strong");

    if (!title) {
      error.textContent = "Give the report a subject.";
      ($("report-title") as HTMLInputElement).focus();
      return;
    }
    if (!description) {
      error.textContent = "Describe what happened.";
      ($("report-description") as HTMLTextAreaElement).focus();
      return;
    }
    if (files.length > 4) {
      error.textContent = "Attach at most 4 files.";
      return;
    }
    if (files.some((file) => file.size > 10 * 1024 * 1024)) {
      error.textContent = "Each attachment must be 10 MB or smaller.";
      return;
    }

    error.textContent = "";
    submit.disabled = true;
    const oldLabel = label?.textContent ?? "Send report";
    if (label) label.textContent = "Sending…";
    try {
      const attachments = await Promise.all(files.map((file) => this.readReportFile(file)));
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, title, description, attachments }),
      });
      const data = await response.json() as {
        ok?: boolean; url?: string; error?: string; warning?: string;
      };
      if (!response.ok || !data.ok || !data.url) {
        throw new Error(data.error || "The report could not be sent.");
      }
      ($("report-form") as HTMLFormElement).classList.add("is-hidden");
      $("report-success").classList.remove("is-hidden");
      if (data.warning) this.toast(data.warning, "warning");
      else this.toast("Report sent to GitHub.", "good");
    } catch (err) {
      error.textContent = err instanceof Error ? err.message : "The report could not be sent.";
    } finally {
      submit.disabled = false;
      if (label) label.textContent = oldLabel;
    }
  }

  private restoreSettings() {
    const s = this.audio.settings;
    ($("set-master") as HTMLInputElement).value = String(s.master);
    ($("set-ambience") as HTMLInputElement).value = String(s.ambience);
    ($("set-effects") as HTMLInputElement).value = String(s.effects);
    ($("set-shake") as HTMLInputElement).checked = s.shake;
    ($("set-captions") as HTMLInputElement).checked = s.captions;
    ($("set-grain") as HTMLInputElement).checked = s.grain;
    ($("set-shader") as HTMLInputElement).checked = s.shader;
    this.hooks.onVisualSettings(s);
  }

  private updateAttribution() {
    const grain = document.querySelector<HTMLElement>(".grain");
    if (grain) grain.classList.toggle("off", !this.settings.grain || this.renderer.shaderActive);
  }

  // ------------------------------------------------------------------ screens

  private show(id: string) {
    for (const s of this.screens) {
      const el = document.getElementById(s);
      if (el) el.classList.toggle("is-hidden", s !== id);
    }
    this.hideHud();
    this.closeAllModals();
  }

  menu() {
    this.show("screen-menu");
    this.renderer.setMode("menu");
    this.closeAllModals();
    $("loading").classList.add("done");
    this.currentRoom = null;
    this.killerWaiting = false;
    this.mapOpen = false;
    $("map-wrap").classList.add("is-hidden");
  }

  practiceSetup() {
    this.show("screen-practice");
    // Enter Alone is a random location by default. The selector still lets a
    // player choose a specific map for rehearsal.
    this.fillMapSelect("practice-map", "random");
    this.renderer.setMode("menu");
    $("loading").classList.add("done");
  }

  lobby(room: RoomView) {
    this.currentRoom = room;
    this.renderer.setMap(getMap(room.mapId));
    this.renderer.setMode("lobby");
    this.hideHud();
    this.closeAllModals();
    this.show("screen-lobby");
    this.renderLobby(room);
    $("loading").classList.add("done");
  }

  game() {
    for (const id of this.screens) document.getElementById(id)?.classList.add("is-hidden");
    this.closeAllModals();
    $("hud").classList.remove("is-hidden");
    this.renderer.setMode("game");
    $("loading").classList.add("done");
  }

  private hideHud() {
    $("hud").classList.add("is-hidden");
    $("map-wrap").classList.add("is-hidden");
  }

  setKillerWaiting(on: boolean, count: number) {
    this.killerWaiting = on;
    const card = $("intro-card");
    if (on) {
      card.classList.remove("is-hidden");
      card.querySelector<HTMLElement>(".eyebrow")!.textContent = "THE KILLER";
      card.querySelector<HTMLElement>("h2")!.textContent = "The house is waiting.";
      card.querySelector<HTMLElement>("p:last-child")!.textContent =
        `${count} ${count === 1 ? "soul is" : "souls are"} choosing where to breathe.`;
      $("hud-phase").textContent = "THE HOUSE IS WAITING";
      $("hud-hint").classList.remove("visible");
      $("hud-bottom").style.visibility = "hidden";
      $("hud-room").textContent = "";
    } else {
      card.classList.add("is-hidden");
      $("hud-bottom").style.visibility = "";
    }
  }

  showIntro(entryName: string) {
    const card = $("intro-card");
    card.classList.remove("is-hidden");
    const where = entryName && entryName !== "The house is waiting." ? entryName.toLowerCase() : "a door that was already unlocked";
    card.querySelector<HTMLElement>(".eyebrow")!.textContent = "THE KILLER";
    card.querySelector<HTMLElement>("h2")!.textContent = `You enter through ${where}.`;
    card.querySelector<HTMLElement>("p:last-child")!.textContent = "Find them before dawn. The house will not help you.";
  }

  hideIntro() {
    $("intro-card").classList.add("is-hidden");
  }

  // ------------------------------------------------------------------ lobby render

  private fillMapSelect(id: string, selected: string) {
    const select = $(id) as HTMLSelectElement;
    if (!select.options.length) {
      const options = MAP_LIST.map((map) => {
        const option = document.createElement("option");
        option.value = map.id;
        option.textContent = `${map.name} · ${map.size}`;
        return option;
      });
      if (id === "practice-map") {
        const random = document.createElement("option");
        random.value = "random";
        random.textContent = "Random location";
        options.unshift(random);
      }
      select.replaceChildren(...options);
    }
    select.value = selected;
  }

  private generatePalettes() {
    const holder = $("palettes");
    holder.replaceChildren();
    PALETTES.forEach((p, i) => {
      const b = document.createElement("button");
      b.className = "palette-swatch";
      b.style.setProperty("--c1", p.coat);
      b.style.setProperty("--c2", p.accent);
      b.title = p.name;
      b.setAttribute("aria-label", p.name);
      b.addEventListener("click", () => this.hooks.onPalette(i));
      holder.appendChild(b);
    });
    for (const el of document.querySelectorAll<HTMLElement>("[data-accessory]")) {
      el.addEventListener("click", () => this.hooks.onAccessory(el.dataset.accessory as Accessory));
    }
  }

  private renderLobby(room: RoomView) {
    const lobbyScreen = document.getElementById("screen-lobby");
    if (lobbyScreen) lobbyScreen.scrollTop = 0;
    $("room-code").textContent = room.code;
    $("copy-status").textContent = "Click to copy";
    $("lobby-count").textContent = `${room.players.length} / ${room.maxPlayers}`;
    $("preview-name").textContent = room.players.find((p) => p.id === room.you)?.name ?? (this.name || "Guest");

    const players = $("lobby-players");
    players.replaceChildren();
    const slots = room.maxPlayers;
    for (let i = 0; i < slots; i++) {
      const p = room.players[i];
      const card = document.createElement("div");
      card.className = "player-card";
      if (!p) {
        card.classList.add("empty");
        const num = document.createElement("div");
        num.className = "player-avatar";
        num.textContent = String(i + 1);
        card.append(num);
        const info = document.createElement("div");
        info.className = "player-info";
        info.innerHTML = `<div class="player-name">An empty chair</div><div class="player-meta">Waiting</div>`;
        card.append(info);
        const state = document.createElement("div");
        state.className = "player-state";
        state.textContent = "—";
        card.append(state);
        players.appendChild(card);
        continue;
      }
      if (p.id === room.you) card.classList.add("you");
      const pal = PALETTES[p.palette % PALETTES.length];
      const av = document.createElement("div");
      av.className = "player-avatar";
      av.style.background = `radial-gradient(circle at 35% 30%, ${pal.skin}, ${pal.coat})`;
      av.textContent = p.name.slice(0, 1).toUpperCase();
      const info = document.createElement("div");
      info.className = "player-info";
      const name = document.createElement("div");
      name.className = "player-name";
      name.textContent = p.name;
      if (p.id === room.you) {
        const em = document.createElement("em");
        em.textContent = "YOU";
        name.appendChild(em);
      }
      if (p.isBot) {
        const em = document.createElement("em");
        em.textContent = "BOT";
        name.appendChild(em);
      }
      const meta = document.createElement("div");
      meta.className = "player-meta";
      meta.textContent = !p.connected ? "disconnected" : "role undecided";
      info.append(name, meta);
      const state = document.createElement("div");
      state.className = "player-state";
      const ready = document.createElement("span");
      ready.className = `player-ready${p.ready || p.isBot ? " on" : ""}`;
      ready.textContent = p.ready || p.isBot ? "Ready" : "Not Ready";
      state.append(ready);
      card.append(av, info, state);
      players.appendChild(card);
    }

    const you = room.players.find((p) => p.id === room.you);
    this.selectedPalette = you?.palette ?? 0;
    this.selectedAccessory = you?.accessory ?? "none";
    this.currentPalette = this.selectedPalette;
    this.currentAccessory = this.selectedAccessory;
    document.querySelectorAll<HTMLElement>(".palette-swatch").forEach((el, i) => {
      el.classList.toggle("active", i === this.selectedPalette);
    });
    for (const el of document.querySelectorAll<HTMLElement>("[data-accessory]")) {
      el.classList.toggle("active", el.dataset.accessory === this.selectedAccessory);
    }
    const preview = $("preview") as HTMLCanvasElement;
    this.renderer.drawPreview(preview, this.selectedPalette, this.selectedAccessory);

    const isHost = room.hostId === room.you;
    const selectedMap = getMap(room.mapId);
    this.renderer.setMap(selectedMap);
    const mapSelect = $("lobby-map") as HTMLSelectElement;
    if (mapSelect.options.length !== MAP_LIST.length) {
      mapSelect.replaceChildren(...MAP_LIST.map((m) => {
        const option = document.createElement("option");
        option.value = m.id;
        option.textContent = `${m.name} · ${m.size}`;
        return option;
      }));
    }
    mapSelect.value = selectedMap.id;
    mapSelect.disabled = !isHost;
    $("lobby-map-name").textContent = selectedMap.name;
    $("lobby-map-blurb").textContent = selectedMap.description;
    $("lobby-map-time").textContent =
      `${selectedMap.rooms.length} rooms · ${formatTime(selectedMap.timings.prepSeconds)} to hide · ${formatTime(selectedMap.timings.huntSeconds)} to hunt`;
    $("lobby-map-size").textContent = selectedMap.size.toUpperCase();

    const start = $("btn-start") as HTMLButtonElement;
    start.disabled = !room.canStart || !isHost;
    start.textContent = isHost ? "Begin the Match" : "Waiting for the Host";
    ($("btn-add-bot") as HTMLButtonElement).disabled = !isHost || room.players.length >= room.maxPlayers;
    ($("btn-remove-bot") as HTMLButtonElement).disabled = !isHost || !room.players.some((p) => p.isBot);
    const readyButton = $("btn-lobby-ready") as HTMLButtonElement;
    readyButton.textContent = you?.ready ? "Ready — Waiting" : "Not Ready";
    readyButton.title = you?.ready ? "Mark yourself not ready" : "Mark yourself ready";
    readyButton.setAttribute("aria-pressed", String(Boolean(you?.ready)));
    readyButton.classList.toggle("primary", Boolean(you?.ready));
    $("lobby-status").textContent = !isHost
      ? "The host chooses when the house closes."
      : room.players.length < 2
        ? "Add a bot or invite someone before beginning."
        : room.players.every((p) => p.ready || p.isBot)
          ? "Everyone is ready. Open the door."
          : "You can begin whenever you like. The ready flags are a promise, not a lock.";
  }

  // ------------------------------------------------------------------ game HUD

  setPrompt(text: string) {
    const el = $("hud-hint");
    if (!text) {
      el.classList.remove("visible");
      el.textContent = "";
      this.lastPrompt = "";
      return;
    }
    if (text !== this.lastPrompt) {
      el.textContent = text;
      el.classList.add("visible");
      this.lastPrompt = text;
    }
  }

  updateHud(snap: Snapshot, entryName: string) {
    if (snap.phase === "results") return;
    const self = snap.self;
    const hidden = Boolean(snap.hiddenView);
    const dead = !self.alive;
    const killer = self.role === "killer";
    this.killerWaiting = killer && snap.phase === "prep";

    const phaseLabel = this.killerWaiting
      ? "THE HOUSE IS WAITING"
      : snap.phase === "prep"
        ? "PREPARATION"
        : "THE HUNT";
    $("hud-phase").textContent = phaseLabel;
    $("hud-timer").textContent = formatTime(snap.timeLeft);
    $("hud-timer").classList.toggle("urgent", snap.timeLeft < 30 && snap.phase !== "prep");
    const roleChip = $("hud-role");
    roleChip.textContent = killer ? "THE KILLER" : "SURVIVOR";
    roleChip.classList.toggle("killer", killer);
    $("hud-remaining").textContent = dead
      ? "witness"
      : killer
        ? `${snap.survivorsLeft} still breathing`
        : snap.phase === "prep"
          ? `${snap.survivorsTotal} survivors`
          : "";

    if (this.killerWaiting) {
      $("hud-room").textContent = "";
      $("hud-bottom").style.visibility = "hidden";
      $("map-wrap").classList.add("is-hidden");
      this.setVisibility("hide-ui", false);
      this.setVisibility("spectator", false);
      return;
    }
    $("hud-bottom").style.visibility = "";

    const room = self.roomId ? this.renderer.map.rooms.find((r) => r.id === self.roomId) : null;
    $("hud-room").textContent = hidden ? "" : room?.name ?? "";
    this.setVisibility("trust-meter", killer && self.listen && snap.phase === "hunt");

    // Normal HUD visibility
    const hideui = $("hide-ui");
    hideui.classList.toggle("is-hidden", !hidden);
    $("hud-bottom").style.visibility = hidden || dead ? "hidden" : "";
    $("hud-room").style.visibility = hidden || dead ? "hidden" : "";
    $("hud-remaining").style.visibility = dead ? "hidden" : "";
    $("btn-map").style.visibility = hidden || dead ? "hidden" : "";
    this.setVisibility("spectator", dead);
    if (dead) {
      $("hud-hint").classList.remove("visible");
      $("spectator-detail").textContent = "The others are still in the house. You can only watch the dark.";
      this.mapOpen = false;
      $("map-wrap").classList.add("is-hidden");
    }

    if (!dead) {
      $("hud-bottom").querySelector<HTMLElement>("#vital-stamina")!.classList.toggle("is-hidden", hidden);
      const breath = $("vital-breath");
      const nerve = $("vital-nerve");
      const stamina = $("vital-stamina");
      const isSurvivor = !killer;
      breath.classList.toggle("is-hidden", !isSurvivor || hidden);
      nerve.classList.toggle("is-hidden", !isSurvivor || hidden);
      stamina.classList.toggle("is-hidden", isSurvivor && hidden);
      setBar($("vital-breath"), self.breath / 100);
      setBar($("vital-nerve"), self.composure / 100);
      setBar($("vital-stamina"), self.stamina / 100);
      $("vital-breath").classList.toggle("low", self.breath < 26);
      $("vital-nerve").classList.toggle("low", self.composure < 28);
    }

    if (hidden && snap.hiddenView) {
      this.renderHide(snap);
    }

    if (snap.intro !== null) {
      this.showIntro(entryName);
    } else {
      this.hideIntro();
    }
    $("controls-hint").innerHTML = killer
      ? snap.self.listen
        ? "<b>LISTENING</b> · release <b>Q</b> to move at speed"
        : "<b>WASD</b> move · <b>SHIFT</b> sprint · <b>E</b> search / open · <b>R</b> thorough · <b>F</b> check · <b>Q</b> listen · <b>M</b> map"
      : snap.phase === "prep"
        ? "<b>WASD</b> move · <b>SHIFT</b> sprint · <b>E</b> hide / open · <b>R</b> lock in"
        : "<b>SPACE</b> hold your breath · <b>F</b> decoy";
    if (this.mapOpen && !hidden && !dead) {
      this.renderer.drawMinimap($("minimap") as HTMLCanvasElement);
    }
    if (snap.intro === null && !hidden) this.setVisibility("intro-card", false);
    if (hidden && this.mapOpen) {
      this.mapOpen = false;
      $("map-wrap").classList.add("is-hidden");
    }
  }

  private renderHide(snap: Snapshot) {
    const hv = snap.hiddenView!;
    $("hide-spot").textContent = hv.spotName;
    $("hide-sense").textContent = hv.sense;
    setBar($("hide-breath"), snap.self.breath / 100);
    setBar($("hide-nerve"), snap.self.composure / 100);
    const probed = Boolean(snap.search?.beingSearched);
    const checking = snap.search?.kind === "check";
    const thorough = snap.search?.kind === "thorough";
    const recovery = hv.recoverySeconds;
    this.setVisibility("hide-recovery", recovery > 0 && !probed);
    if (recovery > 0) {
      $("hide-recovery-copy").innerHTML = snap.self.holdingBreath
        ? "Release <kbd>SPACE</kbd> to breathe."
        : "Breathe. Lungs refilling.";
      $("hide-recovery-left").textContent = `${recovery.toFixed(1)}s`;
      ($("hide-recovery-fill") as HTMLElement).style.width =
        `${Math.max(0, Math.min(1, 1 - recovery / SEARCH_RECOVERY_SECONDS)) * 100}%`;
    }
    const searchBox = $("hide-search");
    searchBox.classList.toggle("checking", checking);
    searchBox.classList.toggle("thorough", thorough);
    this.setVisibility("hide-search", probed);
    if (probed && snap.search) {
      ($("hide-search-fill") as HTMLElement).style.width = `${Math.round(snap.search.progress * 100)}%`;
      $("hide-search-title").textContent = checking
        ? "HE IS CHECKING"
        : thorough
          ? "HE IS TAKING IT APART"
          : "HE IS SEARCHING";
      $("hide-search-copy").textContent = checking
        ? "Hold your breath. Give him nothing."
        : thorough
          ? "Hold your breath. He will not stop at the surface."
          : "Hold your breath. Do not let go.";
    }
    const prompt = $("hide-prompt");
    const prepUncommitted = snap.phase === "prep" && !snap.self.committed;
    if (probed) {
      prompt.textContent = "HOLD YOUR BREATH";
    } else if (recovery > 0 && snap.self.holdingBreath) {
      prompt.textContent = "HOLDING · release Space to recover";
    } else if (snap.self.holdingBreath) {
      prompt.textContent = "HOLDING · release Space to breathe";
    } else if (prepUncommitted) {
      prompt.textContent = "R · lock in   ·   E · leave";
    } else {
      prompt.textContent = "SPACE · hold your breath";
    }
    const action = hv.action;
    const actionButton = $("hide-action") as HTMLButtonElement;
    if (action && !probed) {
      const canUse = !action.used && snap.self.breath >= action.cost;
      actionButton.classList.remove("is-hidden");
      actionButton.classList.toggle("spent", action.used);
      actionButton.disabled = !canUse;
      $("hide-action-label").textContent = action.label;
      $("hide-action-note").textContent = action.used
        ? "SPENT · ONE USE"
        : canUse
          ? `F · ONE USE · ${action.cost} BREATH`
          : `NEED ${action.cost} BREATH`;
    } else {
      actionButton.classList.add("is-hidden");
      actionButton.disabled = true;
    }
    const hide = $("hide-ui");
    hide.classList.toggle("danger", Boolean(hv.killer && hv.killer.intensity > 0.55));
    const hiddenHud = $("hud-hint");
    hiddenHud.classList.remove("visible");
  }

  setMapOpen(open: boolean) {
    this.mapOpen = open;
    $("map-wrap").classList.toggle("is-hidden", !open);
    if (open) {
      this.renderer.drawMinimap($("minimap") as HTMLCanvasElement);
    }
  }

  get isMapOpen() {
    return this.mapOpen;
  }

  addSound(sound: SoundMessage, snap: Snapshot | null) {
    if (!this.settings.captions || !snap) return;
    if (snap.phase !== "hunt") return;
    if (snap.self.role === "killer" && sound.gain < 0.06) return;
    const role = snap.self.role;
    const hidden = snap.self.hidden;
    const room = sound.roomId !== "outside"
      ? this.renderer.map.rooms.find((r) => r.id === sound.roomId)?.name
      : "outside";
    let where = "";
    if (role === "killer") where = room ?? "";
    else if (!hidden) where = room ?? "";
    else where = sound.gain > 0.42 ? "close by" : sound.gain > 0.2 ? "nearby" : "somewhere";
    const item = document.createElement("div");
    item.className = "soundlog-item";
    if (sound.gain > 0.55) item.classList.add("heard");
    const when = document.createElement("span");
    when.className = "when";
    when.textContent = formatTime(Math.max(0, snap.timeLeft));
    const label = document.createElement("span");
    label.textContent = `${sound.label}${where ? " · " : ""}`;
    const place = document.createElement("span");
    place.className = "place";
    place.textContent = where;
    item.append(when, label, place);
    const log = $("hud-soundlog");
    log.appendChild(item);
    while (log.children.length > 5) log.removeChild(log.firstElementChild!);
    const rec = { id: sound.id, el: item, at: performance.now() };
    this.soundLog.push(rec);
    window.setTimeout(() => {
      item.style.transition = "opacity 0.6s";
      item.style.opacity = "0";
      window.setTimeout(() => item.remove(), 650);
      this.soundLog = this.soundLog.filter((s) => s !== rec);
    }, 9000);
  }

  clearSoundLog() {
    $("hud-soundlog").replaceChildren();
    this.soundLog = [];
  }

  // ------------------------------------------------------------------ results

  showResults(results: ResultsMessage, room: RoomView | null) {
    this.show("screen-results");
    this.renderer.setMode("lobby");
    this.hideHud();
    const survivorsWin = results.winner === "survivors";
    $("results-kicker").textContent = survivorsWin ? "DAWN BREAKS" : "THE HOUSE FALLS QUIET";
    $("results-title").textContent = survivorsWin ? "Dawn." : "The house keeps them.";
    $("results-reason").textContent = results.reason;
    $("results-duration").textContent = formatTime(results.duration);
    $("results-killer").textContent = results.killer.name;
    $("results-found").textContent = String(results.killer.found);
    $("results-searches").textContent = String(results.killer.searches);
    $("results-disturbances").textContent = String(results.events);

    const holder = $("results-survivors");
    holder.replaceChildren();
    for (const s of results.survivors) {
      const row = document.createElement("div");
      row.className = "result-row";
      if (!s.alive) row.classList.add("dead");
      const av = document.createElement("div");
      av.className = "result-avatar";
      const pal = PALETTES[s.palette % PALETTES.length];
      av.style.background = `radial-gradient(circle at 35% 30%, ${pal.skin}, ${pal.coat})`;
      av.textContent = s.name.slice(0, 1).toUpperCase();
      const info = document.createElement("div");
      const name = document.createElement("div");
      name.className = "result-name";
      name.textContent = s.name + (s.isBot ? " · bot" : "");
      const sub = document.createElement("div");
      sub.className = "result-sub";
      sub.textContent = s.spotName ? `${s.alive ? "Left hiding in the" : "Found in the"} ${s.spotName}` : "Never found a place";
      info.append(name, sub);
      const survived = document.createElement("div");
      survived.className = "result-stat";
      survived.textContent = formatTime(s.survivedSeconds);
      survived.innerHTML += "<small>SURVIVED</small>";
      const evaded = document.createElement("div");
      evaded.className = "result-stat";
      evaded.textContent = String(s.searchesEvaded);
      evaded.innerHTML += "<small>EVADED</small>";
      const state = document.createElement("div");
      state.className = "result-state" + (s.alive ? "" : " dead");
      state.textContent = s.alive ? "ALIVE" : "FOUND";
      row.append(av, info, survived, evaded, state);
      holder.appendChild(row);
    }

    const alive = results.survivors.filter((s) => s.alive);
    const mvp = alive.sort((a, b) => b.searchesEvaded - a.searchesEvaded)[0];
    const anyEvaded = results.survivors.reduce((n, s) => n + s.searchesEvaded, 0);
    $("results-mvp").replaceChildren();
    const mvpTitle = document.createElement("b");
    if (mvp) {
      mvpTitle.textContent = survivorsWin ? "The one who got away" : "Closest call";
      const text = document.createElement("div");
      text.textContent = `${mvp.name} survived the night${mvp.searchesEvaded ? `, holding their breath through ${mvp.searchesEvaded} search${mvp.searchesEvaded === 1 ? "" : "es"}` : ""}.`;
      $("results-mvp").append(mvpTitle, text);
    } else if (anyEvaded > 0) {
      mvpTitle.textContent = "A close thing";
      const text = document.createElement("div");
      text.textContent = `${anyEvaded} search${anyEvaded === 1 ? "" : "es"} were survived before the house closed. Not enough.`;
      $("results-mvp").append(mvpTitle, text);
    } else {
      mvpTitle.textContent = "No one breathed easy";
      const text = document.createElement("div");
      text.textContent = "No one survived a search. The killer listened well.";
      $("results-mvp").append(mvpTitle, text);
    }

    const isHost = room ? room.hostId === room.you : true;
    ($("btn-rematch") as HTMLButtonElement).style.display = isHost ? "" : "none";
    ($("btn-results-lobby") as HTMLButtonElement).style.display = isHost && !room?.practice ? "" : "none";
    $("results-wait").style.display = isHost ? "none" : "";
  }

  hideResults() {
    $("screen-results").classList.add("is-hidden");
  }

  // ------------------------------------------------------------------ modals

  openModal(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    if (!this.modals.includes(id)) this.modals.push(id);
    el.classList.remove("is-hidden");
    el.style.zIndex = String(50 + this.modals.indexOf(id));
    this.audio.ensure();
  }

  closeModal(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("is-hidden");
    this.modals = this.modals.filter((m) => m !== id);
  }

  closeAllModals() {
    for (const id of [...this.modals]) this.closeModal(id);
  }

  openPause() {
    this.openModal("modal-pause");
  }

  closePause() {
    this.closeAllModals();
    this.hooks.onResume();
  }

  get isModalOpen() {
    return this.modals.length > 0;
  }

  // ------------------------------------------------------------------ misc

  toast(text: string, tone: "info" | "warning" | "danger" | "good" = "info") {
    const holder = $("toasts");
    const el = document.createElement("div");
    el.className = `toast ${tone}`;
    el.textContent = text;
    holder.appendChild(el);
    while (holder.children.length > 3) holder.removeChild(holder.firstElementChild!);
    const timer = window.setTimeout(() => {
      el.classList.add("fade");
      window.setTimeout(() => el.remove(), 520);
      this.toastTimers.delete(timer);
    }, 3600);
    this.toastTimers.add(timer);
  }

  setLoadingText(text: string) {
    const loading = $("loading");
    loading.classList.remove("done");
    loading.querySelector("p")!.textContent = text;
  }

  finishLoading() {
    $("loading").classList.add("done");
  }

  private setVisibility(id: string, visible: boolean) {
    document.getElementById(id)?.classList.toggle("is-hidden", !visible);
  }
}

function setBar(el: HTMLElement, value: number) {
  if (el.matches("i")) {
    el.style.width = `${Math.max(0, Math.min(1, value)) * 100}%`;
    return;
  }
  const bar = el.querySelector<HTMLElement>(".track i") ?? el.querySelector<HTMLElement>("i");
  if (bar) bar.style.width = `${Math.max(0, Math.min(1, value)) * 100}%`;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function nearestSpotLabel(x: number, y: number, spots: HideSpot[], range = 100) {
  let best: HideSpot | null = null;
  let bestD = range * range;
  for (const s of spots) {
    const d = (s.ax - x) ** 2 + (s.ay - y) ** 2;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}
