import {
  DOORS, FURNITURE, HIDE_SPOTS, LIGHTS, PALETTES, ROOMS, ROOM_BY_ID, WINDOWS,
} from "../shared/map.ts";
import { getMapGeometry, WALLS, wallRect } from "../shared/geometry.ts";
import { RESIDENCE_MAP } from "../shared/maps.ts";
import type { Furniture, MapDefinition, MapTheme, Room } from "../shared/types.ts";

export const MAP_IMAGE = { x0: -420, y0: -520, w: 3400, h: 2220 };

const TONES: Record<string, string> = {
  dark: "#3b3026",
  light: "#a99a82",
  red: "#6d3f36",
  green: "#4d5a47",
  blue: "#3f4d5c",
  brass: "#9b7b43",
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function shade(hex: string, amount: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (num & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, blur = 12, alpha = 0.28) {
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${alpha})`;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function floorBase(room: Room): string {
  switch (room.floor) {
    case "oak": return "#826444";
    case "walnut": return "#5d4632";
    case "tile": return "#aaa394";
    case "marble": return "#c4bdae";
    case "carpet": return "#6b6458";
    case "concrete": return "#575751";
    case "slate": return "#50564f";
    case "stone": return "#9c9382";
    default: return "#6a5a45";
  }
}

function drawFloor(ctx: CanvasRenderingContext2D, room: Room, rng: () => number) {
  const base = floorBase(room);
  ctx.save();
  ctx.beginPath();
  ctx.rect(room.x, room.y, room.w, room.h);
  ctx.clip();
  ctx.fillStyle = base;
  ctx.fillRect(room.x, room.y, room.w, room.h);

  if (room.floor === "oak" || room.floor === "walnut") {
    const plank = room.floor === "walnut" ? 17 : 22;
    for (let y = room.y; y < room.y + room.h; y += plank) {
      const offset = (Math.floor((y - room.y) / plank) % 3) * 47;
      ctx.strokeStyle = "rgba(0,0,0,0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(room.x, y);
      ctx.lineTo(room.x + room.w, y);
      ctx.stroke();
      for (let x = room.x - 40 + offset; x < room.x + room.w; x += 110 + rng() * 70) {
        ctx.strokeStyle = "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, Math.min(y + plank, room.y + room.h));
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(255,230,190,${0.012 + rng() * 0.025})`;
      ctx.fillRect(room.x, y + 1, room.w, plank - 1);
    }
    // grain
    for (let i = 0; i < (room.w * room.h) / 4200; i++) {
      const x = room.x + rng() * room.w;
      const y = room.y + rng() * room.h;
      ctx.strokeStyle = `rgba(20,12,6,${0.05 + rng() * 0.08})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 18, y + 2, x + 35, y - 2, x + 52 + rng() * 30, y + 1);
      ctx.stroke();
    }
  } else if (room.floor === "tile" || room.floor === "stone" || room.floor === "slate") {
    const size = room.floor === "stone" ? 52 : 34;
    ctx.strokeStyle = "rgba(35,33,28,0.28)";
    ctx.lineWidth = 1.2;
    for (let x = room.x + size; x < room.x + room.w; x += size) {
      ctx.beginPath(); ctx.moveTo(x, room.y); ctx.lineTo(x, room.y + room.h); ctx.stroke();
    }
    for (let y = room.y + size; y < room.y + room.h; y += size) {
      ctx.beginPath(); ctx.moveTo(room.x, y); ctx.lineTo(room.x + room.w, y); ctx.stroke();
    }
    for (let i = 0; i < (room.w * room.h) / 2400; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rng() * 0.03})`;
      ctx.fillRect(room.x + rng() * room.w, room.y + rng() * room.h, 2, 1);
    }
  } else if (room.floor === "marble") {
    const g = ctx.createLinearGradient(room.x, room.y, room.x + room.w, room.y + room.h);
    g.addColorStop(0, "rgba(255,255,255,0.16)");
    g.addColorStop(0.5, "rgba(0,0,0,0.06)");
    g.addColorStop(1, "rgba(255,255,255,0.08)");
    ctx.fillStyle = g;
    ctx.fillRect(room.x, room.y, room.w, room.h);
    for (let i = 0; i < 8; i++) {
      const sx = room.x + rng() * room.w;
      const sy = room.y + rng() * room.h;
      ctx.strokeStyle = `rgba(70,64,55,${0.08 + rng() * 0.1})`;
      ctx.lineWidth = 0.8 + rng();
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(sx + 40, sy + 20, sx + 55, sy - 25, sx + 120, sy + 8);
      ctx.stroke();
    }
  } else if (room.floor === "concrete") {
    for (let i = 0; i < 26; i++) {
      const x = room.x + rng() * room.w;
      const y = room.y + rng() * room.h;
      const r = 8 + rng() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${0.03 + rng() * 0.05})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(room.x + room.w * 0.55, room.y);
    ctx.lineTo(room.x + room.w * 0.55, room.y + room.h);
    ctx.stroke();
  } else {
    for (let i = 0; i < (room.w * room.h) / 180; i++) {
      ctx.fillStyle = `rgba(${rng() > 0.5 ? "255,255,255" : "0,0,0"},${0.015 + rng() * 0.035})`;
      ctx.fillRect(room.x + rng() * room.w, room.y + rng() * room.h, 1.4, 1.9);
    }
  }

  // ambient occlusion at the edges
  const edge = ctx.createLinearGradient(room.x, room.y, room.x + 26, room.y + 26);
  edge.addColorStop(0, "rgba(0,0,0,0.18)");
  edge.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = edge;
  ctx.fillRect(room.x, room.y, room.w, 26);
  ctx.save();
  ctx.translate(room.x + room.w, room.y);
  ctx.rotate(Math.PI / 2);
  ctx.fillRect(0, 0, room.h, 26);
  ctx.restore();
  ctx.restore();
}

function drawRug(ctx: CanvasRenderingContext2D, f: Furniture, rng: () => number) {
  const tone = TONES[f.tone ?? "red"] ?? TONES.red;
  ctx.save();
  rr(ctx, f.x, f.y, f.w, f.h, 4);
  ctx.fillStyle = shade(tone, -8);
  ctx.globalAlpha = 0.8;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = `rgba(232,220,196,${0.22})`;
  ctx.lineWidth = 2;
  rr(ctx, f.x + 6, f.y + 6, f.w - 12, f.h - 12, 2);
  ctx.stroke();
  ctx.strokeStyle = `rgba(0,0,0,0.18)`;
  ctx.lineWidth = 1;
  rr(ctx, f.x + 12, f.y + 12, f.w - 24, f.h - 24, 1);
  ctx.stroke();
  // border diamonds
  const step = 24;
  ctx.fillStyle = "rgba(230,216,190,0.12)";
  for (let x = f.x + 18; x < f.x + f.w - 12; x += step) {
    const y = f.y + 14;
    ctx.beginPath(); ctx.moveTo(x, y - 3); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 3); ctx.lineTo(x - 4, y); ctx.fill();
    const y2 = f.y + f.h - 14;
    ctx.beginPath(); ctx.moveTo(x, y2 - 3); ctx.lineTo(x + 4, y2); ctx.lineTo(x, y2 + 3); ctx.lineTo(x - 4, y2); ctx.fill();
  }
  // fringe
  ctx.strokeStyle = "rgba(230,216,190,0.28)";
  ctx.lineWidth = 1;
  for (let x = f.x + 4; x < f.x + f.w - 2; x += 5) {
    ctx.beginPath(); ctx.moveTo(x, f.y + f.h - 2); ctx.lineTo(x + (rng() - 0.5) * 2, f.y + f.h + 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, f.y + 2); ctx.lineTo(x + (rng() - 0.5) * 2, f.y - 3); ctx.stroke();
  }
  ctx.restore();
}

function drawFurniture(ctx: CanvasRenderingContext2D, f: Furniture, rng: () => number) {
  const tone = TONES[f.tone ?? "dark"] ?? TONES.dark;
  const solid = f.solid !== false;
  if (f.type === "rug") return drawRug(ctx, f, rng);
  if (solid) shadow(ctx, f.x, f.y, f.w, f.h, 9, 0.24);
  const x = f.x, y = f.y, w = f.w, h = f.h;

  switch (f.type) {
    case "bed": {
      ctx.fillStyle = "#4a3828";
      rr(ctx, x, y, w, h, 5); ctx.fill();
      ctx.fillStyle = "#d6cab2";
      rr(ctx, x + 5, y + 5, w - 10, h - 10, 3); ctx.fill();
      ctx.fillStyle = shade(tone, 18);
      rr(ctx, x + 5, y + h * 0.36, w - 10, h * 0.6, 3); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.1)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 8, y + h * 0.48); ctx.lineTo(x + w - 8, y + h * 0.48); ctx.stroke();
      ctx.fillStyle = "#efe5d2";
      rr(ctx, x + 12, y + 12, w * 0.38, h * 0.2, 8); ctx.fill();
      rr(ctx, x + w * 0.52, y + 12, w * 0.36, h * 0.2, 8); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      rr(ctx, x + w * 0.5 - 2, y + h * 0.45, 4, h * 0.47, 2); ctx.fill();
      // headboard
      ctx.fillStyle = "#34261c";
      rr(ctx, x + 4, y - 2, w - 8, 7, 2); ctx.fill();
      break;
    }
    case "wardrobe": {
      ctx.fillStyle = shade(tone, -12);
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 1;
      const vertical = h >= w;
      if (vertical) {
        ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3); ctx.lineTo(x + w / 2, y + h - 3); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(x + 3, y + h / 2); ctx.lineTo(x + w - 3, y + h / 2); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(232,220,196,0.12)";
      rr(ctx, x + 5, y + 5, w - 10, h - 10, 1); ctx.stroke();
      ctx.fillStyle = "rgba(216,186,120,0.55)";
      if (vertical) {
        ctx.fillRect(x + w / 2 - 5, y + h / 2 - 2, 2, 7);
        ctx.fillRect(x + w / 2 + 3, y + h / 2 - 2, 2, 7);
      } else {
        ctx.fillRect(x + w / 2 - 2, y + h / 2 - 5, 7, 2);
        ctx.fillRect(x + w / 2 - 2, y + h / 2 + 3, 7, 2);
      }
      break;
    }
    case "cabinet":
    case "sideboard":
    case "buffet": {
      ctx.fillStyle = shade(tone, -4);
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      rr(ctx, x + 4, y + 4, w - 8, h - 8, 1); ctx.stroke();
      ctx.fillStyle = "rgba(216,186,120,0.5)";
      ctx.fillRect(x + w / 2 - 2, y + h / 2 - 5, 4, 10);
      break;
    }
    case "dresser": {
      ctx.fillStyle = shade(tone, 6);
      rr(ctx, x, y, w, h, 2); ctx.fill();
      const n = w > h ? 3 : 2;
      for (let i = 1; i < n; i++) {
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        const yy = y + (h / n) * i;
        ctx.beginPath(); ctx.moveTo(x + 3, yy); ctx.lineTo(x + w - 3, yy); ctx.stroke();
      }
      ctx.fillStyle = "rgba(216,186,120,0.45)";
      for (let i = 0; i < n; i++) ctx.fillRect(x + w / 2 - 5, y + (h / n) * i + h / n / 2 - 1, 10, 2);
      break;
    }
    case "desk": {
      ctx.fillStyle = "#5b432f";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.fillStyle = "rgba(225,213,190,0.85)";
      ctx.fillRect(x + 9, y + 8, Math.min(46, w * 0.38), 26);
      ctx.strokeStyle = "rgba(120,110,96,0.4)";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 12, y + 14 + i * 5);
        ctx.lineTo(x + 12 + Math.min(36, w * 0.3), y + 14 + i * 5);
        ctx.stroke();
      }
      ctx.fillStyle = "#c39b56";
      ctx.beginPath(); ctx.arc(x + w - 18, y + 16, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.moveTo(x + w - 18, y + 16); ctx.lineTo(x + w - 12, y + 6); ctx.stroke();
      break;
    }
    case "sofa":
    case "armchair": {
      const horizontal = w >= h;
      ctx.fillStyle = shade(tone, -12);
      rr(ctx, x, y, w, h, Math.min(10, w / 4)); ctx.fill();
      ctx.fillStyle = tone;
      rr(ctx, x + 5, y + 5, w - 10, h - 10, Math.min(7, w / 5)); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.09)";
      if (horizontal) {
        rr(ctx, x + 12, y + 10, w - 24, h * 0.32, 5); ctx.fill();
        rr(ctx, x + 12, y + h * 0.52, w - 24, h * 0.3, 5); ctx.fill();
      } else {
        rr(ctx, x + 10, y + 12, w * 0.32, h - 24, 5); ctx.fill();
        rr(ctx, x + w * 0.52, y + 12, w * 0.3, h - 24, 5); ctx.fill();
      }
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      if (horizontal) { ctx.moveTo(x + 8, y + 5); ctx.lineTo(x + 8, y + h - 5); ctx.moveTo(x + w - 8, y + 5); ctx.lineTo(x + w - 8, y + h - 5); }
      else { ctx.moveTo(x + 5, y + 8); ctx.lineTo(x + w - 5, y + 8); ctx.moveTo(x + 5, y + h - 8); ctx.lineTo(x + w - 5, y + h - 8); }
      ctx.stroke();
      break;
    }
    case "chair":
    case "diningChair": {
      ctx.fillStyle = shade(tone, 8);
      rr(ctx, x, y, w, h, 5); ctx.fill();
      ctx.strokeStyle = "rgba(232,220,196,0.18)";
      rr(ctx, x + 4, y + 4, w - 8, h - 8, 3); ctx.stroke();
      break;
    }
    case "coffeeTable":
    case "diningTable":
    case "foldingTable": {
      ctx.fillStyle = "#5a412c";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "rgba(255,235,200,0.08)";
      rr(ctx, x + 4, y + 4, w - 8, h - 8, 2); ctx.fill();
      if (f.type === "diningTable") {
        ctx.fillStyle = "rgba(230,220,200,0.5)";
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.arc(x + 18 + (i % 2) * (w - 36), y + 18 + Math.floor(i / 2) * (h - 36), 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(220,200,150,0.7)";
        ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = "rgba(220,205,180,0.8)";
        ctx.fillRect(x + 12, y + 12, Math.min(30, w / 3), 20);
        ctx.fillStyle = "rgba(210,185,130,0.6)";
        ctx.beginPath(); ctx.arc(x + w - 16, y + h - 14, 4, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "island": {
      ctx.fillStyle = "#3a2f25";
      rr(ctx, x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = "#b8b1a1";
      rr(ctx, x + 3, y + 3, w - 6, h - 6, 3); ctx.fill();
      ctx.fillStyle = "#6b736f";
      rr(ctx, x + w * 0.6, y + h * 0.25, w * 0.22, h * 0.5, 4); ctx.fill();
      ctx.strokeStyle = "rgba(220,220,210,0.35)";
      rr(ctx, x + w * 0.62, y + h * 0.28, w * 0.18, h * 0.42, 3); ctx.stroke();
      ctx.fillStyle = "#a78a5a";
      ctx.fillRect(x + 16, y + h * 0.32, 34, 20);
      ctx.fillStyle = "rgba(110,139,78,0.9)";
      ctx.beginPath(); ctx.arc(x + 27, y + h * 0.32, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 39, y + h * 0.32, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "counter":
    case "stools": {
      if (f.type === "stools") {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = "#6f5a3f";
          ctx.beginPath(); ctx.arc(x + 20 + i * 55, y + h / 2, 10, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "rgba(0,0,0,0.25)";
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#4b3a2b";
        rr(ctx, x, y, w, h, 2); ctx.fill();
        ctx.fillStyle = "#aca394";
        if (w > h) rr(ctx, x, y, w, h * 0.72, 2);
        else rr(ctx, x, y, w * 0.72, h, 2);
        ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        if (w > h) {
          for (let i = 0; i < Math.floor(w / 80); i++) ctx.fillRect(x + 20 + i * 80, y + 8, 1, h - 16);
        } else {
          for (let i = 0; i < Math.floor(h / 80); i++) ctx.fillRect(x + 8, y + 20 + i * 80, w - 16, 1);
        }
        // sink
        if (w > 120) {
          ctx.fillStyle = "#8f9691";
          rr(ctx, x + w * 0.45, y + h * 0.18, 44, h * 0.4, 5); ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.3)";
          ctx.stroke();
        }
      }
      break;
    }
    case "fridge": {
      ctx.fillStyle = "#7d827d";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#9aa19a";
      rr(ctx, x + 3, y + 3, w - 6, h * 0.44, 2); ctx.fill();
      rr(ctx, x + 3, y + h * 0.5, w - 6, h * 0.47, 2); ctx.fill();
      ctx.fillStyle = "rgba(40,45,40,0.5)";
      ctx.fillRect(x + w - 13, y + 12, 2, h * 0.3);
      ctx.fillRect(x + w - 13, y + h * 0.56, 2, h * 0.3);
      break;
    }
    case "stove": {
      ctx.fillStyle = "#5a5e59";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.fillStyle = "#20231f";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + 20 + (i % 2) * (w - 40), y + 18 + Math.floor(i / 2) * (h - 36), 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(180,180,170,0.35)";
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(x + 20 + (i % 2) * (w - 40), y + 18 + Math.floor(i / 2) * (h - 36), 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "sink": {
      ctx.fillStyle = "#8e9691";
      rr(ctx, x, y, w, h, 4); ctx.fill();
      ctx.fillStyle = "#5b615c";
      rr(ctx, x + 8, y + 7, w - 16, h - 14, 6); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "pantryShelf": {
      ctx.fillStyle = "#4b3827";
      rr(ctx, x, y, w, h, 1); ctx.fill();
      ctx.fillStyle = "rgba(232,210,170,0.12)";
      ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
      ctx.fillStyle = "rgba(170,120,60,0.75)";
      const n = Math.floor((w > h ? w : h) / 9);
      for (let i = 0; i < n; i++) {
        const xx = w > h ? x + 5 + i * 9 : x + 5;
        const yy = w > h ? y + 5 : y + 5 + i * 9;
        ctx.fillRect(xx, yy, w > h ? 5 : w - 10, w > h ? h - 10 : 5);
      }
      break;
    }
    case "washer":
    case "dryer": {
      ctx.fillStyle = f.type === "washer" ? "#8a8f8b" : "#999c94";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#262a27";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(220,225,215,0.3)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(200,200,190,0.5)";
      ctx.fillRect(x + 6, y + 6, w - 12, 3);
      break;
    }
    case "bench": {
      ctx.fillStyle = "#4a3929";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.fillStyle = tone;
      rr(ctx, x + 4, y + 4, w - 8, h - 8, 2); ctx.fill();
      break;
    }
    case "locker": {
      ctx.fillStyle = shade(tone, -10);
      rr(ctx, x, y, w, h, 2); ctx.fill();
      const n = Math.max(2, Math.floor(w / 38));
      for (let i = 1; i < n; i++) {
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath(); ctx.moveTo(x + (w / n) * i, y + 3); ctx.lineTo(x + (w / n) * i, y + h - 3); ctx.stroke();
      }
      ctx.fillStyle = "rgba(200,180,130,0.4)";
      for (let i = 0; i < n; i++) ctx.fillRect(x + (w / n) * i + 5, y + h / 2 - 1, 2, 3);
      break;
    }
    case "shelves": {
      ctx.fillStyle = "#443327";
      rr(ctx, x, y, w, h, 1); ctx.fill();
      const horizontal = w > h;
      ctx.strokeStyle = "rgba(232,214,180,0.14)";
      const n = horizontal ? Math.max(2, Math.floor(w / 28)) : Math.max(2, Math.floor(h / 28));
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        if (horizontal) { ctx.moveTo(x + (w / n) * i, y + 2); ctx.lineTo(x + (w / n) * i, y + h - 2); }
        else { ctx.moveTo(x + 2, y + (h / n) * i); ctx.lineTo(x + w - 2, y + (h / n) * i); }
        ctx.stroke();
      }
      break;
    }
    case "car": {
      ctx.fillStyle = "#262923";
      rr(ctx, x + 5, y + 4, w - 10, h - 8, Math.min(22, w / 3)); ctx.fill();
      const body = ctx.createLinearGradient(x, y, x + w, y + h);
      body.addColorStop(0, shade(tone, 22));
      body.addColorStop(0.5, tone);
      body.addColorStop(1, shade(tone, -24));
      ctx.fillStyle = body;
      rr(ctx, x, y, w, h, Math.min(24, w / 3));
      ctx.fill();
      ctx.fillStyle = "rgba(12,18,22,0.82)";
      rr(ctx, x + w * 0.16, y + h * 0.18, w * 0.68, h * 0.17, 6); ctx.fill();
      rr(ctx, x + w * 0.16, y + h * 0.67, w * 0.68, h * 0.15, 6); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      rr(ctx, x + w * 0.2, y + h * 0.4, w * 0.6, h * 0.18, 4); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      for (const [wx, wy] of [[x + 5, y + 42], [x + w - 11, y + 42], [x + 5, y + h - 54], [x + w - 11, y + h - 54]]) {
        ctx.fillRect(wx, wy, 6, 14);
      }
      ctx.fillStyle = "rgba(235,225,190,0.55)";
      ctx.fillRect(x + 8, y + 4, 8, 3);
      ctx.fillRect(x + w - 16, y + 4, 8, 3);
      break;
    }
    case "toilet": {
      ctx.fillStyle = "#d7d2c5";
      rr(ctx, x + 6, y + 4, w - 12, h * 0.28, 3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.62, w * 0.32, h * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(80,80,70,0.35)";
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.62, w * 0.2, h * 0.21, 0, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "tub": {
      ctx.fillStyle = "#e0dacd";
      rr(ctx, x, y, w, h, Math.min(w, h) * 0.3); ctx.fill();
      ctx.fillStyle = "rgba(116,150,152,0.55)";
      rr(ctx, x + 8, y + 8, w - 16, h - 16, Math.min(w, h) * 0.25); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.2); ctx.lineTo(x + w * 0.4, y + h * 0.2); ctx.stroke();
      break;
    }
    case "shower": {
      ctx.fillStyle = "rgba(180,210,210,0.22)";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.strokeStyle = "rgba(220,240,240,0.45)";
      ctx.stroke();
      ctx.strokeStyle = "rgba(230,245,245,0.25)";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(x + 8 + i * 15, y + 5); ctx.lineTo(x + 24 + i * 15, y + h - 5); ctx.stroke();
      }
      ctx.fillStyle = "#888";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "vanity": {
      ctx.fillStyle = "#734e3c";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#c9c2b2";
      rr(ctx, x + 2, y + 2, w - 4, h - 4, 2); ctx.fill();
      ctx.fillStyle = "#8d9691";
      ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.min(w, h) * 0.22, Math.min(w, h) * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(60,70,66,0.5)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.14, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "plant": {
      const cx = x + w / 2;
      const cy = y + h / 2;
      ctx.fillStyle = "#5a4230";
      ctx.beginPath(); ctx.arc(cx, cy + h * 0.16, w * 0.27, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + rng() * 0.5;
        const len = w * (0.3 + rng() * 0.24);
        ctx.fillStyle = i % 2 ? "rgba(80,104,69,0.95)" : "rgba(65,86,58,0.95)";
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * len * 0.5, cy + Math.sin(a) * len * 0.5, len * 0.36, len * 0.15, a, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "console": {
      ctx.fillStyle = "#4e3928";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.3)";
      ctx.beginPath(); ctx.moveTo(x + 4, y + h / 2); ctx.lineTo(x + w - 4, y + h / 2); ctx.stroke();
      break;
    }
    case "fireplace": {
      ctx.fillStyle = "#767066";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#1b1713";
      rr(ctx, x + 7, y + 16, w - 14, h - 32, 3); ctx.fill();
      ctx.fillStyle = "rgba(255,120,50,0.5)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,200,100,0.45)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(230,220,196,0.12)";
      rr(ctx, x + 2, y + 2, w - 4, h - 4, 2); ctx.stroke();
      break;
    }
    case "tv": {
      ctx.fillStyle = "#161a18";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#0a0d0c";
      rr(ctx, x + 4, y + 3, w - 8, h - 6, 2); ctx.fill();
      ctx.strokeStyle = "rgba(150,180,200,0.12)";
      ctx.beginPath(); ctx.moveTo(x + 10, y + 6); ctx.lineTo(x + w * 0.4, y + 8); ctx.stroke();
      ctx.fillStyle = "#857a5e";
      ctx.fillRect(x + w / 2 - 12, y + h, 24, 4);
      break;
    }
    case "clock": {
      ctx.fillStyle = "#493222";
      rr(ctx, x, y, w, h, 2); ctx.fill();
      ctx.fillStyle = "#c9bfa9";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.24, w * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3b2c1e";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + h * 0.24); ctx.lineTo(x + w / 2, y + h * 0.12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + h * 0.24); ctx.lineTo(x + w / 2 + 7, y + h * 0.27); ctx.stroke();
      break;
    }
    case "windowSeat": {
      ctx.fillStyle = "#4b3a2a";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = tone;
      rr(ctx, x + 3, y + 3, w - 6, h - 6, 3); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.2)";
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo(x + (w / 4) * i, y + 5); ctx.lineTo(x + (w / 4) * i, y + h - 5); ctx.stroke();
      }
      break;
    }
    case "curtains": {
      ctx.fillStyle = tone;
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(x + (w / 5) * i, y, w / 5 - 1, h);
      }
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      for (let i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.moveTo(x + (w / 5) * i + 2, y + 2); ctx.lineTo(x + (w / 5) * i + 2, y + h - 2); ctx.stroke();
      }
      break;
    }
    case "boxes": {
      ctx.fillStyle = "#a58b63";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(70,50,30,0.45)";
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
      ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
      ctx.fillStyle = "rgba(240,225,190,0.4)";
      ctx.fillRect(x + w * 0.2, y + h * 0.24, w * 0.6, 5);
      break;
    }
    case "coatRack": {
      ctx.strokeStyle = "#6c563e";
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y + h); ctx.lineTo(x + w / 2, y + 5); ctx.stroke();
      ctx.fillStyle = "#4e3d2b";
      ctx.beginPath(); ctx.arc(x + w / 2, y + 5, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "sideTable": {
      ctx.fillStyle = "#5a432e";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "lamp": {
      ctx.fillStyle = "rgba(255,215,150,0.28)";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#d8c39a";
      ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w * 0.42, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "phone": {
      ctx.fillStyle = "#1a1a17";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "#a8a292";
      ctx.fillRect(x + w * 0.18, y + h * 0.3, w * 0.64, h * 0.16);
      break;
    }
    case "mirror": {
      ctx.fillStyle = "rgba(190,210,208,0.35)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(230,240,235,0.3)";
      ctx.strokeRect(x, y, w, h);
      break;
    }
    case "barCart": {
      ctx.fillStyle = "#5b452f";
      rr(ctx, x, y, w, h, 3); ctx.fill();
      ctx.fillStyle = "rgba(220,200,160,0.3)";
      ctx.fillRect(x + 4, y + 6, w - 8, 3);
      ctx.fillStyle = "rgba(110,150,100,0.9)";
      ctx.fillRect(x + 8, y + h * 0.4, 6, 14);
      ctx.fillStyle = "rgba(170,80,60,0.9)";
      ctx.fillRect(x + 20, y + h * 0.45, 6, 10);
      break;
    }
    case "easel": {
      ctx.strokeStyle = "#6b533a";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + 4, y + h); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w - 4, y + h); ctx.stroke();
      ctx.fillStyle = "#d8cdb4";
      ctx.fillRect(x + w * 0.2, y + h * 0.2, w * 0.6, h * 0.45);
      break;
    }
    case "crib": {
      ctx.strokeStyle = "#6f563c";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath(); ctx.moveTo(x + (w / 6) * i, y); ctx.lineTo(x + (w / 6) * i, y + h); ctx.stroke();
      }
      break;
    }
    default: {
      ctx.fillStyle = shade(tone, 4);
      rr(ctx, x, y, w, h, 2); ctx.fill();
      break;
    }
  }
}

function drawLawn(ctx: CanvasRenderingContext2D, rng: () => number) {
  const { x0, y0, w, h } = MAP_IMAGE;
  const base = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  base.addColorStop(0, "#263222");
  base.addColorStop(0.5, "#2b3824");
  base.addColorStop(1, "#202a1e");
  ctx.fillStyle = base;
  ctx.fillRect(x0, y0, w, h);

  for (let i = 0; i < 650; i++) {
    const x = x0 + rng() * w;
    const y = y0 + rng() * h;
    const r = 12 + rng() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rng() > 0.55 ? "103,122,80" : "13,22,15"},${0.02 + rng() * 0.08})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // mown stripes
  ctx.strokeStyle = "rgba(160,180,130,0.035)";
  ctx.lineWidth = 26;
  for (let x = x0 - 300; x < x0 + w + 300; x += 74) {
    ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + 340, y0 + h); ctx.stroke();
  }

  // long beds along the south and west
  const beds: [number, number, number, number][] = [
    [840, 1360, 520, 170], [1450, 1360, 420, 160], [250, 1350, 420, 190],
    [60, 260, 120, 760], [2360, 160, 190, 680], [720, 40, 300, 140],
  ];
  for (const [bx, by, bw, bh] of beds) {
    ctx.fillStyle = "#2c2a1e";
    rr(ctx, bx, by, bw, bh, 30); ctx.fill();
    for (let i = 0; i < 30; i++) {
      const x = bx + 10 + rng() * (bw - 20);
      const y = by + 10 + rng() * (bh - 20);
      ctx.fillStyle = ["rgba(113,86,70,0.55)", "rgba(86,104,70,0.55)", "rgba(143,111,94,0.45)", "rgba(188,170,135,0.22)"][Math.floor(rng() * 4)];
      ctx.beginPath();
      ctx.arc(x, y, 4 + rng() * 11, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // driveway
  const drive = ctx.createLinearGradient(1850, 1300, 2500, 1700);
  drive.addColorStop(0, "#3f423e");
  drive.addColorStop(1, "#2f332f");
  ctx.fillStyle = drive;
  ctx.beginPath();
  ctx.moveTo(1960, 1280); ctx.lineTo(2500, 1280); ctx.lineTo(2540, 1940); ctx.lineTo(1980, 1940);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(220,225,215,0.06)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 20; i++) {
    ctx.beginPath();
    ctx.moveTo(1990 + i * 26, 1300);
    ctx.lineTo(2010 + i * 26, 1900);
    ctx.stroke();
  }

  // stone path to front door
  ctx.fillStyle = "#6c6858";
  ctx.beginPath();
  ctx.moveTo(1205, 1320); ctx.lineTo(1295, 1320); ctx.lineTo(1315, 1670); ctx.lineTo(1180, 1670);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const y = 1330 + i * 29;
    ctx.strokeStyle = "rgba(40,40,34,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(1198 + i * 1.5, y); ctx.lineTo(1302, y); ctx.stroke();
  }

  // patio at north
  ctx.fillStyle = "#6f6a5d";
  rr(ctx, 860, -100, 1010, 420, 18); ctx.fill();
  ctx.strokeStyle = "rgba(35,35,28,0.35)";
  ctx.lineWidth = 1;
  for (let x = 880; x < 1860; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, -80); ctx.lineTo(x, 300); ctx.stroke();
  }
  for (let y = -80; y < 300; y += 44) {
    ctx.beginPath(); ctx.moveTo(880, y); ctx.lineTo(1840, y); ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,240,210,0.035)";
  ctx.fillRect(880, -60, 960, 40);

  // pool
  ctx.fillStyle = "#b7a88c";
  rr(ctx, 1090, -280, 500, 230, 42); ctx.fill();
  const pool = ctx.createLinearGradient(1120, -260, 1540, -80);
  pool.addColorStop(0, "#315c64");
  pool.addColorStop(0.55, "#4e8d92");
  pool.addColorStop(1, "#2b535c");
  ctx.fillStyle = pool;
  rr(ctx, 1110, -260, 460, 190, 30); ctx.fill();
  ctx.strokeStyle = "rgba(200,240,240,0.18)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.ellipse(1140 + rng() * 400, -240 + rng() * 150, 15 + rng() * 30, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(1094, -286, 492, 8);

  // pool loungers and outdoor furniture
  ctx.fillStyle = "#8a7a5c";
  for (let i = 0; i < 3; i++) {
    rr(ctx, 1160 + i * 100, -40, 62, 26, 4); ctx.fill();
  }
  ctx.fillStyle = "#5c5038";
  rr(ctx, 1600, 30, 130, 70, 5); ctx.fill();
  ctx.strokeStyle = "rgba(230,220,190,0.2)";
  rr(ctx, 1608, 38, 114, 54, 3); ctx.stroke();

  // front porch
  ctx.fillStyle = "#7a7464";
  rr(ctx, 1150, 1320, 220, 130, 4); ctx.fill();
  ctx.strokeStyle = "rgba(40,40,34,0.45)";
  for (let x = 1170; x < 1370; x += 34) {
    ctx.beginPath(); ctx.moveTo(x, 1320); ctx.lineTo(x, 1450); ctx.stroke();
  }
  ctx.fillStyle = "#3c3b33";
  ctx.fillRect(1140, 1450, 240, 12);

  // trees and shrubs around the frame
  const treeSpots: [number, number, number][] = [
    [-180, 180, 120], [-140, 720, 150], [80, 1200, 100], [-40, 1600, 170],
    [300, 1620, 120], [700, 1700, 160], [1500, 1740, 180], [1900, 1730, 130],
    [2450, 1550, 160], [2580, 900, 180], [2540, 300, 130], [2280, 40, 120],
    [1880, -380, 160], [800, -420, 150], [340, -300, 180], [2700, 1420, 120],
  ];
  for (const [tx, ty, rad] of treeSpots) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath(); ctx.ellipse(tx + 20, ty + 24, rad * 0.9, rad * 0.5, 0.6, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * rad * 0.72;
      ctx.fillStyle = ["rgba(47,68,43,0.95)", "rgba(58,80,50,0.92)", "rgba(38,57,37,0.95)", "rgba(74,94,60,0.7)"][Math.floor(rng() * 4)];
      ctx.beginPath();
      ctx.ellipse(tx + Math.cos(a) * r, ty + Math.sin(a) * r, rad * (0.23 + rng() * 0.22), rad * (0.16 + rng() * 0.18), a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // hedge line behind the front garden
  for (let x = 700; x < 1880; x += 28) {
    ctx.fillStyle = `rgba(${34 + Math.floor(rng() * 18)},${53 + Math.floor(rng() * 18)},${37 + Math.floor(rng() * 12)},0.95)`;
    ctx.beginPath();
    ctx.ellipse(x, 1570 + Math.sin(x * 0.02) * 10, 20, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // scattered flowers
  for (let i = 0; i < 120; i++) {
    const x = 600 + rng() * 1500;
    const y = 1450 + rng() * 210;
    if (x > 1150 && x < 1400 && y < 1500) continue;
    ctx.fillStyle = ["rgba(170,120,140,0.5)", "rgba(200,180,140,0.4)", "rgba(140,160,110,0.45)"][Math.floor(rng() * 3)];
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawRugLayer(ctx: CanvasRenderingContext2D, rng: () => number) {
  for (const f of FURNITURE) {
    if (f.type === "rug") drawFurniture(ctx, f, rng);
  }
}

function drawFurnitureLayer(ctx: CanvasRenderingContext2D, rng: () => number) {
  const sorted = [...FURNITURE]
    .filter((f) => f.type !== "rug" && f.type !== "curtains")
    .sort((a, b) => (a.y + a.h) - (b.y + b.h));
  for (const f of sorted) drawFurniture(ctx, f, rng);
}

function drawWalls(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.lineCap = "square";
  // Deep shadow
  ctx.strokeStyle = "rgba(0,0,0,0.42)";
  ctx.lineWidth = 32;
  ctx.beginPath();
  for (const w of WALLS) { ctx.moveTo(w.x1 + 4, w.y1 + 10); ctx.lineTo(w.x2 + 4, w.y2 + 10); }
  ctx.stroke();
  // Outer mass
  ctx.strokeStyle = "#24221d";
  ctx.lineWidth = 26;
  ctx.beginPath();
  for (const w of WALLS) { ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); }
  ctx.stroke();
  // Plaster face
  ctx.strokeStyle = "#403b31";
  ctx.lineWidth = 18;
  ctx.beginPath();
  for (const w of WALLS) { ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); }
  ctx.stroke();
  // Highlight
  ctx.strokeStyle = "rgba(220,205,175,0.12)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const w of WALLS) {
    if (w.y1 === w.y2) { ctx.moveTo(w.x1, w.y1 - 7); ctx.lineTo(w.x2, w.y2 - 7); }
    else { ctx.moveTo(w.x1 - 7, w.y1); ctx.lineTo(w.x2 - 7, w.y2); }
  }
  ctx.stroke();
  ctx.restore();

  // thresholds
  ctx.save();
  for (const d of DOORS) {
    if (d.roomB === "outside") continue;
    ctx.strokeStyle = "rgba(85,64,42,0.85)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    if (d.orient === "h") { ctx.moveTo(d.x - d.width / 2, d.y); ctx.lineTo(d.x + d.width / 2, d.y); }
    else { ctx.moveTo(d.x, d.y - d.width / 2); ctx.lineTo(d.x, d.y + d.width / 2); }
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,220,196,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawWindows(ctx: CanvasRenderingContext2D) {
  ctx.save();
  for (const win of WINDOWS) {
    const w = win.width;
    ctx.save();
    if (win.orient === "h") {
      ctx.translate(win.x, win.y);
      ctx.fillStyle = "rgba(180,205,205,0.45)";
      ctx.fillRect(-w / 2, -5, w, 10);
      ctx.fillStyle = "rgba(225,238,230,0.25)";
      ctx.fillRect(-w / 2 + 2, -4, w - 4, 3);
      ctx.strokeStyle = "rgba(40,36,30,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -7, w, 14);
      ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, 7); ctx.stroke();
      if (win.tall) { ctx.beginPath(); ctx.moveTo(-w / 4, -7); ctx.lineTo(-w / 4, 7); ctx.moveTo(w / 4, -7); ctx.lineTo(w / 4, 7); ctx.stroke(); }
      ctx.fillStyle = "rgba(230,245,250,0.18)";
      ctx.fillRect(-w / 2 + 3, -4, 12, 2);
    } else {
      ctx.translate(win.x, win.y);
      ctx.fillStyle = "rgba(180,205,205,0.45)";
      ctx.fillRect(-5, -w / 2, 10, w);
      ctx.fillStyle = "rgba(225,238,230,0.25)";
      ctx.fillRect(-4, -w / 2 + 2, 3, w - 4);
      ctx.strokeStyle = "rgba(40,36,30,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -w / 2, 14, w);
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke();
      if (win.tall) { ctx.beginPath(); ctx.moveTo(-7, -w / 4); ctx.lineTo(7, -w / 4); ctx.moveTo(-7, w / 4); ctx.lineTo(7, w / 4); ctx.stroke(); }
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawCurtains(ctx: CanvasRenderingContext2D, rng: () => number) {
  for (const f of FURNITURE) if (f.type === "curtains") drawFurniture(ctx, f, rng);
}

function drawWallArt(ctx: CanvasRenderingContext2D, rng: () => number) {
  const art: { x: number; y: number; w: number; h: number; vert?: boolean }[] = [
    { x: 510, y: 190, w: 44, h: 30 }, { x: 860, y: 652, w: 36, h: 26 },
    { x: 1160, y: 890, w: 40, h: 28 }, { x: 1430, y: 860, w: 46, h: 30 },
    { x: 1770, y: 700, w: 36, h: 26 }, { x: 2040, y: 350, w: 28, h: 40, vert: true },
    { x: 1160, y: 1250, w: 34, h: 24 }, { x: 940, y: 1010, w: 34, h: 24 },
    { x: 1760, y: 240, w: 28, h: 36, vert: true }, { x: 2090, y: 225, w: 34, h: 24 },
  ];
  for (const a of art) {
    ctx.save();
    ctx.translate(a.x, a.y);
    if (a.vert) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.fillRect(4, 5, a.w, a.h);
    ctx.fillStyle = "#6d573d";
    ctx.fillRect(0, 0, a.w, a.h);
    ctx.fillStyle = "#d1c5aa";
    ctx.fillRect(3, 3, a.w - 6, a.h - 6);
    ctx.fillStyle = ["rgba(58,73,60,0.6)", "rgba(90,58,45,0.55)", "rgba(76,86,100,0.5)"][Math.floor(rng() * 3)];
    ctx.fillRect(7, 7, a.w - 14, a.h - 14);
    ctx.restore();
  }
}

function drawFixtures(ctx: CanvasRenderingContext2D) {
  for (const l of LIGHTS) {
    if (l.kind === "pool" || l.kind === "porch") continue;
    if (l.roomId === "outside") continue;
    ctx.save();
    ctx.translate(l.x, l.y);
    if (l.kind === "ceiling") {
      ctx.strokeStyle = "rgba(210,185,130,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * 12, Math.sin(a) * 12, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(235,210,160,0.6)"; ctx.fill();
      }
    } else if (l.kind === "sconce") {
      ctx.fillStyle = "rgba(230,200,150,0.35)";
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawGrime(ctx: CanvasRenderingContext2D, rng: () => number) {
  for (const room of ROOMS) {
    for (let i = 0; i < 20; i++) {
      const x = room.x + 12 + rng() * (room.w - 24);
      const y = room.y + 12 + rng() * (room.h - 24);
      ctx.fillStyle = `rgba(12,10,7,${0.02 + rng() * 0.05})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rng() * 14, 2 + rng() * 8, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const THEME_GROUND: Record<MapTheme, { base: string; light: string; path: string; lot: string }> = {
  residence: { base: "#263222", light: "#697a50", path: "#6c6858", lot: "#3a3d38" },
  school: { base: "#29342a", light: "#829069", path: "#797566", lot: "#454944" },
  office: { base: "#24282a", light: "#6c7774", path: "#777a78", lot: "#3a3d3d" },
  retail: { base: "#26292a", light: "#72736c", path: "#797a74", lot: "#393b3b" },
  clinic: { base: "#2b322d", light: "#77836f", path: "#8a887b", lot: "#444744" },
  hotel: { base: "#252f27", light: "#6d7c5e", path: "#8a826e", lot: "#3b3d38" },
};

function drawMapGround(ctx: CanvasRenderingContext2D, map: MapDefinition, rng: () => number) {
  const { x0, y0, w, h } = map.image;
  const palette = THEME_GROUND[map.theme] ?? THEME_GROUND.school;
  const base = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
  base.addColorStop(0, palette.base);
  base.addColorStop(0.55, shade(palette.base, 8));
  base.addColorStop(1, shade(palette.base, -6));
  ctx.fillStyle = base;
  ctx.fillRect(x0, y0, w, h);

  // Rough ground variation.
  for (let i = 0; i < 460; i++) {
    const x = x0 + rng() * w;
    const y = y0 + rng() * h;
    const r = 12 + rng() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${rng() > 0.5 ? "130,148,108" : "8,13,10"},${0.02 + rng() * 0.07})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // A parking apron / service yard for the building types that need one.
  if (map.theme === "office" || map.theme === "retail") {
    const minY = Math.min(...map.rooms.map((r) => r.y));
    ctx.fillStyle = palette.lot;
    ctx.fillRect(x0 + 80, minY - 310, w - 160, 250);
    ctx.strokeStyle = "rgba(230,235,224,0.07)";
    ctx.lineWidth = 2;
    for (let x = x0 + 140; x < x0 + w - 100; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, minY - 270);
      ctx.lineTo(x, minY - 70);
      ctx.stroke();
    }
  }

  // Paths and aprons outside every exterior door.
  for (const door of map.doors) {
    if (door.roomB !== "outside") continue;
    const room = map.rooms.find((r) => r.id === door.roomA);
    if (!room) continue;
    const out = 150;
    ctx.fillStyle = palette.path;
    if (door.orient === "h") {
      const dir = door.y <= room.y + 1 ? -1 : 1;
      ctx.fillRect(door.x - door.width * 0.75, dir < 0 ? door.y - out : door.y, door.width * 1.5, out);
    } else {
      const dir = door.x <= room.x + 1 ? -1 : 1;
      ctx.fillRect(dir < 0 ? door.x - out : door.x, door.y - door.width * 0.75, out, door.width * 1.5);
    }
    ctx.fillStyle = "rgba(255,235,195,0.04)";
    ctx.fillRect(door.x - 12, door.y - 12, 24, 24);
  }

  // Trees and hedges around the perimeter, never inside the building footprint.
  const minX = Math.min(...map.rooms.map((r) => r.x));
  const maxX = Math.max(...map.rooms.map((r) => r.x + r.w));
  const minY = Math.min(...map.rooms.map((r) => r.y));
  const maxY = Math.max(...map.rooms.map((r) => r.y + r.h));
  for (let i = 0; i < 90; i++) {
    const x = x0 + 80 + rng() * (w - 160);
    const y = y0 + 60 + rng() * (h - 120);
    if (x > minX - 40 && x < maxX + 40 && y > minY - 40 && y < maxY + 40) continue;
    const rad = 30 + rng() * 70;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.26)";
    ctx.beginPath();
    ctx.ellipse(x + 14, y + 16, rad * 0.8, rad * 0.42, 0.7, 0, Math.PI * 2);
    ctx.fill();
    for (let j = 0; j < 16; j++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * rad * 0.7;
      ctx.fillStyle = ["rgba(43,61,42,0.95)", "rgba(55,75,48,0.95)", "rgba(33,48,35,0.96)"][Math.floor(rng() * 3)];
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, rad * (0.2 + rng() * 0.22), rad * (0.12 + rng() * 0.16), a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawMapWalls(ctx: CanvasRenderingContext2D, map: MapDefinition) {
  const walls = getMapGeometry(map).walls;
  ctx.save();
  ctx.lineCap = "square";
  ctx.strokeStyle = "rgba(0,0,0,0.44)";
  ctx.lineWidth = 32;
  ctx.beginPath();
  for (const w of walls) {
    ctx.moveTo(w.x1 + 4, w.y1 + 10);
    ctx.lineTo(w.x2 + 4, w.y2 + 10);
  }
  ctx.stroke();
  ctx.strokeStyle = "#25241f";
  ctx.lineWidth = 26;
  ctx.beginPath();
  for (const w of walls) {
    ctx.moveTo(w.x1, w.y1);
    ctx.lineTo(w.x2, w.y2);
  }
  ctx.stroke();
  ctx.strokeStyle = map.theme === "clinic" ? "#4c4c45" : "#413d33";
  ctx.lineWidth = 18;
  ctx.beginPath();
  for (const w of walls) {
    ctx.moveTo(w.x1, w.y1);
    ctx.lineTo(w.x2, w.y2);
  }
  ctx.stroke();
  ctx.strokeStyle = "rgba(225,212,184,0.13)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const w of walls) {
    if (w.y1 === w.y2) {
      ctx.moveTo(w.x1, w.y1 - 7);
      ctx.lineTo(w.x2, w.y2 - 7);
    } else {
      ctx.moveTo(w.x1 - 7, w.y1);
      ctx.lineTo(w.x2 - 7, w.y2);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Thresholds and exterior door frames.
  ctx.save();
  for (const d of map.doors) {
    ctx.strokeStyle = d.roomB === "outside" ? "rgba(175,145,95,0.8)" : "rgba(85,64,42,0.85)";
    ctx.lineWidth = d.roomB === "outside" ? 8 : 6;
    ctx.beginPath();
    if (d.orient === "h") {
      ctx.moveTo(d.x - d.width / 2, d.y);
      ctx.lineTo(d.x + d.width / 2, d.y);
    } else {
      ctx.moveTo(d.x, d.y - d.width / 2);
      ctx.lineTo(d.x, d.y + d.width / 2);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(232,220,196,0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawMapWindows(ctx: CanvasRenderingContext2D, map: MapDefinition) {
  ctx.save();
  for (const win of map.windows) {
    const w = win.width;
    ctx.save();
    if (win.orient === "h") {
      ctx.translate(win.x, win.y);
      ctx.fillStyle = "rgba(180,205,205,0.42)";
      ctx.fillRect(-w / 2, -5, w, 10);
      ctx.strokeStyle = "rgba(40,36,30,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2, -7, w, 14);
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(0, 7);
      ctx.stroke();
      if (win.tall) {
        ctx.beginPath();
        ctx.moveTo(-w / 4, -7); ctx.lineTo(-w / 4, 7);
        ctx.moveTo(w / 4, -7); ctx.lineTo(w / 4, 7);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(230,245,250,0.16)";
      ctx.fillRect(-w / 2 + 3, -4, 12, 2);
    } else {
      ctx.translate(win.x, win.y);
      ctx.fillStyle = "rgba(180,205,205,0.42)";
      ctx.fillRect(-5, -w / 2, 10, w);
      ctx.strokeStyle = "rgba(40,36,30,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(-7, -w / 2, 14, w);
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(7, 0);
      ctx.stroke();
      if (win.tall) {
        ctx.beginPath();
        ctx.moveTo(-7, -w / 4); ctx.lineTo(7, -w / 4);
        ctx.moveTo(-7, w / 4); ctx.lineTo(7, w / 4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawMapFixtures(ctx: CanvasRenderingContext2D, map: MapDefinition) {
  for (const l of map.lights) {
    if (l.roomId === "outside") continue;
    ctx.save();
    ctx.translate(l.x, l.y);
    if (l.kind === "ceiling") {
      ctx.strokeStyle = "rgba(210,185,130,0.3)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11, Math.sin(a) * 11, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(235,210,160,0.5)";
        ctx.fill();
      }
    } else {
      ctx.fillStyle = "rgba(230,200,150,0.24)";
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function paintGeneratedMap(map: MapDefinition): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = map.image.w;
  canvas.height = map.image.h;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(-map.image.x0, -map.image.y0);
  const rng = mulberry32(0x4f2a + map.rooms.length * 97);
  drawMapGround(ctx, map, rng);

  // Building cast shadow.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 48;
  ctx.shadowOffsetX = 18;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = "#181a16";
  for (const room of map.rooms) {
    ctx.fillRect(room.x - 8, room.y - 8, room.w + 16, room.h + 16);
  }
  ctx.restore();

  // Floors.
  for (const room of map.rooms) {
    drawFloor(ctx, room, mulberry32(room.x * 7 + room.y * 13 + map.rooms.length));
  }
  for (const f of map.furniture) if (f.type === "rug") drawFurniture(ctx, f, rng);
  const sorted = [...map.furniture]
    .filter((f) => f.type !== "rug" && f.type !== "curtains")
    .sort((a, b) => (a.y + a.h) - (b.y + b.h));
  for (const f of sorted) drawFurniture(ctx, f, rng);

  drawMapWalls(ctx, map);
  drawMapWindows(ctx, map);
  for (const f of map.furniture) if (f.type === "curtains") drawFurniture(ctx, f, rng);
  drawMapFixtures(ctx, map);

  for (const room of map.rooms) {
    for (let i = 0; i < 14; i++) {
      const x = room.x + 12 + rng() * (room.w - 24);
      const y = room.y + 12 + rng() * (room.h - 24);
      ctx.fillStyle = `rgba(12,10,7,${0.015 + rng() * 0.04})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rng() * 12, 2 + rng() * 7, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Faint room signage, readable on the floor plan without becoming UI text.
  ctx.save();
  ctx.font = "600 13px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(225,213,190,0.2)";
  for (const room of map.rooms) {
    if (room.w < 190 || room.h < 130) continue;
    ctx.fillText(room.name.toUpperCase(), room.x + room.w / 2, room.y + 22);
  }
  ctx.restore();

  // Hiding places are marked by a tiny stud, as in the original house.
  ctx.save();
  for (const s of map.hideSpots) {
    ctx.fillStyle = "rgba(210,180,120,0.18)";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return canvas;
}

function paintResidence(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = MAP_IMAGE.w;
  canvas.height = MAP_IMAGE.h;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(-MAP_IMAGE.x0, -MAP_IMAGE.y0);
  const rng = mulberry32(0x1a5f2c);
  drawLawn(ctx, rng);

  // House cast shadow
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 55;
  ctx.shadowOffsetX = 18;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = "#1a1b16";
  for (const room of ROOMS) ctx.fillRect(room.x - 8, room.y - 8, room.w + 16, room.h + 16);
  ctx.restore();

  // Floors
  for (const room of ROOMS) drawFloor(ctx, room, mulberry32(room.x * 7 + room.y * 13));
  drawRugLayer(ctx, rng);
  drawFurnitureLayer(ctx, rng);
  drawWalls(ctx);
  drawWindows(ctx);
  drawCurtains(ctx, rng);
  drawWallArt(ctx, rng);
  drawFixtures(ctx);
  drawGrime(ctx, rng);

  // Hiding spots are visible as small brass studs only to players in the know.
  ctx.save();
  for (const s of HIDE_SPOTS) {
    ctx.fillStyle = "rgba(210,180,120,0.18)";
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return canvas;
}

/**
 * Paint the active location once. The original mansion keeps its bespoke
 * exterior; the five new plans use the same furniture/floor language on a
 * generated shell so each can have its own footprint without shipping bitmap
 * maps.
 */
export function paintWorld(map: MapDefinition = RESIDENCE_MAP): HTMLCanvasElement {
  return map.id === RESIDENCE_MAP.id ? paintResidence() : paintGeneratedMap(map);
}

export function drawCharacterPreview(
  ctx: CanvasRenderingContext2D, paletteIndex: number, accessory: string, size: number,
) {
  const p = PALETTES[((paletteIndex % PALETTES.length) + PALETTES.length) % PALETTES.length];
  ctx.clearRect(0, 0, size, size);
  const c = size / 2;
  const scale = size / 300;
  ctx.save();
  ctx.translate(c, c + 18 * scale);
  ctx.scale(scale, scale);
  // halo
  const g = ctx.createRadialGradient(0, 10, 4, 0, 10, 104);
  g.addColorStop(0, "rgba(200,168,107,0.15)");
  g.addColorStop(1, "rgba(200,168,107,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-150, -150, 300, 300);
  // shadow
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.ellipse(0, 94, 58, 15, 0, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.fillStyle = "#2c2b26";
  ctx.fillRect(-24, 30, 18, 58);
  ctx.fillRect(8, 30, 18, 58);
  // coat
  ctx.fillStyle = p.coat;
  ctx.beginPath();
  ctx.moveTo(-48, -30);
  ctx.quadraticCurveTo(-62, 30, -42, 62);
  ctx.lineTo(42, 62);
  ctx.quadraticCurveTo(62, 30, 48, -30);
  ctx.quadraticCurveTo(20, -48, 0, -30);
  ctx.quadraticCurveTo(-20, -48, -48, -30);
  ctx.fill();
  // arms
  ctx.strokeStyle = p.coat;
  ctx.lineWidth = 18;
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-42, -15); ctx.lineTo(-54, 48); ctx.moveTo(42, -15); ctx.lineTo(54, 48); ctx.stroke();
  // hands
  ctx.fillStyle = p.skin;
  ctx.beginPath(); ctx.arc(-55, 54, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(55, 54, 8, 0, Math.PI * 2); ctx.fill();
  // neck
  ctx.fillStyle = p.skin;
  ctx.fillRect(-10, -52, 20, 24);
  // head
  ctx.beginPath(); ctx.arc(0, -62, 30, 0, Math.PI * 2); ctx.fill();
  // hair
  ctx.fillStyle = p.hair;
  ctx.beginPath();
  ctx.arc(0, -66, 31, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(25, -44);
  ctx.quadraticCurveTo(0, -52, -25, -44);
  ctx.fill();
  // eyes
  ctx.fillStyle = "#201914";
  ctx.beginPath(); ctx.arc(-11, -60, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(11, -60, 3, 0, Math.PI * 2); ctx.fill();
  // mouth
  ctx.strokeStyle = "rgba(80,40,35,0.65)";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-6, -48); ctx.quadraticCurveTo(0, -45, 6, -48); ctx.stroke();
  if (accessory === "scarf") {
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.moveTo(-28, -36); ctx.quadraticCurveTo(0, -26, 28, -36);
    ctx.lineTo(24, -20); ctx.quadraticCurveTo(0, -12, -24, -20); ctx.fill();
  } else if (accessory === "hat") {
    ctx.fillStyle = "#2b2b28";
    ctx.beginPath(); ctx.ellipse(0, -80, 40, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-22, -108, 44, 28);
    ctx.fillStyle = p.accent;
    ctx.fillRect(-22, -86, 44, 5);
  } else if (accessory === "glasses") {
    ctx.strokeStyle = "rgba(220,210,180,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(-11, -60, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(11, -60, 8, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -60); ctx.lineTo(3, -60); ctx.stroke();
  } else if (accessory === "beanie") {
    ctx.fillStyle = "#465257";
    ctx.beginPath(); ctx.arc(0, -78, 35, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.fillRect(-30, -82, 60, 8);
    ctx.beginPath(); ctx.arc(0, -113, 4, 0, Math.PI * 2); ctx.fill();
  } else if (accessory === "mask") {
    ctx.fillStyle = "#d4dfda";
    ctx.beginPath(); ctx.roundRect(-20, -54, 40, 18, 6); ctx.fill();
    ctx.strokeStyle = "rgba(80,100,98,0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-19, -45); ctx.lineTo(19, -45); ctx.stroke();
    ctx.strokeStyle = "rgba(220,228,224,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, -51); ctx.lineTo(-31, -57);
    ctx.moveTo(19, -51); ctx.lineTo(31, -57);
    ctx.stroke();
  } else if (accessory === "headphones") {
    ctx.strokeStyle = "#25282a";
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, -62, 34, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.beginPath(); ctx.arc(-32, -62, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(32, -62, 9, 0, Math.PI * 2); ctx.fill();
  } else if (accessory === "earrings") {
    ctx.fillStyle = p.accent;
    ctx.beginPath(); ctx.arc(-29, -50, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(29, -50, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(214,178,122,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-29, -47); ctx.lineTo(-29, -38);
    ctx.moveTo(29, -47); ctx.lineTo(29, -38);
    ctx.stroke();
  }
  ctx.restore();
}
