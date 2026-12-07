import { KILLER_PALETTE, PALETTES } from "../shared/map.ts";
import { getMapGeometry, type MapGeometry } from "../shared/geometry.ts";
import { getMap, RESIDENCE_MAP } from "../shared/maps.ts";
import type { DoorView, EventView, HiddenView, PlayerView, Snapshot, SoundMessage } from "../shared/protocol.ts";
import type { MapDefinition, Phase, Role, Room } from "../shared/types.ts";
import { paintWorld, drawCharacterPreview } from "./art.ts";
import { drawCharacter, drawPlayer } from "./characters.ts";
import { ShaderPass } from "./shader.ts";

type RenderMode = "menu" | "lobby" | "game" | "results";

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Cue {
  bearing: number;
  gain: number;
  at: number;
  kind: string;
}

interface Particle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  len: number;
  a: number;
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  world: HTMLCanvasElement;
  map: MapDefinition = RESIDENCE_MAP;
  geometry: MapGeometry;
  mode: RenderMode = "menu";
  snapshot: Snapshot | null = null;
  local = { x: 1250, y: 1215, facing: -Math.PI / 2 };
  localMoving = false;
  localSprinting = false;
  grain = true;
  private post: ShaderPass;
  private dpr = 1;
  private w = 1;
  private h = 1;
  private cam = { x: 1270, y: 760, zoom: 1.1 };
  private doorAngles = new Map<string, number>();
  private cues: Cue[] = [];
  private smoothed = new Map<string, { x: number; y: number; facing: number }>();
  private startTime = performance.now();
  private shake = 0;
  private flash = 0;
  private lightning = 0;
  private lightCanvas = document.createElement("canvas");
  private maskCanvas = document.createElement("canvas");
  private rain: Particle[] = [];
  private dust: Particle[] = [];
  private rainIntensity = 0.6;
  private windIntensity = 0.5;
  private targetRain = 0.6;
  private targetWind = 0.5;
  private minimapBase: HTMLCanvasElement | null = null;
  private minimapRoom: string | null = null;
  private lastSnapTime = 0;
  private eventSeen = new Map<string, number>();
  private fogOffset = 0;

  constructor(canvas: HTMLCanvasElement, postCanvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.post = new ShaderPass(canvas, postCanvas);
    this.geometry = getMapGeometry(this.map);
    this.world = paintWorld(this.map);
    this.resize();
    this.seedParticles();
    for (const d of this.map.doors) this.doorAngles.set(d.id, d.open ? 1 : 0);
    window.addEventListener("resize", () => this.resize());
  }

  /** Switch the location without rebuilding the page. */
  setMap(map: MapDefinition) {
    if (this.map.id === map.id) return;
    this.map = map;
    this.geometry = getMapGeometry(map);
    this.world = paintWorld(map);
    this.minimapBase = null;
    this.minimapRoom = null;
    this.doorAngles.clear();
    for (const d of map.doors) this.doorAngles.set(d.id, d.open ? 1 : 0);
    this.local = {
      x: map.survivorSpawns[0].x,
      y: map.survivorSpawns[0].y,
      facing: -Math.PI / 2,
    };
    this.cam = { x: this.local.x, y: this.local.y, zoom: this.baseZoom() };
    this.seedParticles();
  }

  private roomById(id: string | null | undefined): Room | undefined {
    return id ? this.map.rooms.find((r) => r.id === id) : undefined;
  }

  private mapCenter() {
    const rooms = this.map.rooms;
    return {
      x: (Math.min(...rooms.map((r) => r.x)) + Math.max(...rooms.map((r) => r.x + r.w))) / 2,
      y: (Math.min(...rooms.map((r) => r.y)) + Math.max(...rooms.map((r) => r.y + r.h))) / 2,
    };
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    this.lightCanvas.width = this.canvas.width;
    this.lightCanvas.height = this.canvas.height;
    this.maskCanvas.width = this.canvas.width;
    this.maskCanvas.height = this.canvas.height;
    this.post.resize();
  }

  setMode(mode: RenderMode) {
    this.mode = mode;
    if (mode === "menu" || mode === "lobby") {
      this.targetRain = 0.55;
      this.targetWind = 0.45;
    }
  }

  setGrain(enabled: boolean) {
    this.grain = enabled;
  }

  setShaderEnabled(enabled: boolean) {
    this.post.setEnabled(enabled);
  }

  get shaderActive(): boolean {
    return this.post.active;
  }

  setSnapshot(snap: Snapshot) {
    this.setMap(getMap(snap.mapId));
    this.snapshot = snap;
    this.lastSnapTime = performance.now();
    this.targetRain = snap.weather?.rain ?? 0.6;
    this.targetWind = snap.weather?.wind ?? 0.5;
    const ids = new Set<string>();
    for (const p of snap.players) {
      ids.add(p.id);
      if (!this.smoothed.has(p.id)) this.smoothed.set(p.id, { x: p.x, y: p.y, facing: p.facing });
    }
    for (const id of this.smoothed.keys()) if (!ids.has(id)) this.smoothed.delete(id);
    for (const ev of snap.events) {
      if (!this.eventSeen.has(ev.id)) this.eventSeen.set(ev.id, performance.now());
    }
  }

  addCue(sound: SoundMessage) {
    if (sound.source === "world" && sound.gain < 0.1) return;
    this.cues.push({ bearing: sound.bearing, gain: sound.gain, at: performance.now(), kind: sound.kind });
    if (this.cues.length > 14) this.cues.shift();
  }

  addShake(amount: number) {
    this.shake = Math.min(16, Math.max(this.shake, amount));
  }

  flashScreen() {
    this.flash = 1;
    this.lightning = 1;
  }

  private seedParticles() {
    this.rain = Array.from({ length: 130 }, () => ({
      x: this.map.image.x0 + Math.random() * this.map.image.w,
      y: this.map.image.y0 + Math.random() * this.map.image.h,
      vy: 440 + Math.random() * 420,
      vx: -110 - Math.random() * 90,
      len: 11 + Math.random() * 20,
      a: 0.06 + Math.random() * 0.16,
    }));
    this.dust = Array.from({ length: 50 }, () => ({
      x: Math.random() * this.w,
      y: Math.random() * this.h,
      vx: (Math.random() - 0.5) * 6,
      vy: (Math.random() - 0.5) * 4,
      len: 1 + Math.random() * 1.6,
      a: 0.04 + Math.random() * 0.12,
    }));
  }

  private get phase(): Phase {
    return this.snapshot?.phase ?? "lobby";
  }

  private get role(): Role {
    return this.snapshot?.self.role ?? "survivor";
  }

  private baseZoom() {
    return clamp(Math.min(this.w, this.h) / 740, 1.12, 2.05);
  }

  private frame(now: number, dt: number) {
    const ctx = this.ctx;
    const weatherEase = 1 - Math.exp(-2.2 * dt);
    this.rainIntensity += (this.targetRain - this.rainIntensity) * weatherEase;
    this.windIntensity += (this.targetWind - this.windIntensity) * weatherEase;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#070a08";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.mode === "menu" || this.mode === "lobby") {
      this.drawMenu(now, dt);
      return;
    }
    if (!this.snapshot) {
      this.drawMenu(now, dt);
      return;
    }
    if (this.snapshot.hiddenView) {
      this.drawHideView(now, dt);
      return;
    }
    this.drawGame(now, dt);
  }

  render(now: number, dt: number) {
    const frameDt = Math.min(0.05, dt);
    this.frame(now, frameDt);
    this.shake *= Math.pow(0.001, frameDt);
    this.flash *= Math.pow(0.04, frameDt);
    this.lightning *= Math.pow(0.35, frameDt);
    this.post.render(now / 1000, {
      rain: this.rainIntensity,
      wind: this.windIntensity,
      lightning: this.lightning,
      grain: this.grain ? 1 : 0,
    });
  }

  // ------------------------------------------------------------------ menu

  private drawMenu(now: number, dt: number) {
    const ctx = this.ctx;
    const t = now / 1000;
    this.fogOffset += dt * 7;
    const center = this.mapCenter();
    const zoom = Math.max(this.w / (this.map.image.w * 0.88), this.h / (this.map.image.h * 0.88)) * 1.08;
    const camX = center.x + Math.sin(t * 0.018) * 90;
    const camY = center.y + Math.cos(t * 0.013) * 50;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#080b09";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    ctx.drawImage(this.world, this.map.image.x0, this.map.image.y0, this.map.image.w, this.map.image.h);
    // slow roof lights
    ctx.globalCompositeOperation = "lighter";
    for (const l of this.map.lights) {
      if (l.roomId === "outside") {
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.radius);
        g.addColorStop(0, `${l.color}22`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(l.x, l.y, l.radius, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();

    const vg = ctx.createRadialGradient(this.w * 0.55, this.h * 0.45, 40, this.w * 0.55, this.h * 0.45, Math.max(this.w, this.h) * 0.8);
    vg.addColorStop(0, "rgba(5,8,7,0.22)");
    vg.addColorStop(0.55, "rgba(4,7,6,0.72)");
    vg.addColorStop(1, "rgba(2,4,3,0.96)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);

    // drifting fog
    ctx.save();
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 3; i++) {
      const g = ctx.createRadialGradient(
        (this.fogOffset * (0.4 + i * 0.2)) % (this.w + 500) - 250,
        this.h * (0.2 + i * 0.3),
        20,
        (this.fogOffset * (0.4 + i * 0.2)) % (this.w + 500) - 250,
        this.h * (0.2 + i * 0.3),
        this.w * 0.6,
      );
      g.addColorStop(0, "rgba(180,190,165,0.6)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    ctx.restore();

    // rain over the menu
    this.drawRain(ctx, now, 0.45);
    this.drawFlash(ctx);

    // subtle scanline / clock
    ctx.save();
    ctx.globalAlpha = 0.035;
    ctx.fillStyle = "#e8e0d1";
    for (let y = 0; y < this.h; y += 4) ctx.fillRect(0, y, this.w, 1);
    ctx.restore();
  }

  // ------------------------------------------------------------------ scene

  private cameraTarget() {
    if (this.phase === "results") return { x: 1270, y: 760, zoom: this.baseZoom() * 0.86 };
    if (this.snapshot?.hiddenView) {
      const hv = this.snapshot.hiddenView;
      const dx = Math.cos(hv.facing);
      const dy = Math.sin(hv.facing);
      return {
        x: this.local.x + dx * 82,
        y: this.local.y + dy * 82,
        zoom: this.baseZoom() * 1.78,
      };
    }
    return { x: this.local.x, y: this.local.y, zoom: this.baseZoom() };
  }

  private drawGame(now: number, dt: number) {
    const snap = this.snapshot!;
    const ctx = this.ctx;
    const target = this.cameraTarget();
    const halfW = this.w / (2 * target.zoom);
    const halfH = this.h / (2 * target.zoom);
    const clampX = clamp(target.x, this.map.bounds.x0 + 180, this.map.bounds.x1 - 180);
    const clampY = clamp(target.y, this.map.bounds.y0 + 180, this.map.bounds.y1 - 180);
    if (Math.abs(clampX - this.local.x) < halfW * 0.72) target.x = clampX;
    if (Math.abs(clampY - this.local.y) < halfH * 0.72) target.y = clampY;
    const ease = 1 - Math.exp(-7 * dt);
    this.cam.x = lerp(this.cam.x, target.x, ease);
    this.cam.y = lerp(this.cam.y, target.y, ease);
    this.cam.zoom = lerp(this.cam.zoom, target.zoom, 1 - Math.exp(-5 * dt));
    const zoom = this.cam.zoom;
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeY = (Math.random() - 0.5) * this.shake;
    const camX = this.cam.x + shakeX / zoom;
    const camY = this.cam.y + shakeY / zoom;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#070a08";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    ctx.drawImage(this.world, this.map.image.x0, this.map.image.y0, this.map.image.w, this.map.image.h);
    this.drawEventGround(ctx, now);
    this.drawDoorways(ctx, now);
    this.drawSpotMarks(ctx, now);
    this.drawPlayers(ctx, now);
    this.drawRain(ctx, now, 1);
    ctx.restore();
    this.drawLighting(now, dt);
    this.drawAdditiveGlows(now);
    this.drawCuesOverlay(now);
    this.drawListenOverlay(now);
    this.drawLightCues(now);
    this.drawFlash(ctx);
    this.drawDust(ctx, now, dt);
    this.drawVignette(ctx);
  }

  private ensureSmoothing(dt: number) {
    const snap = this.snapshot;
    if (!snap) return;
    const k = 1 - Math.exp(-11 * dt);
    for (const p of snap.players) {
      const s = this.smoothed.get(p.id);
      if (!s) {
        this.smoothed.set(p.id, { x: p.x, y: p.y, facing: p.facing });
      } else {
        let df = p.facing - s.facing;
        while (df > Math.PI) df -= Math.PI * 2;
        while (df < -Math.PI) df += Math.PI * 2;
        s.x = lerp(s.x, p.x, k);
        s.y = lerp(s.y, p.y, k);
        s.facing = s.facing + df * k;
      }
    }
  }

  private drawPlayers(ctx: CanvasRenderingContext2D, now: number) {
    const snap = this.snapshot!;
    this.ensureSmoothing(0.016);
    for (const p of snap.players) {
      if (!p.alive || p.hidden) continue;
      let s = this.smoothed.get(p.id);
      if (!s) { s = { x: p.x, y: p.y, facing: p.facing }; this.smoothed.set(p.id, s); }
      const smoothPlayer: PlayerView = { ...p, x: s.x, y: s.y, facing: s.facing };
      drawPlayer(ctx, smoothPlayer, this.local, now / 1000, snap.self.id, snap.phase === "prep");
    }
    if (snap.self.alive && !snap.self.hidden) {
      const pal = snap.self.role === "killer" ? 0 : snap.self.palette;
      drawCharacter(ctx, {
        x: this.local.x,
        y: this.local.y,
        facing: this.local.facing,
        moving: this.localMoving,
        sprinting: this.localSprinting,
        palette: pal,
        accessory: snap.self.accessory,
        role: snap.self.role,
        time: now / 1000,
        self: true,
      });
      if (snap.self.role === "killer") {
        // small flashlight marker
        const dx = Math.cos(this.local.facing);
        const dy = Math.sin(this.local.facing);
        const g = ctx.createRadialGradient(this.local.x + dx * 18, this.local.y + dy * 18, 0, this.local.x + dx * 18, this.local.y + dy * 18, 22);
        g.addColorStop(0, "rgba(255,232,180,0.38)");
        g.addColorStop(1, "rgba(255,232,180,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(this.local.x + dx * 18, this.local.y + dy * 18, 22, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ------------------------------------------------------------------ doors

  private drawDoorways(ctx: CanvasRenderingContext2D, now: number) {
    const snap = this.snapshot!;
    if (!snap.doors.length) {
      // hide view / spectator: doors are not information they have.
      return;
    }
    for (const dv of snap.doors) {
      const door = this.map.doors.find((d) => d.id === dv.id);
      if (!door) continue;
      const target = dv.open ? 1 : 0;
      const cur = this.doorAngles.get(door.id) ?? target;
      const next = lerp(cur, target, 1 - Math.exp(-10 * 0.016));
      this.doorAngles.set(door.id, next);
      if (door.kind === "opening") continue;
      if (Math.abs(door.x - this.cam.x) > 950 || Math.abs(door.y - this.cam.y) > 750) continue;
      ctx.save();
      if (door.kind === "slider") {
        ctx.strokeStyle = "rgba(140,170,170,0.42)";
        ctx.lineWidth = 5;
        const shift = door.width * next * 0.46;
        if (door.orient === "h") {
          ctx.fillStyle = "rgba(150,180,180,0.18)";
          ctx.fillRect(door.x - door.width / 2 + shift, door.y - 4, door.width / 2, 8);
          ctx.strokeRect(door.x - door.width / 2 + shift, door.y - 4, door.width / 2, 8);
          ctx.fillStyle = "rgba(150,180,180,0.18)";
          ctx.fillRect(door.x + 2, door.y - 4, door.width / 2 - shift, 8);
          ctx.strokeRect(door.x + 2, door.y - 4, door.width / 2 - shift, 8);
        } else {
          ctx.fillStyle = "rgba(150,180,180,0.18)";
          ctx.fillRect(door.x - 4, door.y - door.width / 2 + shift, 8, door.width / 2);
          ctx.strokeRect(door.x - 4, door.y - door.width / 2 + shift, 8, door.width / 2);
          ctx.fillStyle = "rgba(150,180,180,0.18)";
          ctx.fillRect(door.x - 4, door.y + 2, 8, door.width / 2 - shift);
          ctx.strokeRect(door.x - 4, door.y + 2, 8, door.width / 2 - shift);
        }
        ctx.restore();
        continue;
      }
      // Hinge coordinate and outward swing.
      const h = door.orient === "h";
      const hingeX = h ? door.x - door.width / 2 : door.x;
      const hingeY = h ? door.y : door.y - door.width / 2;
      const ang = next * (Math.PI / 2.3) * (door.swing ?? 1);
      ctx.translate(hingeX, hingeY);
      ctx.rotate(ang);
      ctx.fillStyle = door.kind === "secret" ? "#4c3b2b" : "#5d4630";
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 2;
      if (h) {
        ctx.fillRect(0, -4, door.width, 8);
        ctx.strokeRect(0, -4, door.width, 8);
        ctx.fillStyle = "rgba(220,200,160,0.55)";
        ctx.beginPath(); ctx.arc(door.width - 12, 0, 2.2, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillRect(-4, 0, 8, door.width);
        ctx.strokeRect(-4, 0, 8, door.width);
        ctx.fillStyle = "rgba(220,200,160,0.55)";
        ctx.beginPath(); ctx.arc(0, door.width - 12, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    void now;
  }

  // ------------------------------------------------------------------ spot marks

  private drawSpotMarks(ctx: CanvasRenderingContext2D, now: number) {
    const snap = this.snapshot!;
    if (snap.self.hidden) return;
    const t = now / 1000;
    const role = snap.self.role;
    const near = role === "survivor" && snap.phase === "prep"
      ? this.map.hideSpots
          .map((s) => ({ s, d: Math.hypot(this.local.x - s.ax, this.local.y - s.ay) }))
          .sort((a, b) => a.d - b.d)[0]
      : null;

    for (const sv of snap.spots) {
      const spot = this.map.hideSpots.find((s) => s.id === sv.id);
      if (!spot) continue;
      if (Math.abs(spot.ax - this.cam.x) > 900 || Math.abs(spot.ay - this.cam.y) > 700) continue;
      const isNear = near && near.s.id === spot.id && near.d < 110;
      if (role === "killer") {
        if (sv.disturbed || sv.checked) {
          const checkedOnly = sv.checked && !sv.disturbed;
          ctx.save();
          ctx.globalAlpha = 0.38 + Math.sin(t * 2.2) * 0.08;
          ctx.strokeStyle = sv.searched
            ? "rgba(155,66,55,0.7)"
            : checkedOnly
              ? "rgba(168,174,156,0.5)"
              : "rgba(200,168,107,0.6)";
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 15, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = sv.searched
            ? "rgba(155,66,55,0.55)"
            : checkedOnly
              ? "rgba(168,174,156,0.5)"
              : "rgba(200,168,107,0.55)";
          ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 2.4, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      } else if (isNear) {
        ctx.save();
        ctx.globalAlpha = 0.7 + Math.sin(t * 3) * 0.14;
        ctx.strokeStyle = "rgba(230,200,137,0.8)";
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 18, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 0.45;
        ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 24, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (role === "killer" && snap.search?.spotId === spot.id) {
        const pct = Math.max(0, Math.min(1, snap.search.progress));
        ctx.save();
        ctx.strokeStyle = "rgba(6,9,7,0.7)";
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "rgba(230,200,137,0.9)";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct); ctx.stroke();
        ctx.fillStyle = "rgba(232,224,209,0.85)";
        ctx.font = "500 9px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${Math.round(pct * 100)}%`, spot.ax, spot.ay + 4);
        ctx.restore();
      }
      if (role === "survivor" && snap.phase === "prep") {
        // subtle hideable marker at every spot, so the house feels searchable
        ctx.save();
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = "rgba(232,220,190,0.7)";
        ctx.beginPath(); ctx.arc(spot.ax, spot.ay, 1.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  // ------------------------------------------------------------------ events

  private drawEventGround(ctx: CanvasRenderingContext2D, now: number) {
    const snap = this.snapshot!;
    if (!snap.events.length) return;
    const t = now / 1000;
    for (const ev of snap.events) {
      const start = this.eventSeen.get(ev.id) ?? now;
      const age = (now - start) / 1000;
      switch (ev.kind) {
        case "glass": {
          if (age < 1.4) {
            for (let i = 0; i < 9; i++) {
              const a = i * 1.7;
              const r = 6 + age * 28 + i * 2;
              ctx.fillStyle = `rgba(210,240,240,${Math.max(0, 0.5 - age * 0.3)})`;
              ctx.fillRect(ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r, 2, 1.4);
            }
          }
          break;
        }
        case "picture": {
          ctx.save();
          ctx.translate(ev.x - 12, ev.y + 26);
          ctx.rotate(-0.35);
          ctx.fillStyle = "rgba(70,52,34,0.9)";
          ctx.fillRect(0, 0, 26, 20);
          ctx.fillStyle = "rgba(200,190,165,0.5)";
          ctx.fillRect(3, 3, 20, 14);
          ctx.restore();
          break;
        }
        case "water": {
          ctx.save();
          ctx.globalAlpha = 0.45;
          const wg = ctx.createRadialGradient(ev.x, ev.y, 0, ev.x, ev.y, 38);
          wg.addColorStop(0, "rgba(120,175,190,0.5)");
          wg.addColorStop(1, "rgba(120,175,190,0)");
          ctx.fillStyle = wg;
          ctx.beginPath(); ctx.ellipse(ev.x, ev.y + 8, 28 + Math.sin(t * 2) * 4, 9, 0.2, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(170,220,225,0.35)";
          ctx.beginPath(); ctx.moveTo(ev.x - 4, ev.y - 20); ctx.lineTo(ev.x - 3, ev.y + 6); ctx.stroke();
          ctx.restore();
          break;
        }
        case "washer": {
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = "rgba(200,210,200,0.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ev.x, ev.y, 13, t * 5, t * 5 + Math.PI * 1.2);
          ctx.stroke();
          ctx.restore();
          break;
        }
        case "shadow": {
          ctx.save();
          const sway = Math.sin(age * 2.1) * 45;
          ctx.globalAlpha = Math.max(0.08, 0.5 - age * 0.12);
          ctx.filter = "blur(3px)";
          ctx.fillStyle = "#050807";
          ctx.beginPath();
          ctx.ellipse(ev.x + sway, ev.y + 2, 13, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(ev.x + sway - 11, ev.y + 8);
          ctx.quadraticCurveTo(ev.x + sway - 18, ev.y + 48, ev.x + sway - 7, ev.y + 58);
          ctx.lineTo(ev.x + sway + 8, ev.y + 58);
          ctx.quadraticCurveTo(ev.x + sway + 18, ev.y + 40, ev.x + sway + 10, ev.y + 8);
          ctx.fill();
          ctx.beginPath(); ctx.arc(ev.x + sway, ev.y - 9, 8, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          break;
        }
        case "curtain": {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = "rgba(220,205,180,0.5)";
          ctx.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            ctx.beginPath();
            ctx.moveTo(ev.x - 36 + i * 20, ev.y - 20);
            ctx.quadraticCurveTo(ev.x - 30 + i * 20 + Math.sin(t * 2 + i) * 6, ev.y, ev.x - 36 + i * 20, ev.y + 22);
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
        default:
          break;
      }
    }
  }

  private drawEventLight(ctx: CanvasRenderingContext2D, ev: EventView, now: number) {
    const t = now / 1000;
    const age = (now - (this.eventSeen.get(ev.id) ?? now)) / 1000;
    if (ev.kind === "phone") {
      const a = 0.25 + Math.sin(t * 4) * 0.12;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = "rgba(230,200,137,0.8)";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(ev.x, ev.y, 14 + i * 12, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    } else if (ev.kind === "tv") {
      const g = ctx.createRadialGradient(ev.x, ev.y, 0, ev.x, ev.y, 170);
      g.addColorStop(0, `rgba(120,160,255,${0.22 + Math.sin(t * 9) * 0.05})`);
      g.addColorStop(1, "rgba(40,60,100,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ev.x, ev.y, 170, 0, Math.PI * 2); ctx.fill();
    } else if (ev.kind === "lights_flicker") {
      const room = this.roomById(ev.roomId);
      if (room) {
        ctx.save();
        ctx.globalAlpha = 0.09 + Math.max(0, Math.sin(t * 13)) * 0.12;
        ctx.fillStyle = "rgba(255,230,180,0.6)";
        ctx.fillRect(room.x, room.y, room.w, room.h);
        ctx.restore();
      }
    } else if (ev.kind === "radio" || ev.kind === "music") {
      ctx.save();
      ctx.globalAlpha = 0.16 + Math.sin(t * 2.3) * 0.05;
      ctx.strokeStyle = ev.kind === "music" ? "rgba(200,168,107,0.7)" : "rgba(160,190,195,0.65)";
      ctx.lineWidth = 1;
      const rr = 18 + (age * 26) % 60;
      ctx.beginPath(); ctx.arc(ev.x, ev.y, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (ev.kind === "thunder") {
      // handled by the screen flash
    }
  }

  private drawCuesOverlay(now: number) {
    if (this.role !== "killer") return;
    const listen = this.snapshot?.self.listen;
    const alpha = listen ? 0.44 : 0.16;
    const ctx = this.ctx;
    const p = this.worldToScreen(this.local.x, this.local.y);
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const cue of this.cues) {
      const age = (now - cue.at) / 1000;
      if (age > 5) continue;
      const fade = 1 - age / 5;
      // Direction without a location: a listening ring, not a map marker.
      const radius = 86 + (1 - Math.min(1, cue.gain)) * 34;
      ctx.globalAlpha = alpha * fade * (0.45 + cue.gain * 0.55);
      ctx.strokeStyle = "rgba(230,200,137,0.9)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, cue.bearing - 0.22, cue.bearing + 0.22);
      ctx.stroke();
      ctx.globalAlpha = alpha * fade * 0.45;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius + 5, cue.bearing - 0.13, cue.bearing + 0.13);
      ctx.stroke();
    }
    ctx.restore();
    this.cues = this.cues.filter((c) => now - c.at < 6000);
  }

  private drawListenOverlay(now: number) {
    const snap = this.snapshot;
    if (!snap || snap.self.role !== "killer" || !snap.self.listen || snap.phase !== "hunt") return;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // A cold, close-frequency wash. The house is louder when you stop moving.
    ctx.fillStyle = "rgba(52, 76, 72, 0.09)";
    ctx.fillRect(0, 0, this.w, this.h);
    const edge = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.24, this.w / 2, this.h / 2, this.h * 0.72);
    edge.addColorStop(0, "rgba(0,0,0,0)");
    edge.addColorStop(1, "rgba(3,10,9,0.52)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, this.w, this.h);

    const p = this.worldToScreen(this.local.x, this.local.y);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const phase = ((now / 2200) + i / 3) % 1;
      const radius = 34 + phase * 210;
      ctx.globalAlpha = (1 - phase) * 0.13;
      ctx.strokeStyle = "rgba(200,168,107,0.9)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // ------------------------------------------------------------------ lighting

  private drawLighting(now: number, dt: number) {
    const snap = this.snapshot!;
    const ctx = this.ctx;
    const lc = this.lightCanvas.getContext("2d")!;
    const dpr = this.dpr;
    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    let darkness = 0.7;
    if (snap.self.role === "killer") darkness = 0.87;
    if (snap.phase === "prep") darkness = 0.46;
    if (snap.phase === "results") darkness = 0.7;
    // Thunder drops the darkness mask for a few tenths of a second with a cold
    // flicker, briefly exposing the whole room, furniture, and bodies.
    const flicker = this.lightning * (0.76 + 0.24 * Math.sin(now * 0.045));
    darkness *= 1 - Math.max(0, Math.min(1, flicker)) * 0.75;
    lc.globalCompositeOperation = "source-over";
    lc.fillStyle = `rgba(3,6,7,${darkness})`;
    lc.fillRect(0, 0, this.w, this.h);

    const stamp = (wx: number, wy: number, radius: number, alpha: number) => {
      const p = this.worldToScreen(wx, wy);
      const r = radius * this.cam.zoom;
      const g = lc.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(0,0,0,${alpha})`);
      g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.68})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      lc.fillStyle = g;
      lc.beginPath(); lc.arc(p.x, p.y, r, 0, Math.PI * 2); lc.fill();
    };

    lc.globalCompositeOperation = "destination-out";
    if (snap.phase === "prep") {
      for (const room of this.map.rooms) {
        stamp(room.x + room.w / 2, room.y + room.h / 2, Math.max(room.w, room.h) * 0.72, 0.56);
      }
      stamp(this.local.x, this.local.y, 250, 0.55);
    } else if (snap.phase === "hunt" && snap.self.role === "killer") {
      for (const light of this.map.lights) {
        if (!light.hunt) continue;
        if (Math.abs(light.x - this.cam.x) > 1400 || Math.abs(light.y - this.cam.y) > 1000) continue;
        stamp(light.x, light.y, light.radius * 0.8, light.intensity * 0.55);
      }
      for (const room of this.map.rooms) {
        if (room.huntLight === "off") continue;
        stamp(room.x + room.w / 2, room.y + room.h / 2, Math.max(room.w, room.h) * 0.52, room.huntLight === "on" ? 0.38 : 0.22);
      }
      stamp(this.local.x, this.local.y, 168, 0.34);
      this.punchFlashlight(lc);
    } else if (snap.phase === "hunt" && snap.self.role === "survivor" && snap.self.hidden) {
      // hidden view handles its own mask
    } else {
      stamp(this.local.x, this.local.y, 280, 0.5);
    }

    this.ctx.save();
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.drawImage(this.lightCanvas, 0, 0, this.w, this.h);
    this.ctx.restore();
    void dt;
  }

  private punchFlashlight(lc: CanvasRenderingContext2D) {
    const p = this.local;
    const solids = this.geometry.staticSolids;
    const maxDist = 580;
    const spread = 0.62;
    const count = 88;
    const points: { x: number; y: number }[] = [{ x: p.x, y: p.y }];
    for (let i = 0; i <= count; i++) {
      const a = p.facing - spread + (i / count) * spread * 2;
      const d = this.rayDistance(p.x, p.y, Math.cos(a), Math.sin(a), solids, maxDist);
      points.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
    }
    lc.save();
    lc.beginPath();
    for (let i = 0; i < points.length; i++) {
      const sp = this.worldToScreen(points[i].x, points[i].y);
      if (i === 0) lc.moveTo(sp.x, sp.y);
      else lc.lineTo(sp.x, sp.y);
    }
    lc.closePath();
    lc.clip();
    const sp = this.worldToScreen(p.x, p.y);
    const g = lc.createRadialGradient(sp.x, sp.y, 20 * this.cam.zoom, sp.x, sp.y, maxDist * this.cam.zoom);
    g.addColorStop(0, "rgba(0,0,0,0.82)");
    g.addColorStop(0.5, "rgba(0,0,0,0.68)");
    g.addColorStop(0.82, "rgba(0,0,0,0.38)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    lc.fillStyle = g;
    lc.fillRect(0, 0, this.w, this.h);
    lc.restore();
  }

  private rayDistance(ox: number, oy: number, dx: number, dy: number, solids: { x: number; y: number; w: number; h: number }[], maxDist: number): number {
    let best = maxDist;
    for (const r of solids) {
      // slab intersection
      let tmin = 0;
      let tmax = best;
      if (Math.abs(dx) < 1e-6) {
        if (ox < r.x || ox > r.x + r.w) continue;
      } else {
        let t1 = (r.x - ox) / dx;
        let t2 = (r.x + r.w - ox) / dx;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dy) < 1e-6) {
        if (oy < r.y || oy > r.y + r.h) continue;
      } else {
        let t1 = (r.y - oy) / dy;
        let t2 = (r.y + r.h - oy) / dy;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin > 0 && tmin < best) best = tmin;
    }
    return Math.max(10, best);
  }

  private drawAdditiveGlows(now: number) {
    const ctx = this.ctx;
    const snap = this.snapshot!;
    const t = now / 1000;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const addLight = (wx: number, wy: number, radius: number, color: string, alpha: number) => {
      const p = this.worldToScreen(wx, wy);
      const r = radius * this.cam.zoom;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    };
    if (snap.phase === "prep") {
      for (const room of this.map.rooms) {
        addLight(room.x + room.w / 2, room.y + room.h / 2, Math.max(room.w, room.h) * 0.45, "rgba(255,206,140,0.35)", 0.1);
      }
    } else if (snap.phase === "hunt") {
      for (const light of this.map.lights) {
        if (!light.hunt) continue;
        addLight(light.x, light.y, light.radius * 0.6, light.color, 0.12);
      }
      if (snap.self.role === "killer") {
        const p = this.local;
        addLight(p.x, p.y, 160, "rgba(255,214,160,0.6)", 0.06);
        const dx = Math.cos(p.facing);
        const dy = Math.sin(p.facing);
        addLight(p.x + dx * 110, p.y + dy * 110, 290, "rgba(255,225,170,0.5)", 0.06);
      }
    }
    for (const ev of snap.events) {
      if (ev.kind === "tv") addLight(ev.x, ev.y, 120, "rgba(120,160,255,0.5)", 0.12 + Math.sin(t * 8) * 0.03);
      if (ev.kind === "phone") addLight(ev.x, ev.y, 70, "rgba(255,210,140,0.4)", 0.11);
      if (ev.kind === "lights_flicker") addLight(ev.x, ev.y, 90, "rgba(255,235,190,0.4)", 0.06 + Math.max(0, Math.sin(t * 11)) * 0.08);
    }
    if (this.lightning > 0.015) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(155,190,225,${Math.min(0.14, this.lightning * 0.14)})`;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawLightCues(now: number) {
    const ctx = this.ctx;
    const snap = this.snapshot!;
    if (snap.self.role !== "killer" || snap.self.listen) {
      // Draw "listen" bearing as a soft directional wedge if present.
      if (snap.attune) {
        const p = this.worldToScreen(this.local.x, this.local.y);
        const angle = this.local.facing + snap.attune.bearing;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(angle);
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createLinearGradient(0, 0, 140, 0);
        g.addColorStop(0, `rgba(155,66,55,${0.15 * snap.attune.intensity})`);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(140, -48);
        ctx.lineTo(140, 48);
        ctx.lineTo(0, 6);
        ctx.fill();
        ctx.restore();
      }
    }
    void now;
  }

  // ------------------------------------------------------------------ weather and atmosphere

  private drawRain(ctx: CanvasRenderingContext2D, now: number, alpha: number) {
    const t = now / 1000;
    const inWorld = alpha === 1;
    const intensity = inWorld ? this.rainIntensity : this.rainIntensity * 0.82;
    const wind = inWorld ? this.windIntensity : this.windIntensity * 0.7;
    const count = Math.max(20, Math.floor(this.rain.length * (0.28 + intensity * 0.72)));
    const speed = 0.66 + intensity * 0.74;
    const drift = 0.62 + wind * 0.95;
    if (!inWorld) ctx.save();
    ctx.strokeStyle = `rgba(185,210,215,${(0.075 + intensity * 0.07) * alpha})`;
    ctx.lineWidth = 1;
    for (let i = 0; i < count; i++) {
      const p = this.rain[i];
      const x = inWorld
        ? this.map.image.x0 + (((p.x - this.map.image.x0 + t * p.vx * drift) % this.map.image.w) + this.map.image.w) % this.map.image.w
        : (((p.x + t * p.vx * drift * 2.2) % (this.w + 800)) + this.w + 800) % (this.w + 800) - 400;
      const y = inWorld
        ? this.map.image.y0 + (((p.y - this.map.image.y0 + t * p.vy * speed) % this.map.image.h) + this.map.image.h) % this.map.image.h
        : (((p.y + t * p.vy * speed * 0.6) % (this.h + 200)) + this.h + 200) % (this.h + 200) - 100;
      const room = inWorld ? this.geometry.roomAt(x, y) : undefined;
      if (inWorld && room) continue;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + p.vx * 0.012 * drift, y + p.len * (0.68 + intensity * 0.52));
      ctx.stroke();
    }
    if (!inWorld) ctx.restore();
  }

  private drawDust(ctx: CanvasRenderingContext2D, now: number, dt: number) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of this.dust) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.x < -10) p.x = this.w + 10;
      if (p.x > this.w + 10) p.x = -10;
      if (p.y < -10) p.y = this.h + 10;
      if (p.y > this.h + 10) p.y = -10;
      ctx.fillStyle = `rgba(230,220,190,${p.a * (0.7 + Math.sin(now / 900 + p.x) * 0.3)})`;
      ctx.fillRect(p.x, p.y, p.len, p.len);
    }
    ctx.restore();
  }

  private drawFlash(ctx: CanvasRenderingContext2D) {
    if (this.flash <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = `rgba(205,225,235,${Math.min(0.28, this.flash * 0.3)})`;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
    const vg = ctx.createRadialGradient(this.w * 0.4, this.h * 0.1, 10, this.w * 0.4, this.h * 0.1, this.w * 0.9);
    vg.addColorStop(0, `rgba(255,255,255,${this.flash * 0.12})`);
    vg.addColorStop(1, "transparent");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, this.w, this.h);
  }

  private drawVignette(ctx: CanvasRenderingContext2D) {
    // CSS also provides a vignette; this adds in-game color grading.
    const snap = this.snapshot!;
    if (snap.phase === "prep") {
      ctx.fillStyle = "rgba(120,100,70,0.028)";
      ctx.fillRect(0, 0, this.w, this.h);
    } else {
      const g = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.2, this.w / 2, this.h / 2, this.h * 0.7);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.25)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.w, this.h);
    }
  }

  // ------------------------------------------------------------------ hide view

  private drawHideView(now: number, dt: number) {
    const snap = this.snapshot!;
    const hv = snap.hiddenView!;
    const ctx = this.ctx;
    const target = this.cameraTarget();
    const ease = 1 - Math.exp(-5 * dt);
    this.cam.x = lerp(this.cam.x, target.x, ease);
    this.cam.y = lerp(this.cam.y, target.y, ease);
    this.cam.zoom = lerp(this.cam.zoom, target.zoom, 1 - Math.exp(-4 * dt));
    const zoom = this.cam.zoom;
    const angle = -Math.PI / 2 - hv.facing;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#020403";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.translate(this.w / 2, this.h * 0.44);
    ctx.rotate(angle);
    ctx.scale(zoom, zoom);
    ctx.translate(-this.cam.x, -this.cam.y);
    ctx.drawImage(this.world, this.map.image.x0, this.map.image.y0, this.map.image.w, this.map.image.h);
    // lights in the room/corridor
    for (const light of this.map.lights) {
      if (Math.abs(light.x - this.cam.x) > 650 || Math.abs(light.y - this.cam.y) > 650) continue;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.radius);
      g.addColorStop(0, `${light.color}22`);
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(light.x, light.y, light.radius, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    this.drawEventGround(ctx, now);
    ctx.restore();

    // heavy frame mask with a slit
    const mc = this.maskCanvas.getContext("2d")!;
    mc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    mc.globalCompositeOperation = "source-over";
    mc.fillStyle = "rgba(2,4,3,0.9)";
    mc.fillRect(0, 0, this.w, this.h);
    const slit = this.slitRect(hv);
    mc.globalCompositeOperation = "destination-out";
    const sg = mc.createLinearGradient(slit.x, 0, slit.x + slit.w, 0);
    sg.addColorStop(0, "rgba(0,0,0,0)");
    sg.addColorStop(0.08, "rgba(0,0,0,0.95)");
    sg.addColorStop(0.92, "rgba(0,0,0,0.95)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    mc.fillStyle = sg;
    mc.beginPath();
    mc.roundRect(slit.x, slit.y, slit.w, slit.h, hv.spotType === "underbed" ? 4 : 8);
    mc.fill();

    // presence silhouette inside the slit
    if (hv.killer && hv.killer.intensity > 0.08) {
      mc.save();
      mc.globalCompositeOperation = "source-over";
      const k = hv.killer;
      const px = this.w / 2 + Math.sin(k.bearing) * slit.w * 0.33;
      const py = slit.y + slit.h * 0.62;
      mc.globalAlpha = 0.25 + k.intensity * 0.6;
      mc.filter = "blur(4px)";
      mc.fillStyle = "#030504";
      mc.beginPath();
      mc.ellipse(px, py, 18 + k.intensity * 18, 9 + k.intensity * 4, 0, 0, Math.PI * 2);
      mc.fill();
      mc.beginPath();
      mc.moveTo(px - 20 - k.intensity * 15, py);
      mc.quadraticCurveTo(px - 30, py + 60, px - 12, py + 92);
      mc.lineTo(px + 12, py + 92);
      mc.quadraticCurveTo(px + 30, py + 50, px + 20 + k.intensity * 15, py);
      mc.fill();
      mc.beginPath();
      mc.arc(px, py - 26, 12, 0, Math.PI * 2);
      mc.fill();
      mc.restore();
    }
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.drawImage(this.maskCanvas, 0, 0, this.w, this.h);
    ctx.restore();

    this.drawHideFrame(ctx, hv, now, slit);
    // light through the gap
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const g = ctx.createRadialGradient(this.w / 2, slit.y + slit.h / 2, 0, this.w / 2, slit.y + slit.h / 2, slit.w * 0.45);
    g.addColorStop(0, "rgba(255,220,160,0.08)");
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();

    this.drawDust(ctx, now, dt);
    this.drawFlash(ctx);
  }

  private slitRect(hv: HiddenView) {
    const cx = this.w / 2;
    let w = this.w * 0.32;
    let h = this.h * 0.085;
    let y = this.h * 0.38;
    switch (hv.spotType) {
      case "underbed":
        w = this.w * 0.42; h = this.h * 0.055; y = this.h * 0.52; break;
      case "cabinet":
        w = this.w * 0.24; h = this.h * 0.07; y = this.h * 0.42; break;
      case "curtains":
        w = this.w * 0.34; h = this.h * 0.14; y = this.h * 0.34; break;
      case "pantry":
        w = this.w * 0.3; h = this.h * 0.075; y = this.h * 0.4; break;
      case "trunk":
        w = this.w * 0.34; h = this.h * 0.035; y = this.h * 0.52; break;
      case "machines":
        w = this.w * 0.23; h = this.h * 0.085; y = this.h * 0.42; break;
      case "seat":
        w = this.w * 0.35; h = this.h * 0.1; y = this.h * 0.38; break;
      default:
        break;
    }
    return { x: cx - w / 2, y, w, h };
  }

  private drawHideFrame(ctx: CanvasRenderingContext2D, hv: HiddenView, now: number, slit: { x: number; y: number; w: number; h: number }) {
    ctx.save();
    const dark = "#050706";
    // outer frame
    ctx.fillStyle = dark;
    ctx.fillRect(slit.x - 22, slit.y - 100, slit.w + 44, 100);
    ctx.fillRect(slit.x - 22, slit.y + slit.h, slit.w + 44, this.h);
    ctx.fillRect(0, 0, slit.x - 22, this.h);
    ctx.fillRect(slit.x + slit.w + 22, 0, this.w, this.h);
    ctx.strokeStyle = "rgba(110,88,62,0.8)";
    ctx.lineWidth = 4;
    ctx.strokeRect(slit.x - 8, slit.y - 8, slit.w + 16, slit.h + 16);
    // dim the world seen through the gap
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(slit.x, slit.y, slit.w, slit.h);

    if (hv.spotType === "slats" || hv.spotType === "pantry") {
      ctx.fillStyle = "rgba(24,18,13,0.96)";
      const bars = 8;
      for (let i = 0; i <= bars; i++) {
        const x = slit.x + (slit.w / bars) * i - 4;
        ctx.fillRect(x, slit.y - 3, 8, slit.h + 6);
        ctx.fillStyle = "rgba(255,230,190,0.045)";
        ctx.fillRect(x + 1, slit.y, 1, slit.h);
        ctx.fillStyle = "rgba(24,18,13,0.96)";
      }
      // horizontal wardrobe rail and clothing shapes
      ctx.fillStyle = "rgba(14,11,8,0.55)";
      ctx.fillRect(slit.x, slit.y + slit.h * 0.16, slit.w, 3);
      ctx.fillStyle = "rgba(8,8,7,0.35)";
      ctx.beginPath();
      ctx.moveTo(slit.x + slit.w * 0.08, slit.y - 50);
      ctx.quadraticCurveTo(slit.x + slit.w * 0.16, slit.y + 10, slit.x + slit.w * 0.1, slit.y + slit.h + 18);
      ctx.lineTo(slit.x + slit.w * 0.26, slit.y + slit.h + 18);
      ctx.quadraticCurveTo(slit.x + slit.w * 0.22, slit.y + slit.h * 0.5, slit.x + slit.w * 0.3, slit.y - 50);
      ctx.fill();
    } else if (hv.spotType === "underbed") {
      ctx.fillStyle = "rgba(20,14,9,0.94)";
      ctx.fillRect(slit.x - 10, slit.y - 22, slit.w + 20, 24);
      for (let i = 0; i < 6; i++) {
        const x = slit.x + 18 + i * (slit.w / 6);
        ctx.fillRect(x, slit.y - 10, 12, slit.h + 12);
      }
      ctx.fillStyle = "rgba(160,150,128,0.12)";
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(slit.x + 18 + i * 33, slit.y + slit.h + 6, 4 + i, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (hv.spotType === "cabinet") {
      ctx.fillStyle = "rgba(18,14,10,0.97)";
      for (let i = 0; i < 2; i++) {
        ctx.fillRect(slit.x + 18 + i * (slit.w / 2), slit.y - 4, 7, slit.h + 8);
      }
      ctx.fillStyle = "rgba(200,180,140,0.4)";
      ctx.beginPath(); ctx.arc(slit.x + slit.w / 2, slit.y + slit.h / 2, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(130,105,70,0.4)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(slit.x + slit.w / 2, slit.y + slit.h / 2, 9, 0, Math.PI * 2); ctx.stroke();
    } else if (hv.spotType === "curtains") {
      ctx.fillStyle = "rgba(45,32,26,0.95)";
      ctx.beginPath();
      ctx.moveTo(slit.x - 20, slit.y - 30);
      ctx.quadraticCurveTo(slit.x + 20, slit.y - 4, slit.x - 14, slit.y + slit.h + 30);
      ctx.lineTo(slit.x - 90, slit.y + slit.h + 30);
      ctx.lineTo(slit.x - 90, slit.y - 30);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(slit.x + slit.w + 20, slit.y - 30);
      ctx.quadraticCurveTo(slit.x + slit.w - 20, slit.y + 4, slit.x + slit.w + 14, slit.y + slit.h + 30);
      ctx.lineTo(slit.x + slit.w + 90, slit.y + slit.h + 30);
      ctx.lineTo(slit.x + slit.w + 90, slit.y - 30);
      ctx.fill();
    } else if (hv.spotType === "trunk") {
      ctx.fillStyle = "rgba(28,20,14,0.97)";
      ctx.fillRect(slit.x - 10, slit.y - 46, slit.w + 20, 44);
      ctx.fillStyle = "rgba(100,72,44,0.65)";
      ctx.fillRect(slit.x + slit.w - 44, slit.y - 26, 14, 7);
    } else if (hv.spotType === "machines") {
      ctx.strokeStyle = "rgba(130,140,135,0.5)";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(slit.x + slit.w / 2, slit.y + slit.h / 2, slit.h * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath(); ctx.arc(slit.x + slit.w / 2, slit.y + slit.h / 2, slit.h * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    // frame vignette
    const vg = ctx.createLinearGradient(slit.x, 0, slit.x + slit.w, 0);
    vg.addColorStop(0, "rgba(0,0,0,0.45)");
    vg.addColorStop(0.16, "rgba(0,0,0,0)");
    vg.addColorStop(0.84, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vg;
    ctx.fillRect(slit.x, slit.y, slit.w, slit.h);
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
    void now;
  }

  // ------------------------------------------------------------------ minimap

  private ensureMinimap() {
    if (this.minimapBase) return;
    const c = document.createElement("canvas");
    c.width = 520;
    c.height = 340;
    const g = c.getContext("2d")!;
    g.fillStyle = "#070a08";
    g.fillRect(0, 0, 520, 340);
    const minX = Math.min(...this.map.rooms.map((r) => r.x));
    const minY = Math.min(...this.map.rooms.map((r) => r.y));
    const maxX = Math.max(...this.map.rooms.map((r) => r.x + r.w));
    const maxY = Math.max(...this.map.rooms.map((r) => r.y + r.h));
    const bx = minX - 80, by = minY - 80, bw = maxX - minX + 160, bh = maxY - minY + 160;
    const scale = Math.min(470 / bw, 290 / bh);
    const ox = (520 - bw * scale) / 2;
    const oy = (340 - bh * scale) / 2 + 6;
    const tx = (x: number) => ox + (x - bx) * scale;
    const ty = (y: number) => oy + (y - by) * scale;
    for (const room of this.map.rooms) {
      g.fillStyle = room.huntLight === "off" ? "rgba(38,45,37,0.45)" : "rgba(50,56,44,0.55)";
      g.fillRect(tx(room.x), ty(room.y), room.w * scale, room.h * scale);
      g.strokeStyle = "rgba(232,224,209,0.16)";
      g.lineWidth = 0.5;
      g.strokeRect(tx(room.x), ty(room.y), room.w * scale, room.h * scale);
    }
    g.strokeStyle = "rgba(220,210,190,0.55)";
    g.lineWidth = 1;
    for (const wall of this.geometry.walls) {
      g.beginPath();
      g.moveTo(tx(wall.x1), ty(wall.y1));
      g.lineTo(tx(wall.x2), ty(wall.y2));
      g.stroke();
    }
    g.strokeStyle = "rgba(200,168,107,0.35)";
    for (const door of this.map.doors) {
      if (door.roomB === "outside") continue;
      g.beginPath();
      if (door.orient === "h") { g.moveTo(tx(door.x - door.width / 2), ty(door.y)); g.lineTo(tx(door.x + door.width / 2), ty(door.y)); }
      else { g.moveTo(tx(door.x), ty(door.y - door.width / 2)); g.lineTo(tx(door.x), ty(door.y + door.width / 2)); }
      g.stroke();
    }
    this.minimapBase = c;
    this.minimapRoom = null;
    this.minimapScale = scale;
    this.minimapOrigin = { x: ox - bx * scale, y: oy - by * scale };
  }

  private minimapScale = 0.2;
  private minimapOrigin = { x: 0, y: 0 };

  drawMinimap(canvas: HTMLCanvasElement) {
    this.ensureMinimap();
    const g = canvas.getContext("2d")!;
    const snap = this.snapshot;
    if (!snap) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(this.minimapBase!, 0, 0);
    const tx = (x: number) => this.minimapOrigin.x + x * this.minimapScale;
    const ty = (y: number) => this.minimapOrigin.y + y * this.minimapScale;
    const room = snap.self.roomId ? this.roomById(snap.self.roomId) ?? null : null;
    if (room) {
      g.fillStyle = "rgba(200,168,107,0.16)";
      g.fillRect(tx(room.x), ty(room.y), room.w * this.minimapScale, room.h * this.minimapScale);
    }
    if (snap.phase === "prep") {
      for (const p of snap.players) {
        if (p.hidden) continue;
        g.fillStyle = "rgba(150,170,150,0.7)";
        g.beginPath(); g.arc(tx(p.x), ty(p.y), 3, 0, Math.PI * 2); g.fill();
      }
    }
    if (snap.self.alive && !snap.self.hidden) {
      g.fillStyle = snap.self.role === "killer" ? "#c76454" : "#e6c889";
      g.beginPath(); g.arc(tx(this.local.x), ty(this.local.y), 4, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.6)";
      g.lineWidth = 1;
      g.beginPath(); g.arc(tx(this.local.x), ty(this.local.y), 8, 0, Math.PI * 2); g.stroke();
    }
    if (room) {
      g.font = "9px Inter, system-ui, sans-serif";
      g.fillStyle = "rgba(232,224,209,0.6)";
      g.textAlign = "center";
      g.fillText(room.name.toUpperCase(), canvas.width / 2, 22);
    }
  }

  private worldToScreen(x: number, y: number) {
    return {
      x: this.w / 2 + (x - this.cam.x) * this.cam.zoom,
      y: this.h / 2 + (y - this.cam.y) * this.cam.zoom,
    };
  }

  // expose for the preview canvas
  drawPreview(canvas: HTMLCanvasElement, palette: number, accessory: string) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== 300 * dpr) {
      canvas.width = 300 * dpr;
      canvas.height = 300 * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 300, 300);
    drawCharacterPreview(ctx, palette, accessory, 300);
  }
}
