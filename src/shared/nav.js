// Walkable grid and path search for the computer soldiers, one cell per metre at ground level.
export class Nav {
  constructor(w) {
    this.w = w; const n = this.n = w.S; this.o = w.o; this.y = new Float32Array(n * n); this.ok = new Uint8Array(n * n); this.g = new Float32Array(n * n); this.from = new Int32Array(n * n); this.mark = new Uint32Array(n * n); this.run = 0; const p = {};
    for (let j = 10; j < n - 10; j++) for (let i = 10; i < n - 10; i++) { const x = i - this.o + .5, z = j - this.o + .5, k = j * n + i, y = w.ground(x, z, w.terrain(x, z) + .3); this.y[k] = y; if (w.gc && w.gc.ramp) continue; p.x = x; p.z = z; p.y = y; const hit = w.push(p, 1.7, .36), d = Math.hypot(p.x - x, p.z - z); if (d < .32 && w.slope(x, z)[2] < .95) this.ok[k] = hit ? 1 : 2; }
    this.heap = []; this.hk = []; this.shut = new Uint32Array(n * n);
  }
  cell(x, z) { const i = Math.floor(x + this.o), j = Math.floor(z + this.o); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  pos(k) { return [k % this.n - this.o + .5, Math.floor(k / this.n) - this.o + .5]; }
  snap(x, z) { const c = this.cell(x, z); if (c >= 0 && this.ok[c]) return c; for (let r = 1; r < 7; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const k = this.cell(x + a, z + b); if (k >= 0 && this.ok[k]) return k; } return -1; }
  link(a, b, d) { return this.ok[b] && Math.abs(this.y[a] - this.y[b]) < (d > 1 ? .75 : .6); }
  push(k, f) { const h = this.heap, K = this.hk; let i = h.length; h.push(k); K.push(f); while (i) { const p = (i - 1) >> 1; if (K[p] <= f) break; h[i] = h[p]; K[i] = K[p]; i = p; } h[i] = k; K[i] = f; }
  pop() { const h = this.heap, K = this.hk, t = h[0], l = h.pop(), f = K.pop(); if (h.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && K[c + 1] < K[c]) c++; if (K[c] >= f) break; h[i] = h[c]; K[i] = K[c]; i = c; } h[i] = l; K[i] = f; } return t; }
  path(x0, z0, x1, z1, max = 26000) {
    const s = this.snap(x0, z0), e = this.snap(x1, z1), n = this.n; if (s < 0 || e < 0) return null; const R = ++this.run, ex = e % n, ez = Math.floor(e / n); this.heap.length = this.hk.length = 0; this.g[s] = 0; this.from[s] = -1; this.mark[s] = R; this.push(s, 0); let c = 0, best = s, bd = 1e9; const H = k => { const a = Math.abs(k % n - ex), b = Math.abs(Math.floor(k / n) - ez); return Math.max(a, b) + .414 * Math.min(a, b); };
    while (this.heap.length && c++ < max) { const k = this.pop(); if (k === e) { best = e; break; } if (this.shut[k] === R) continue; this.shut[k] = R; const g0 = this.g[k], h = H(k); if (h < bd) { bd = h; best = k; }
      for (let d = 0; d < 8; d++) { const dx = DX[d], dz = DZ[d], q = k + dx + dz * n; if (!this.link(k, q, d < 4 ? 1 : 1.4)) continue; if (d > 3 && (!this.link(k, k + dx, 1) || !this.link(k, k + dz * n, 1))) continue; const g = g0 + (d < 4 ? 1 : 1.414) * (this.ok[q] === 1 ? 1.7 : 1); if (this.shut[q] === R || this.mark[q] === R && this.g[q] <= g) continue; this.mark[q] = R; this.g[q] = g; this.from[q] = k; this.push(q, g + H(q)); } }
    const P = []; for (let k = best; k >= 0; k = this.from[k]) P.push(k); P.reverse(); const out = []; let a = 0; for (let i = 2; i < P.length; i++) if (!this.clear(P[a], P[i])) { out.push(this.pos(P[i - 1])); a = i - 1; } out.push(this.pos(P[P.length - 1])); return out;
  }
  clear(a, b) { const n = this.n, x0 = a % n, z0 = Math.floor(a / n), x1 = b % n, z1 = Math.floor(b / n), m = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 2; let l = a; for (let i = 1; i <= m; i++) { const k = Math.round(z0 + (z1 - z0) * i / m) * n + Math.round(x0 + (x1 - x0) * i / m); if (k === l) continue; if (this.ok[k] !== 2 || Math.abs(this.y[k] - this.y[l]) > .6) return false; l = k; } return true; }
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
