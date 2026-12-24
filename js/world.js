// Where you can stand, what stops a bullet and how bots find their way. What a map looks like is in stage.js.
import * as THREE from 'three';
import { TEAMS } from './data.js';
import { MAPS } from './layout.js';
import { Stage } from './stage.js';
export { MAPS };
export const STEP = .55, GRAV = 22;

export class World {
  constructor(id, renderer) {
    this.id = id; const d = this.def = MAPS[id].build(); this.boxes = d.b.boxes; this.bounds = d.bounds;
    this.packs = d.b.packs.map((p, i) => ({ ...p, i, back: 0 })); this.stage = new Stage(id, renderer); this.scene = this.stage.scene; this.grid = null;
  }
  async load() { await this.stage.load(this.def); return this; }
  inSpawn(team, p) { const s = TEAMS[team].side; return p.x * s > this.def.spawn.line && Math.abs(p.z) < 9.1; }
  spawnPoint(team) { const s = TEAMS[team].side, d = this.def.spawn; return { x: (d.x + (Math.random() - .5) * 1.6) * s, y: d.y + .02, z: (Math.random() < .5 ? -1 : 1) * (3.4 + Math.random() * 3.6), yaw: s > 0 ? Math.PI / 2 : -Math.PI / 2 }; }

  solid(b, team) { return !b.open && (b.team === undefined || b.team !== team); }
  hit(x, y, z, r, h, team) {
    for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y < b.y1 && this.solid(b, team)) return b;
    return null;
  }
  floorBelow(x, y, z, r, team) { let t = -50; for (const b of this.boxes) if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= y + .01 && b.y1 > t && this.solid(b, team)) t = b.y1; return t; }
  /** moves a body {pos, vel, ground} with sliding, step-up and stair descent. Returns landing speed. */
  move(e, dt, r = .36, h = 1.8) {
    const p = e.pos, v = e.vel, E = .001; let landed = 0; const was = e.ground;
    const n = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / .3)), d = dt / n;
    for (let k = 0; k < n; k++) {
      for (const a of ['x', 'z']) {
        const o = p[a]; p[a] += v[a] * d;
        let top = -99, any = false; const lo = a === 'x' ? 'x0' : 'z0', hi = a === 'x' ? 'x1' : 'z1'; let edge = null;
        for (const b of this.boxes) if (p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1 && p.y + h > b.y0 && p.y < b.y1 && this.solid(b, e.team)) { any = true; if (b.y1 > top) top = b.y1; const q = v[a] > 0 ? b[lo] - r - E : b[hi] + r + E; edge = edge === null ? q : v[a] > 0 ? Math.min(edge, q) : Math.max(edge, q); }
        if (!any) continue;
        if (e.ground && top - p.y <= STEP && !this.hit(p.x, top + E, p.z, r, h, e.team)) { e.lift = (e.lift || 0) + top - p.y; p.y = top + E; continue; }
        p[a] = Math.abs(edge - o) < .6 ? edge : o; v[a] = 0;
      }
      p.y += v.y * d; e.ground = false;
      const b = this.hit(p.x, p.y, p.z, r, h, e.team);
      if (b) { if (v.y <= 0) { let t = b.y1; for (const c of this.boxes) if (c !== b && c.y1 > t && c.y1 < p.y + .6 && p.x + r > c.x0 && p.x - r < c.x1 && p.z + r > c.z0 && p.z - r < c.z1 && this.solid(c, e.team)) t = c.y1; landed = Math.max(landed, -v.y); p.y = t + E; e.ground = true; } else p.y = b.y0 - h - E; v.y = 0; }
    }
    if (was && !e.ground && v.y <= 0) { const f = this.floorBelow(p.x, p.y, p.z, r, e.team); if (p.y - f < STEP) { e.lift = (e.lift || 0) + f - p.y; p.y = f + E; v.y = 0; e.ground = true; } }
    if (p.y < -30) { p.y = 5; v.y = 0; }
    return landed;
  }
  /** distance to the first wall along a ray, plus the surface normal. team lets friendly doorways through. */
  ray(o, d, max, team) {
    let best = max, n = null;
    for (const b of this.boxes) {
      if (b.open || (b.team !== undefined && b.team === team)) continue;
      let t0 = 0, t1 = best, ax = -1;
      for (let i = 0; i < 3; i++) {
        const k = 'xyz'[i], O = o[k], D = d[k], lo = b[k + '0'], hi = b[k + '1'];
        if (Math.abs(D) < 1e-9) { if (O < lo || O > hi) { t0 = 1; t1 = 0; break; } continue; }
        let a = (lo - O) / D, c = (hi - O) / D; if (a > c) [a, c] = [c, a];
        if (a > t0) { t0 = a; ax = i; } if (c < t1) t1 = c; if (t0 > t1) break;
      }
      if (t0 <= t1 && ax >= 0 && t0 < best) { best = t0; n = new THREE.Vector3(); n['xyz'[ax]] = -Math.sign(d['xyz'[ax]]); }
    }
    return { t: best, n };
  }
  /* what the jungle adds: water, vines and covered pits. Other maps have none of these. */
  inRiver(x, z, pad = 0) { return !!this.def.river?.some(([a, b, c, d]) => x > a - pad && x < b + pad && z > c - pad && z < d + pad); }
  inWater(p) { return p.y < this.def.level - .12 && this.inRiver(p.x, p.z); }
  /** number of the pit whose mouth is under this spot, counting from one, or 0 */
  overPit(x, z, pad = 0) { const h = this.def.pit + pad; return (this.def.pits?.findIndex(([a, b]) => Math.abs(x - a) < h && Math.abs(z - b) < h) ?? -1) + 1; }
  climbAt(p, r = .8) { return this.def.climbs?.find(c => Math.hypot(p.x - c.x, p.z - c.z) < r && p.y > c.y0 - .3 && p.y < c.y1 + .7); }
  clear(a, b) { const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, l = Math.hypot(d.x, d.y, d.z) || 1; d.x /= l; d.y /= l; d.z /= l; return this.ray(a, d, l).t >= l - .05; }

  /* bots walk a one metre grid with several floors */
  nav() {
    if (this.grid) return this.grid;
    const [bx, bz] = this.bounds, X = Math.floor(bx), Z = Math.floor(bz), cells = new Map(), nodes = [], line = this.def.spawn.line;
    for (let i = -X; i <= X; i++) for (let j = -Z; j <= Z; j++) {
      const tops = new Set(); for (const b of this.boxes) if (b.team === undefined && i >= b.x0 && i <= b.x1 && j >= b.z0 && j <= b.z1) tops.add(b.y1);
      const list = []; for (const y of tops) if (y < 6 && !this.overPit(i, j, .35) && !this.hitNav(i, y, j)) { const n = { x: i, y, z: j, id: nodes.length, out: [], zone: Math.abs(j) < 9.1 && Math.abs(i) > line ? (i > 0 ? 0 : 1) : -1 }; nodes.push(n); list.push(n); }
      if (list.length) cells.set(i * 1000 + j, list);
    }
    for (const n of nodes) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      for (const m of cells.get((n.x + dx) * 1000 + n.z + dz) || []) {
        const up = m.y - n.y; if (up > 1.35 || up < -5) continue;
        if (dx && dz && (Math.abs(up) > .95 || !cells.has((n.x + dx) * 1000 + n.z) || !cells.has(n.x * 1000 + n.z + dz))) continue;
        const low = up < 0 ? m : n; if (Math.abs(up) > .95 && this.hitNav(low.x, low.y, low.z, Math.abs(up) + 1.7)) continue; // no dropping or jumping through a floor
        const y = Math.max(n.y, m.y) + .57; if (this.hit((n.x + m.x) / 2, y, (n.z + m.z) / 2, .3, 1.2, -1) && !this.gate((n.x + m.x) / 2, y, (n.z + m.z) / 2)) continue;
        n.out.push([m, Math.hypot(dx, dz) + (up > .95 ? 4 : 0) + (up < -1 ? 1 : 0) + (m.y < -.5 ? this.def.river ? 18 : 3 : 0)]);
      }
    }
    this.grid = { nodes, cells };
    for (const c of this.def.climbs || []) { const low = this.node({ x: c.x, y: c.y0, z: c.z }), top = this.node({ x: c.x + c.dx * 1.2, y: c.y1, z: c.z + c.dz * 1.2 }); if (low && top && Math.abs(top.y - c.y1) < .3 && Math.hypot(low.x - c.x, low.z - c.z) < 1.2) low.out.push([top, 7]); }
    return this.grid = { nodes, cells };
  }
  gate(x, y, z) { const b = this.hit(x, y, z, .3, 1.2, -1); return b && b.team !== undefined && !this.boxes.some(c => c.team === undefined && x + .3 > c.x0 && x - .3 < c.x1 && z + .3 > c.z0 && z - .3 < c.z1 && y + 1.2 > c.y0 && y < c.y1); }
  hitNav(x, y, z, h = 1.8) { const r = .34; for (const b of this.boxes) if (b.team === undefined && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && y + h > b.y0 && y + .56 < b.y1) return true; return false; }
  node(p) {
    const { cells } = this.nav(); let best = null, bd = 1e9; const i = Math.round(p.x), j = Math.round(p.z);
    for (let r = 0; r <= 3 && !best; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { if (Math.max(Math.abs(a), Math.abs(c)) !== r) continue; for (const n of cells.get((i + a) * 1000 + j + c) || []) { const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3; if (d < bd && n.y < p.y + 1.5) { bd = d; best = n; } } }
    return best;
  }
  path(from, to, team) {
    const { nodes } = this.nav(), a = this.node(from), z = this.node(to); if (!a || !z) return null;
    const G = new Float32Array(nodes.length).fill(1e9), P = new Int32Array(nodes.length).fill(-1), heap = [[0, a.id]]; G[a.id] = 0;
    const est = n => Math.hypot(n.x - z.x, n.z - z.z);
    while (heap.length) {
      const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; heap[0] = last; for (;;) { let l = 2 * i + 1; if (l >= heap.length) break; if (l + 1 < heap.length && heap[l + 1][0] < heap[l][0]) l++; if (heap[l][0] >= heap[i][0]) break; [heap[l], heap[i]] = [heap[i], heap[l]]; i = l; } }
      const n = nodes[top[1]]; if (n === z) { const out = []; for (let k = z.id; k >= 0; k = P[k]) out.push(nodes[k]); return out.reverse(); }
      if (top[0] > G[n.id] + est(n) + .01) continue;
      for (const [m, c] of n.out) { if (m.zone >= 0 && m.zone !== team) continue; const g = G[n.id] + c; if (g < G[m.id] - .001) { G[m.id] = g; P[m.id] = n.id; heap.push([g + est(m), m.id]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } } }
    }
    return null;
  }
  dispose() { this.stage.dispose(); }
}
