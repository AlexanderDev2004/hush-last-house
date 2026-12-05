import { PALETTES, KILLER_PALETTE } from "../shared/map.ts";
import type { PlayerView } from "../shared/protocol.ts";
import type { Role } from "../shared/types.ts";

export interface CharacterDraw {
  x: number;
  y: number;
  facing: number;
  moving: boolean;
  sprinting: boolean;
  palette: number;
  accessory: string;
  role: Role;
  time: number;
  self?: boolean;
}

function limb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-w / 2, 0, w, h, w / 2);
  ctx.fill();
  ctx.restore();
}

export function drawCharacter(ctx: CanvasRenderingContext2D, c: CharacterDraw) {
  const killer = c.role === "killer";
  const pal = killer
    ? KILLER_PALETTE
    : PALETTES[((c.palette % PALETTES.length) + PALETTES.length) % PALETTES.length];
  const stride = c.moving ? Math.sin(c.time * (c.sprinting ? 15 : 9)) : 0;
  const bob = c.moving ? Math.abs(Math.sin(c.time * (c.sprinting ? 15 : 9))) * 1.4 : 0;
  const scale = killer ? 1.18 : 1;

  ctx.save();
  ctx.translate(c.x, c.y);
  // ground shadow
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath();
  ctx.ellipse(1, 10, 17 * scale, 7 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  if (c.self) {
    ctx.strokeStyle = "rgba(200,168,107,0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 8, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.rotate(c.facing + Math.PI / 2);
  ctx.translate(0, -bob);
  ctx.scale(scale, scale);

  // legs
  const legSwing = stride * 0.38;
  limb(ctx, -6, 4, 8, 18, killer ? "#161a17" : "#2c2c28", -legSwing);
  limb(ctx, 6, 4, 8, 18, killer ? "#161a17" : "#2c2c28", legSwing);

  // coat / torso
  ctx.fillStyle = pal.coat;
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.quadraticCurveTo(-17, 6, -11, 15);
  ctx.quadraticCurveTo(0, 19, 11, 15);
  ctx.quadraticCurveTo(17, 6, 13, -8);
  ctx.quadraticCurveTo(0, -14, -13, -8);
  ctx.fill();
  if (killer) {
    // long coat tails
    ctx.fillStyle = "rgba(20,24,21,0.9)";
    ctx.beginPath();
    ctx.moveTo(-10, 10);
    ctx.quadraticCurveTo(-16, 26, -7, 30);
    ctx.lineTo(7, 30);
    ctx.quadraticCurveTo(16, 26, 10, 10);
    ctx.fill();
  } else {
    // collar
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.lineTo(0, 2); ctx.lineTo(8, -6); ctx.stroke();
  }

  // arms
  if (killer) {
    limb(ctx, -12, -4, 7, 17, pal.coat, -0.18 - stride * 0.1);
    limb(ctx, 12, -4, 7, 17, pal.coat, 0.35 + stride * 0.1);
    // lantern in right hand
    ctx.save();
    ctx.translate(15, 12);
    ctx.fillStyle = "rgba(255,220,150,0.18)";
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#d6b77e";
    ctx.fillRect(-3, -4, 6, 7);
    ctx.restore();
  } else {
    limb(ctx, -12, -4, 7, 16, pal.coat, -0.2 - stride * 0.28);
    limb(ctx, 12, -4, 7, 16, pal.coat, 0.2 + stride * 0.28);
  }

  // head
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(0, -16, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.hair;
  if (killer) {
    ctx.beginPath();
    ctx.arc(0, -18, 9, Math.PI * 0.98, Math.PI * 2.02);
    ctx.fill();
    ctx.fillStyle = "rgba(230,225,210,0.8)";
    ctx.beginPath();
    ctx.ellipse(0, -14.5, 6.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(-4, -16, 2, 2);
    ctx.fillRect(2, -16, 2, 2);
    ctx.strokeStyle = "rgba(70,40,35,0.7)";
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-2, -11); ctx.lineTo(2, -11); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, -18, 9, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(8, -13);
    ctx.quadraticCurveTo(0, -16, -8, -13);
    ctx.fill();
    // eyes
    ctx.fillStyle = "#241a13";
    ctx.beginPath(); ctx.arc(-3, -16.5, 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -16.5, 1.1, 0, Math.PI * 2); ctx.fill();

    if (c.accessory === "hat") {
      ctx.fillStyle = "#2c2c29";
      ctx.beginPath(); ctx.ellipse(0, -22, 12, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-6, -30, 12, 8);
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-6, -24.5, 12, 2);
    } else if (c.accessory === "glasses") {
      ctx.strokeStyle = "rgba(230,220,195,0.7)";
      ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.arc(-3.2, -16.5, 2.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(3.2, -16.5, 2.6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.6, -16.5); ctx.lineTo(0.6, -16.5); ctx.stroke();
    } else if (c.accessory === "scarf") {
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.moveTo(-9, -10);
      ctx.quadraticCurveTo(0, -6, 9, -10);
      ctx.lineTo(7, -4);
      ctx.quadraticCurveTo(0, -1, -7, -4);
      ctx.fill();
    } else if (c.accessory === "beanie") {
      ctx.fillStyle = "#465257";
      ctx.beginPath();
      ctx.arc(0, -18, 9.2, Math.PI * 0.98, Math.PI * 2.02);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(-8.2, -21.4, 16.4, 2.2);
      ctx.beginPath(); ctx.arc(0, -27, 1.4, 0, Math.PI * 2); ctx.fill();
    } else if (c.accessory === "mask") {
      ctx.fillStyle = "#d4dfda";
      ctx.beginPath(); ctx.roundRect(-6.2, -14.6, 12.4, 6.2, 2); ctx.fill();
      ctx.strokeStyle = "rgba(80,100,98,0.55)";
      ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(-6.2, -11.5); ctx.lineTo(6.2, -11.5); ctx.stroke();
      ctx.strokeStyle = "rgba(220,228,224,0.5)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(-6.4, -13.8); ctx.lineTo(-8.4, -15.4);
      ctx.moveTo(6.4, -13.8); ctx.lineTo(8.4, -15.4);
      ctx.stroke();
    } else if (c.accessory === "headphones") {
      ctx.strokeStyle = "#25282a";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -16, 10.2, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(-9.4, -15.4, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(9.4, -15.4, 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (c.accessory === "earrings") {
      ctx.fillStyle = pal.accent;
      ctx.beginPath(); ctx.arc(-8.3, -13.4, 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(8.3, -13.4, 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(214,178,122,0.75)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-8.3, -12.5); ctx.lineTo(-8.3, -10.4);
      ctx.moveTo(8.3, -12.5); ctx.lineTo(8.3, -10.4);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerView,
  local: { x: number; y: number; facing: number },
  time: number,
  selfId: string | null,
  showName: boolean,
) {
  const isSelf = p.id === selfId;
  const useLocal = isSelf;
  drawCharacter(ctx, {
    x: useLocal ? local.x : p.x,
    y: useLocal ? local.y : p.y,
    facing: useLocal ? local.facing : p.facing,
    moving: p.moving,
    sprinting: p.sprinting,
    palette: p.palette,
    accessory: p.accessory,
    role: p.role,
    time,
    self: isSelf,
  });
  if (showName && !isSelf) {
    const x = useLocal ? local.x : p.x;
    const y = useLocal ? local.y : p.y;
    ctx.save();
    ctx.font = "500 9px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    const label = p.isBot ? `${p.name} · bot` : p.name;
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = "rgba(5,8,6,0.65)";
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 40, w, 14, 2);
    ctx.fill();
    ctx.fillStyle = "rgba(232,224,209,0.82)";
    ctx.fillText(label, x, y - 30);
    ctx.restore();
  }
}
