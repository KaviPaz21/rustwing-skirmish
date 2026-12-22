// Static world queries shared by the match and the player's own prediction: terrain heights, boxes, rays, walking.
export const STEP = .42, RAD = .34, STAND = 1.78, CROUCH = 1.15;
const CELL = 4;

export function hash2(x, y, s = 0) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
export function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function fbm(x, y, s, o = 4) { let r = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { r += a * noise(x, y, s + i); t += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; } return r / t; }
export const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class World {
  constructor(map) {
    this.map = map; this.S = map.size; const n = this.n = map.size + 1, o = map.size / 2; this.o = o;
    this.h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.h[j * n + i] = map.height(i - o, j - o);
    this.cols = []; this.grid = new Map(); this.stamp = 0; for (const b of map.brushes) if (!b.nocol) this.addBox(b); this.ladders = map.ladders;
    // doors are walls that can be switched off; panes of glass stop bodies and bullets but not eyes
    this.doors = (map.doors || []).map(d => this.addBox({ x: d.x, y: d.y + d.h / 2, z: d.z, hx: d.axis === 'x' ? d.w / 2 : .09, hy: d.h / 2, hz: d.axis === 'x' ? .09 : d.w / 2, surf: 'metal' }));
  }
  addBox(b) {
    const c = { x: b.x, y: b.y, z: b.z, hx: b.hx, hy: b.hy, hz: b.hz, c: Math.cos(b.yaw || 0), s: Math.sin(b.yaw || 0), m: b.surf || 'concrete', ramp: b.ramp || 0, pass: !!b.pass, prop: b.prop ?? -1, off: false, k: 0 };
    const ex = Math.abs(c.c) * b.hx + Math.abs(c.s) * b.hz, ez = Math.abs(c.s) * b.hx + Math.abs(c.c) * b.hz; this.cols.push(c);
    for (let i = Math.floor((b.x - ex) / CELL); i <= Math.floor((b.x + ex) / CELL); i++) for (let j = Math.floor((b.z - ez) / CELL); j <= Math.floor((b.z + ez) / CELL); j++) { const k = i * 4096 + j; let g = this.grid.get(k); if (!g) this.grid.set(k, g = []); g.push(c); } return c;
  }
  // thick bushes: nothing solid, but good to hide in
  bushes() { if (this.bg) return this.bg; const g = this.bg = new Map(); for (const b of this.map.bushes || []) for (let i = Math.floor((b.x - b.r) / CELL); i <= Math.floor((b.x + b.r) / CELL); i++) for (let j = Math.floor((b.z - b.r) / CELL); j <= Math.floor((b.z + b.r) / CELL); j++) { const k = i * 4096 + j; (g.get(k) || g.set(k, []).get(k)).push(b); } return g; }
  bushAt(x, z) { const g = this.bushes().get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (g) for (const b of g) if (Math.hypot(b.x - x, b.z - z) < b.r * .92) return b; return null; }
  leafy(ax, ay, az, bx, by, bz) { const g = this.bushes(), dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dz), n = Math.ceil(l / .8); if (l < 1.5) return false; for (let i = 1; i < n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t, L = g.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (L) for (const b of L) if (Math.hypot(b.x - x, b.z - z) < b.r * .8 && ay + dy * t < b.y + b.h * .85) return true; } return false; }
  grassy(x, z) { const m = this.map; return !!m.grass && m.grass > .5 && m.road(x, z) < .05 && !m.inside(x, z) && this.slope(x, z)[2] < .8 && (this.ground(x, z, this.terrain(x, z) + .3), this.gm === 'dirt'); }
  terrain(x, z) {
    const n = this.n; x += this.o; z += this.o; x = x < 0 ? 0 : x > n - 1.001 ? n - 1.001 : x; z = z < 0 ? 0 : z > n - 1.001 ? n - 1.001 : z;
    const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * n + i, h = this.h; const b = h[k + 1], c = h[k + n];
    return u + v <= 1 ? h[k] + (b - h[k]) * u + (c - h[k]) * v : h[k + n + 1] + (c - h[k + n + 1]) * (1 - u) + (b - h[k + n + 1]) * (1 - v);
  }
  slope(x, z) { const gx = this.terrain(x + .5, z) - this.terrain(x - .5, z), gz = this.terrain(x, z + .5) - this.terrain(x, z - .5); return [gx, gz, Math.hypot(gx, gz)]; }
  *near(x, z, r) { const st = ++this.stamp; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const g = this.grid.get(i * 4096 + j); if (g) for (const c of g) if (c.k !== st && !c.off) { c.k = st; yield c; } } }
  // top surface of a box at a point given in the box's own axes
  top(c, lz) { return c.ramp ? c.y - c.hy + 2 * c.hy * Math.min(1, Math.max(0, (lz + c.hz) / (2 * c.hz))) : c.y + c.hy; }
  ground(x, z, feet, r = RAD * .8) {
    let g = this.terrain(x, z), m = 'dirt', col = null; for (const c of this.near(x, z, r)) {
      const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) > c.hx + r * .7 || Math.abs(lz) > c.hz + r * .7) continue;
      const t = this.top(c, lz); if (t <= feet + STEP && t > g) { g = t; m = c.m; col = c; }
    } this.gm = m; this.gc = col; return g;
  }
  ceiling(x, z, feet, r = RAD * .6) { let g = 1e9; for (const c of this.near(x, z, r)) { if (c.ramp) continue; const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) > c.hx + r || Math.abs(lz) > c.hz + r) continue; const b = c.y - c.hy; if (b > feet + .9 && b < g) g = b; } return g; }
  // pushes a standing cylinder out of walls, returns true when it touched something
  push(p, height, r = RAD) {
    let hit = false; for (let it = 0; it < 2; it++) for (const c of this.near(p.x, p.z, r)) {
      if (c.y - c.hy >= p.y + height || c.y + c.hy <= p.y + STEP) continue; const dx = p.x - c.x, dz = p.z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      if (c.ramp && this.top(c, Math.min(c.hz, lz + r)) <= p.y + STEP + .15) continue;
      const qx = Math.min(c.hx, Math.max(-c.hx, lx)), qz = Math.min(c.hz, Math.max(-c.hz, lz)); let ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), k; if (d >= r) continue;
      if (d > 1e-6) { k = (r - d) / d; ex *= k; ez *= k; } else { const ax = c.hx - Math.abs(lx), az = c.hz - Math.abs(lz); if (ax < az) { ex = (ax + r) * Math.sign(lx || 1); ez = 0; } else { ez = (az + r) * Math.sign(lz || 1); ex = 0; } }
      p.x += ex * c.c + ez * c.s; p.z += -ex * c.s + ez * c.c; hit = true;
    } return hit;
  }
  // first thing a ray meets; opt.see lets sight and bullets go through wire fences
  ray(ox, oy, oz, dx, dy, dz, max, solid = false) {
    let best = max, hit = null; const st = ++this.stamp; let i = Math.floor(ox / CELL), j = Math.floor(oz / CELL); const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ix = Math.abs(dx) < 1e-9 ? 1e9 : 1 / Math.abs(dx), iz = Math.abs(dz) < 1e-9 ? 1e9 : 1 / Math.abs(dz);
    let tx = (dx > 0 ? (i + 1) * CELL - ox : ox - i * CELL) * ix, tz = (dz > 0 ? (j + 1) * CELL - oz : oz - j * CELL) * iz, t = 0;
    while (t < best) {
      const g = this.grid.get(i * 4096 + j); if (g) for (const c of g) if (c.k !== st && !c.off && (solid || !c.pass)) { c.k = st; const r = this.rayBox(c, ox, oy, oz, dx, dy, dz, best); if (r) { best = r.t; hit = r; } }
      if (tx < tz) { t = tx; tx += CELL * ix; i += si; } else { t = tz; tz += CELL * iz; j += sj; }
    }
    // terrain
    let a = 0, ya = oy - this.terrain(ox, oz); if (ya > 0 || max < 1) for (let s = 0; a < best && s < 600;) { const b = Math.min(best, a + Math.max(.4, Math.min(6, ya * .45))), yb = oy + dy * b - this.terrain(ox + dx * b, oz + dz * b); if (yb < 0) { let lo = a, hi = b; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (oy + dy * m < this.terrain(ox + dx * m, oz + dz * m)) hi = m; else lo = m; } const x = ox + dx * hi, z = oz + dz * hi, [gx, gz] = this.slope(x, z), l = Math.hypot(gx, 1, gz); best = hi; hit = { t: hi, nx: -gx / l, ny: 1 / l, nz: -gz / l, m: 'dirt', c: null }; break; } a = b; ya = yb; s++; if (a >= best) break; }
    return hit;
  }
  rayBox(c, ox, oy, oz, dx, dy, dz, best) {
    const px = ox - c.x, py = oy - c.y, pz = oz - c.z, x = px * c.c - pz * c.s, z = px * c.s + pz * c.c, ax = dx * c.c - dz * c.s, az = dx * c.s + dz * c.c; let t0 = 0, t1 = best, nx = 0, ny = 0, nz = 0;
    const P = c.ramp ? RP : BP; const len = Math.hypot(c.hy, c.hz); for (let k = 0; k < P; k++) {
      let a, b, d, lx = 0, ly = 0, lz = 0; if (k === 0) { lx = 1; d = c.hx; } else if (k === 1) { lx = -1; d = c.hx; } else if (k === 2) { lz = 1; d = c.hz; } else if (k === 3) { lz = -1; d = c.hz; } else if (k === 4) { ly = -1; d = c.hy; } else if (c.ramp) { ly = c.hz / len; lz = -c.hy / len; d = 0; } else { ly = 1; d = c.hy; }
      a = lx * x + ly * py + lz * z - d; b = lx * ax + ly * dy + lz * az; if (Math.abs(b) < 1e-9) { if (a > 0) return null; continue; } const t = -a / b; if (b < 0) { if (t > t0) { t0 = t; nx = lx; ny = ly; nz = lz; } } else if (t < t1) t1 = t; if (t0 > t1) return null;
    } if (t0 <= 0 || t0 >= best) return null; return { t: t0, nx: nx * c.c + nz * c.s, ny, nz: -nx * c.s + nz * c.c, m: c.m, c };
  }
  sees(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz); return l < .01 || !this.ray(ax, ay, az, dx / l, dy / l, dz / l, l - .05); }
}
const BP = 6, RP = 6;
