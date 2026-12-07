import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import type { ClientMessage, ServerMessage } from "../shared/protocol.ts";
import { PROTOCOL_VERSION, TICK_HZ } from "../shared/protocol.ts";
import type { Role } from "../shared/types.ts";
import { randomMapId } from "../shared/maps.ts";
import { GameRoom } from "./room.ts";
import { handleReportRequest } from "./reports.ts";

const PORT = Number(process.env.PORT ?? 4321);
const PROD = process.argv.includes("--prod") || process.env.NODE_ENV === "production";
const rooms = new Map<string, GameRoom>();
const socketByPlayer = new Map<string, WebSocket>();
const tokenIndex = new Map<string, { code: string; playerId: string; expires: number }>();
const roomLastActive = new Map<string, number>();

interface Session {
  token: string;
  entered: boolean;
  roomCode?: string;
  playerId?: string;
  name?: string;
  messages: number;
  messageWindow: number;
  alive: boolean;
}

function randomToken(): string {
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

function newRoomCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  for (let attempt = 0; attempt < 200; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function safeSend(playerId: string, msg: ServerMessage) {
  const ws = socketByPlayer.get(playerId);
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // The close handler will clean up.
  }
}

function destroyRoom(code: string) {
  const room = rooms.get(code);
  if (room) room.destroy();
  rooms.delete(code);
  roomLastActive.delete(code);
}

function createRoom(
  hostId: string, practice = false, practiceRole: Role | null = null, mapId?: string,
): GameRoom {
  const code = newRoomCode();
  const room = new GameRoom(code, "", safeSend, () => roomLastActive.set(code, Date.now()), {
    practice,
    practiceRole: practiceRole ?? undefined,
    mapId,
  });
  room.hostId = hostId;
  rooms.set(code, room);
  roomLastActive.set(code, Date.now());
  return room;
}

function sendWelcome(ws: WebSocket, session: Session, playerId: string, name: string) {
  const welcome: ServerMessage = {
    t: "welcome",
    playerId,
    token: session.token,
    name,
    protocol: PROTOCOL_VERSION,
  };
  ws.send(JSON.stringify(welcome));
}

function joinRoom(ws: WebSocket, session: Session, room: GameRoom, name: string, existingToken?: string) {
  if (room.phase !== "lobby") throw new Error("That house is already sealed. Wait for the next match.");
  if (room.isFull) throw new Error("That house is full.");
  const player = room.addPlayer({ token: session.token, name, send: safeSend });
  session.entered = true;
  session.roomCode = room.code;
  session.playerId = player.id;
  session.name = player.name;
  socketByPlayer.set(player.id, ws);
  tokenIndex.set(session.token, {
    code: room.code,
    playerId: player.id,
    expires: Date.now() + 120_000,
  });
  sendWelcome(ws, session, player.id, player.name);
  room.broadcastRoom();
  void existingToken;
}

function enter(ws: WebSocket, session: Session, msg: Extract<ClientMessage, { t: "enter" }>) {
  if (session.entered) {
    ws.send(JSON.stringify({ t: "error", message: "You are already in a house." } satisfies ServerMessage));
    return;
  }
  const name = String(msg.name ?? "").trim().slice(0, 20) || "Guest";

  // Reconnection path: a token ties this browser back to its body in the house.
  if (msg.token) {
    const idx = tokenIndex.get(msg.token);
    if (!idx || idx.expires <= Date.now()) {
      throw new Error("That session has expired. Return to the menu.");
    }
    const room = rooms.get(idx.code);
    const player = room?.players.get(idx.playerId);
    if (!room || !player) {
      throw new Error("That house is no longer here.");
    }
    session.entered = true;
    session.roomCode = room.code;
    session.playerId = player.id;
    session.token = msg.token;
    session.name = name;
    socketByPlayer.set(player.id, ws);
    room.reattach(player.id, safeSend, name);
    tokenIndex.set(msg.token, {
      code: room.code,
      playerId: player.id,
      expires: Date.now() + 180_000,
    });
    sendWelcome(ws, session, player.id, player.name);
    ws.send(JSON.stringify({ t: "room", room: room.roomViewFor(player) } satisfies ServerMessage));
    if (room.phase !== "lobby") {
      ws.send(JSON.stringify({
        t: "match",
        role: player.role,
        seed: room.seed,
        entryName: room.entryName,
        practice: room.practice,
      } satisfies ServerMessage));
      ws.send(JSON.stringify({ t: "snapshot", snapshot: room.snapshotFor(player) }));
      const results = room.results;
      if (room.phase === "results" && results) ws.send(JSON.stringify(results));
    }
    room.broadcastRoom();
    return;
  }

  if (msg.code) {
    const code = String(msg.code).toUpperCase().trim();
    const room = rooms.get(code);
    if (!room) throw new Error("No house with that code.");
    joinRoom(ws, session, room, name, msg.token);
    return;
  }

  // New room (practice or private).
  if (msg.practice) {
    const role: Role = msg.role === "killer" ? "killer" : "survivor";
    // The room needs an id before it can be constructed with a host id; create
    // it empty, add the host, then make them the host.
    const room = createRoom("", true, role, msg.mapId ?? randomMapId());
    const player = room.addPlayer({ token: session.token, name, send: safeSend });
    room.hostId = player.id;
    session.entered = true;
    session.roomCode = room.code;
    session.playerId = player.id;
    session.name = player.name;
    socketByPlayer.set(player.id, ws);
    tokenIndex.set(session.token, { code: room.code, playerId: player.id, expires: Date.now() + 180_000 });
    sendWelcome(ws, session, player.id, player.name);
    room.broadcastRoom();
    room.autoStartPractice(role);
    return;
  }

  const room = createRoom("", false, null, msg.mapId);
  const player = room.addPlayer({ token: session.token, name, send: safeSend });
  room.hostId = player.id;
  session.entered = true;
  session.roomCode = room.code;
  session.playerId = player.id;
  session.name = player.name;
  socketByPlayer.set(player.id, ws);
  tokenIndex.set(session.token, { code: room.code, playerId: player.id, expires: Date.now() + 120_000 });
  sendWelcome(ws, session, player.id, player.name);
  room.broadcastRoom();
}

// ------------------------------------------------------------------ HTTP / Vite

const httpServer = createServer();
let vite: import("vite").ViteDevServer | null = null;
if (!PROD) {
  const { createServer: createViteServer } = await import("vite");
  vite = await createViteServer({
    root: "src/client",
    server: { middlewareMode: true, hmr: false },
    appType: "spa",
    logLevel: "warn",
  });
  httpServer.on("request", (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname === "/api/report") {
      void handleReportRequest(req, res);
      return;
    }
    vite!.middlewares(req, res, () => {
      res.statusCode = 404;
      res.end("Not found");
    });
  });
} else {
  const dist = resolve("dist/client");
  const mime: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".json": "application/json",
    ".woff2": "font/woff2",
  };
  httpServer.on("request", (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (url.pathname === "/api/report") {
      void handleReportRequest(req, res);
      return;
    }
    let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path === "/" || path === "\\") path = "/index.html";
    let file = join(dist, path);
    if (!file.startsWith(dist)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      if (!extname(file)) file = join(dist, "index.html");
      else {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
    }
    res.setHeader("Content-Type", mime[extname(file)] ?? "application/octet-stream");
    res.setHeader("Cache-Control", extname(file) === ".html" ? "no-store" : "public, max-age=3600");
    createReadStream(file).pipe(res);
  });
}

const wss = new WebSocketServer({ noServer: true });

httpServer.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

wss.on("connection", (ws) => {
  const session: Session = {
    token: randomToken(),
    entered: false,
    messages: 0,
    messageWindow: Date.now(),
    alive: true,
  };
  let lastPong = Date.now();
  ws.on("pong", () => { lastPong = Date.now(); });
  const heartbeat = setInterval(() => {
    if (Date.now() - lastPong > 45_000) {
      ws.terminate();
      return;
    }
    try { ws.ping(); } catch { /* closed */ }
  }, 20_000);

  ws.on("message", (raw) => {
    const size = Buffer.isBuffer(raw)
      ? raw.length
      : raw instanceof ArrayBuffer
        ? raw.byteLength
        : Array.isArray(raw)
          ? raw.reduce((n, b) => n + b.length, 0)
          : 0;
    if (size > 16_384) {
      ws.close(1009, "Message too large");
      return;
    }
    session.messages++;
    if (Date.now() - session.messageWindow > 1000) {
      session.messageWindow = Date.now();
      session.messages = 0;
    }
    if (session.messages > 150) return;
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object" || typeof msg.t !== "string") return;
    try {
      if (!session.entered) {
        if (msg.t === "enter") enter(ws, session, msg);
        return;
      }
      if (msg.t === "enter") return;
      if (msg.t === "leave") {
        leaveSession(ws, session, true);
        return;
      }
      if (!session.roomCode || !session.playerId) return;
      const room = rooms.get(session.roomCode);
      if (!room || !room.players.has(session.playerId)) return;
      room.handleMessage(session.playerId, msg);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Something went wrong.";
      ws.send(JSON.stringify({ t: "error", message: text } satisfies ServerMessage));
    }
  });

  ws.on("close", () => {
    clearInterval(heartbeat);
    if (session.entered) leaveSession(ws, session);
  });
});

function leaveSession(ws: WebSocket, session: Session, explicit = false) {
  if (!session.entered) return;
  const { roomCode, playerId } = session;
  if (roomCode && playerId) {
    const room = rooms.get(roomCode);
    if (room) {
      // A reload can attach the new socket before the old one finishes
      // closing. Only the socket that currently owns the body may detach it.
      if (socketByPlayer.get(playerId) && socketByPlayer.get(playerId) !== ws) {
        session.entered = false;
        session.roomCode = undefined;
        session.playerId = undefined;
        return;
      }
      socketByPlayer.delete(playerId);
      room.removePlayer(playerId, explicit && room.phase === "lobby");
      roomLastActive.set(roomCode, Date.now());
      if (explicit) {
        tokenIndex.delete(session.token);
      } else if (room.players.has(playerId)) {
        // A socket close is a temporary absence: keep the token alive for at
        // least as long as the body grace period.
        tokenIndex.set(session.token, {
          code: room.code,
          playerId,
          expires: Date.now() + 180_000,
        });
      } else {
        tokenIndex.delete(session.token);
      }
      if (room.humanCount === 0) {
        // Keep an empty room briefly for reconnects, but don't leak memory.
        setTimeout(() => {
          const r = rooms.get(roomCode);
          if (r && r.humanCount === 0) destroyRoom(roomCode);
        }, 30_000).unref();
      }
    }
  }
  session.entered = false;
  session.roomCode = undefined;
  session.playerId = undefined;
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: "left" } satisfies ServerMessage));
}

// ------------------------------------------------------------------ loop

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const [code, room] of rooms) {
    try {
      room.tick(dt);
    } catch (err) {
      console.error(`[room ${code}] tick error`, err);
    }
    if (room.isDestroyed) {
      destroyRoom(code);
      continue;
    }
    const noHumans = room.humanCount === 0;
    const inactive = Date.now() - (roomLastActive.get(code) ?? Date.now()) > 120_000;
    if (noHumans && inactive) destroyRoom(code);
  }
  // Expire stale reconnect tokens.
  const t = Date.now();
  for (const [token, idx] of tokenIndex) {
    if (idx.expires < t) tokenIndex.delete(token);
  }
}, 1000 / TICK_HZ);

setInterval(() => {
  for (const [token, idx] of tokenIndex) {
    const room = rooms.get(idx.code);
    if (!room) {
      tokenIndex.delete(token);
      continue;
    }
    idx.expires = Math.max(idx.expires, Date.now() + 60_000);
  }
}, 60_000);

httpServer.listen(PORT, "0.0.0.0", () => {
  const mode = PROD ? "production" : "development";
  console.log(`\n  HUSH: THE LAST HOUSE\n  ${mode} — http://localhost:${PORT}\n`);
});

process.on("SIGINT", () => {
  console.log("\nClosing the house.");
  process.exit(0);
});
