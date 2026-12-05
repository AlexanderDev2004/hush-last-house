import type { MapDefinition, Vec2 } from "../shared/types.ts";
import {
  WALL_THICKNESS, circleRectOverlap, getMapGeometry, type MapGeometry,
} from "../shared/geometry.ts";
import { RESIDENCE_MAP } from "../shared/maps.ts";

const CELL = 16;
const CLEARANCE = 15;

function idx(cx: number, cy: number, cols: number): number {
  return cy * cols + cx;
}

class MinHeap {
  private data: { i: number; f: number }[] = [];

  push(i: number, f: number) {
    this.data.push({ i, f });
    let n = this.data.length - 1;
    while (n > 0) {
      const p = (n - 1) >> 1;
      if (this.data[p].f <= this.data[n].f) break;
      [this.data[p], this.data[n]] = [this.data[n], this.data[p]];
      n = p;
    }
  }

  pop(): { i: number; f: number } | undefined {
    if (!this.data.length) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length) {
      this.data[0] = last;
      let n = 0;
      for (;;) {
        const l = n * 2 + 1;
        const r = l + 1;
        let s = n;
        if (l < this.data.length && this.data[l].f < this.data[s].f) s = l;
        if (r < this.data.length && this.data[r].f < this.data[s].f) s = r;
        if (s === n) break;
        [this.data[s], this.data[n]] = [this.data[n], this.data[s]];
        n = s;
      }
    }
    return top;
  }

  get size() {
    return this.data.length;
  }
}

export class NavGrid {
  readonly walkable: Uint8Array;
  readonly geometry: MapGeometry;
  readonly cols: number;
  readonly rows: number;
  readonly originX: number;
  readonly originY: number;

  constructor(geometry: MapGeometry = getMapGeometry(RESIDENCE_MAP), extraRadius = CLEARANCE) {
    this.geometry = geometry;
    const bounds = geometry.map.bounds;
    this.originX = Math.floor(bounds.x0);
    this.originY = Math.floor(bounds.y0);
    this.cols = Math.ceil((bounds.x1 - bounds.x0) / CELL) + 2;
    this.rows = Math.ceil((bounds.y1 - bounds.y0) / CELL) + 2;
    this.walkable = new Uint8Array(this.cols * this.rows);
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        const x = this.originX + cx * CELL + CELL / 2;
        const y = this.originY + cy * CELL + CELL / 2;
        let ok = true;
        for (const r of geometry.staticSolids) {
          if (circleRectOverlap(x, y, extraRadius, r)) {
            ok = false;
            break;
          }
        }
        this.walkable[idx(cx, cy, this.cols)] = ok ? 1 : 0;
      }
    }
    // A 16px grid can miss a narrow band through a doorway once the walls get
    // their thickness and the agent gets its own radius. Carve a navigable lane
    // through every door and arch, ignoring walls but respecting furniture.
    const furniture = geometry.map.furniture.filter((f) => f.solid !== false);
    for (const d of geometry.map.doors) {
      const halfW = Math.max(18, d.width / 2 - 10);
      const depth = WALL_THICKNESS / 2 + 30;
      const bbox = d.orient === "h"
        ? { x0: d.x - halfW, x1: d.x + halfW, y0: d.y - depth, y1: d.y + depth }
        : { x0: d.x - depth, x1: d.x + depth, y0: d.y - halfW, y1: d.y + halfW };
      for (let cy = 0; cy < this.rows; cy++) {
        for (let cx = 0; cx < this.cols; cx++) {
          const p = this.center(cx, cy);
          if (p.x < bbox.x0 || p.x > bbox.x1 || p.y < bbox.y0 || p.y > bbox.y1) continue;
          if (furniture.some((f) => f.solid !== false && circleRectOverlap(p.x, p.y, 12, f))) continue;
          this.walkable[idx(cx, cy, this.cols)] = 1;
        }
      }
    }
  }

  cellOf(x: number, y: number): { cx: number; cy: number } {
    return {
      cx: Math.max(0, Math.min(this.cols - 1, Math.floor((x - this.originX) / CELL))),
      cy: Math.max(0, Math.min(this.rows - 1, Math.floor((y - this.originY) / CELL))),
    };
  }

  center(cx: number, cy: number): Vec2 {
    return { x: this.originX + cx * CELL + CELL / 2, y: this.originY + cy * CELL + CELL / 2 };
  }

  isWalkable(cx: number, cy: number): boolean {
    return cx >= 0 && cy >= 0 && cx < this.cols && cy < this.rows &&
      this.walkable[idx(cx, cy, this.cols)] === 1;
  }

  nearestWalkable(x: number, y: number, maxR = 10): { cx: number; cy: number } | null {
    const seed = this.cellOf(x, y);
    if (this.isWalkable(seed.cx, seed.cy)) return seed;
    let best: { cx: number; cy: number } | null = null;
    let bestD = Infinity;
    for (let r = 1; r <= maxR; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cx = seed.cx + dx;
          const cy = seed.cy + dy;
          if (!this.isWalkable(cx, cy)) continue;
          const c = this.center(cx, cy);
          const d = (c.x - x) ** 2 + (c.y - y) ** 2;
          if (d < bestD) { bestD = d; best = { cx, cy }; }
        }
      }
      if (best) return best;
    }
    return best;
  }

  findPath(from: Vec2, to: Vec2): Vec2[] {
    const a = this.nearestWalkable(from.x, from.y);
    const b = this.nearestWalkable(to.x, to.y);
    if (!a || !b) return [];
    const start = idx(a.cx, a.cy, this.cols);
    const goal = idx(b.cx, b.cy, this.cols);
    if (start === goal) {
      const c = this.center(b.cx, b.cy);
      return [{ x: to.x, y: to.y }, c].filter((p) => Math.hypot(p.x - from.x, p.y - from.y) > 2);
    }
    const open = new MinHeap();
    const g = new Float32Array(this.cols * this.rows).fill(Infinity);
    const came = new Int32Array(this.cols * this.rows).fill(-1);
    const closed = new Uint8Array(this.cols * this.rows);
    g[start] = 0;
    const h = (i: number) => {
      const cx = i % this.cols;
      const cy = Math.floor(i / this.cols);
      const dx = Math.abs(cx - b.cx);
      const dy = Math.abs(cy - b.cy);
      return (dx + dy) + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };
    open.push(start, h(start));
    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ];
    let guard = 0;
    while (open.size && guard++ < 40000) {
      const cur = open.pop()!;
      if (closed[cur.i]) continue;
      closed[cur.i] = 1;
      if (cur.i === goal) break;
      const cx = cur.i % this.cols;
      const cy = Math.floor(cur.i / this.cols);
      for (const [dx, dy, cost] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!this.isWalkable(nx, ny)) continue;
        if (dx !== 0 && dy !== 0) {
          if (!this.isWalkable(cx + dx, cy) || !this.isWalkable(cx, cy + dy)) continue;
        }
        const ni = idx(nx, ny, this.cols);
        const ng = g[cur.i] + cost;
        if (ng < g[ni]) {
          g[ni] = ng;
          came[ni] = cur.i;
          open.push(ni, ng + h(ni));
        }
      }
    }
    if (came[goal] === -1 && start !== goal) return [];
    const cells: Vec2[] = [];
    let cur = goal;
    let safety = 0;
    while (cur !== -1 && safety++ < 9000) {
      const cx = cur % this.cols;
      const cy = Math.floor(cur / this.cols);
      cells.push(this.center(cx, cy));
      if (cur === start) break;
      cur = came[cur];
    }
    cells.reverse();
    if (cells.length) {
      if (!this.geometry.staticSolids.some((r) => circleRectOverlap(to.x, to.y, 15, r))) {
        cells.push({ x: to.x, y: to.y });
      }
      if (cells.length > 1 && Math.hypot(cells[0].x - from.x, cells[0].y - from.y) < 20) cells.shift();
    }
    return cells;
  }
}

const navCache = new Map<string, NavGrid>();

export function getNav(map: MapDefinition): NavGrid {
  let nav = navCache.get(map.id);
  if (!nav || nav.geometry.map !== map) {
    nav = new NavGrid(getMapGeometry(map));
    navCache.set(map.id, nav);
  }
  return nav;
}

/** The original map's navigation grid, retained for map contracts and tests. */
export const NAV = getNav(RESIDENCE_MAP);
