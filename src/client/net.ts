import type {
  ClientMessage, ResultsMessage, RoomView, SoundMessage, Snapshot, ServerMessage, NoticeMessage,
} from "../shared/protocol.ts";
import type { Role } from "../shared/types.ts";

export interface NetHandlers {
  onWelcome: (playerId: string, token: string, name: string) => void;
  onRoom: (room: RoomView) => void;
  onMatch: (role: Role, seed: number, entryName: string, practice: boolean) => void;
  onSnapshot: (snap: Snapshot) => void;
  onSound: (sound: SoundMessage) => void;
  onNotice: (notice: NoticeMessage) => void;
  onResults: (results: ResultsMessage) => void;
  onError: (message: string) => void;
  onStatus: (status: "connecting" | "open" | "closed" | "reconnecting") => void;
  onPong: (at: number) => void;
}

interface Intent {
  name: string;
  code?: string;
  practice?: boolean;
  role?: Role;
  mapId?: string;
}

export class Net {
  private ws: WebSocket | null = null;
  private handlers: NetHandlers;
  private token = "";
  private intent: Intent | null = null;
  private manualClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastPing = 0;
  latency = 0;

  constructor(handlers: NetHandlers) {
    this.handlers = handlers;
    this.token = sessionStorage.getItem("hush.token") ?? "";
  }

  get hasToken(): boolean {
    return Boolean(this.token);
  }

  start(intent: Intent) {
    this.intent = intent;
    this.clearToken();
    this.manualClose = false;
    this.reconnectAttempts = 0;
    this.open(false);
  }

  /** Resume this tab's previous body after a reload. */
  resume(name: string): boolean {
    if (!this.token) return false;
    this.intent = { name };
    this.manualClose = false;
    this.reconnectAttempts = 0;
    this.open(true);
    return true;
  }

  private open(useToken: boolean) {
    this.closeSocket();
    this.handlers.onStatus(useToken ? "reconnecting" : "connecting");
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.handlers.onStatus("open");
      this.reconnectAttempts = 0;
      const intent = this.intent;
      if (!intent) return;
      const enter: ClientMessage = {
        t: "enter",
        name: intent.name,
        code: intent.code,
        practice: intent.practice,
        role: intent.role,
        mapId: intent.mapId,
        token: useToken && this.token ? this.token : undefined,
      };
      this.send(enter);
      this.startPings();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      this.receive(ev.data);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopPings();
      this.handlers.onStatus("closed");
      if (this.manualClose) return;
      if (this.token && this.reconnectAttempts < 4) {
        this.reconnectAttempts++;
        const wait = 600 * this.reconnectAttempts;
        this.handlers.onStatus("reconnecting");
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.open(true), wait);
      }
    };
    ws.onerror = () => {
      // onclose handles the retry.
    };
  }

  private receive(raw: unknown) {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(raw)) as ServerMessage;
    } catch {
      return;
    }
    switch (msg.t) {
      case "welcome":
        this.token = msg.token;
        sessionStorage.setItem("hush.token", msg.token);
        localStorage.setItem("hush.name", msg.name);
        this.handlers.onWelcome(msg.playerId, msg.token, msg.name);
        break;
      case "room":
        this.handlers.onRoom(msg.room);
        break;
      case "match":
        this.handlers.onMatch(msg.role, msg.seed, msg.entryName, msg.practice);
        break;
      case "snapshot":
        this.handlers.onSnapshot(msg.snapshot);
        break;
      case "sound":
        this.handlers.onSound(msg);
        break;
      case "notice":
        this.handlers.onNotice(msg);
        break;
      case "results":
        this.handlers.onResults(msg);
        break;
      case "error":
        this.handlers.onError(msg.message);
        break;
      case "pong":
        this.latency = Math.max(0, Date.now() - msg.at);
        this.handlers.onPong(msg.at);
        break;
      case "left":
        break;
      default:
        break;
    }
  }

  send(msg: ClientMessage) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(msg));
    } catch {
      // The close handler will reconnect.
    }
  }

  input(dx: number, dy: number, sprint: boolean, listen: boolean, seq: number) {
    this.send({ t: "input", dx, dy, sprint, listen, seq });
  }

  leave() {
    this.manualClose = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.send({ t: "leave" });
    this.closeSocket();
    this.stopPings();
    this.intent = null;
    this.clearToken();
    this.handlers.onStatus("closed");
  }

  disconnect() {
    this.manualClose = true;
    this.closeSocket();
    this.stopPings();
    this.clearToken();
  }

  private clearToken() {
    this.token = "";
    sessionStorage.removeItem("hush.token");
  }

  private closeSocket() {
    if (this.ws) {
      const ws = this.ws;
      this.ws = null;
      try { ws.close(); } catch { /* noop */ }
    }
  }

  private startPings() {
    this.stopPings();
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return;
      this.lastPing = Date.now();
      this.send({ t: "ping", at: this.lastPing });
    }, 5000);
    // first ping right away
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.send({ t: "ping", at: Date.now() });
    }
  }

  private stopPings() {
    if (this.pingTimer) window.clearInterval(this.pingTimer);
    this.pingTimer = null;
  }
}
