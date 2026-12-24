// A falling body: sixteen points held together like joints, dropped from the exact pose somebody was in, pushed by what hit them, stopped by floors, walls, stairs and furniture.
import * as THREE from 'three'; import { reach, setWorldQuat } from './body.js';
const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4, DT = 1 / 90;
const P = ['Pelvis', 'Spine2', 'Neck', 'Head', 'L_UpperArm', 'R_UpperArm', 'L_Forearm', 'R_Forearm', 'L_Hand', 'R_Hand', 'L_Thigh', 'R_Thigh', 'L_Calf', 'R_Calf', 'L_Foot', 'R_Foot'], RAD = [.12, .13, .08, .11, .07, .07, .05, .05, .045, .045, .1, .1, .065, .065, .06, .06], MASS = [1, 1, .8, .6, .7, .7, .35, .35, .25, .25, 1, 1, .5, .5, .4, .4];
// bones between two points, and how short the soft ones may get
const LINK = [[0, 1], [1, 2], [2, 3], [1, 4], [1, 5], [4, 5], [2, 4], [2, 5], [10, 11], [0, 10], [0, 11], [1, 10, .86], [1, 11, .86], [4, 10, .8], [5, 11, .8], [4, 11, .86], [5, 10, .86], [4, 6], [6, 8], [5, 7], [7, 9], [10, 12], [12, 14], [11, 13], [13, 15], [1, 3, .84], [4, 3, .7], [5, 3, .7]], APART = [[4, 8, .3], [5, 9, .3], [10, 14, .42], [11, 15, .42], [12, 13, .15], [14, 15, .14], [8, 0, .2], [9, 0, .2], [12, 1, .38], [13, 1, .38]], TONE = [[0, 14], [0, 15], [1, 12], [1, 13], [10, 14], [11, 15], [4, 8], [5, 9], [3, 0]];
const a = new V(), b = new V(), c = new V(), d = new V(), m = new M(), q = new Q(), q2 = new Q();
const frame = (up, side, out) => { a.copy(up).normalize(); b.copy(side).addScaledVector(a, -side.dot(a)).normalize(); c.crossVectors(b, a); m.makeBasis(b, a, c); return out.setFromRotationMatrix(m); };
export class Ragdoll {
  constructor(s, W, dx, dz, part, force) {
    this.s = s; this.W = W; this.t = 0; this.acc = 0; this.still = 0; const B = this.B = s.B; this.x = P.map(n => new V().setFromMatrixPosition(B[n].matrixWorld)); const hq = new Q(); B.Head.matrixWorld.decompose(a, hq, b); this.x[3].add(c.set(.1, 0, 0).applyQuaternion(hq)); this.o = this.x.map(v => v.clone()); this.len = LINK.map(([i, j]) => this.x[i].distanceTo(this.x[j])); this.tone = TONE.map(([i, j]) => this.x[i].distanceTo(this.x[j])); this.dist = LINK.map((l, i) => this.len[i]);
    const wq = n => { const r = new Q(); B[n].matrixWorld.decompose(a, r, b); return r; }; this.q0 = Object.fromEntries(['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'].map(n => [n, wq(n)])); this.lo0 = this.low(new Q()).clone(); this.hi0 = this.high(new Q()).clone(); this.nd = this.x[3].clone().sub(this.x[2]).normalize();
    // what throws the body: its own speed, then the blow, strongest where it struck
    const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, k = Math.min(4, force), v = s.ov || a.set(0, 0, 0), boom = force > 2.2; this.x.forEach((p, i) => { let g = boom ? 2.6 : .35, up = boom ? 2.4 : 0; if (part === 1) g += i === 3 ? 3.4 : i === 2 ? 1.6 : i < 2 || i === 4 || i === 5 ? .7 : 0; else if (part === 2) g += i > 11 ? 2.4 : 0; else g += i === 1 ? 2.2 : i === 2 || i === 4 || i === 5 ? 1.7 : i === 3 ? 1 : 0; g *= k * (.8 + Math.random() * .4); this.o[i].set(p.x - (v.x * .9 + ux * g) * DT, p.y - up * k * .55 * DT, p.z - (v.z * .9 + uz * g) * DT); }); const f = this.front(new V()); if (!boom) for (const i of [12, 13]) this.o[i].addScaledVector(f, -(1.1 + Math.random() * 1.4) * DT); this.twist = (Math.random() - .5) * 2.2; for (const [i, g] of [[4, 1], [5, -1]]) this.o[i].addScaledVector(f, g * this.twist * DT);
  }
  low(o) { return frame(a.copy(this.x[1]).sub(this.x[0]), d.copy(this.x[11]).sub(this.x[10]), o); }
  high(o) { return frame(a.copy(this.x[2]).sub(this.x[1]).multiplyScalar(2).add(b.copy(this.x[1]).sub(this.x[0])), d.copy(this.x[5]).sub(this.x[4]), o); }
  front(o) { a.copy(this.x[1]).sub(this.x[0]).normalize(); d.copy(this.x[11]).sub(this.x[10]).normalize(); return o.crossVectors(a, d).normalize(); }
  step(dt) { if (this.done) return; this.acc = Math.min(.1, this.acc + dt); let n = 0; while (this.acc >= DT && n++ < 9) { this.acc -= DT; this.tick(); } this.write(); if (this.t > 1.1 && (this.still > 40 || this.t > 6)) this.done = 1; }
  tick() {
    const X = this.x, O = this.o, t = this.t += DT, W = this.W, box = []; for (const k of W.near(X[0].x, X[0].z, 1.5)) if (!k.pass) box.push(k); let mv = 0;
    for (let i = 0; i < 16; i++) { const p = X[i], o = O[i], vx = (p.x - o.x) * .994, vy = (p.y - o.y) * .994, vz = (p.z - o.z) * .994; mv = Math.max(mv, vx * vx + vy * vy + vz * vz); o.copy(p); p.x += vx; p.y += vy - 9.8 * DT * DT; p.z += vz; } this.still = mv < 9e-6 ? this.still + 1 : 0;
    const st = Math.max(0, 1 - t / .5) * .16, f = this.front(new V()); for (let it = 0; it < 7; it++) {
      for (let j = 0; j < LINK.length; j++) { const [i, k, lo] = LINK[j], L = this.len[j], p = X[i], r = X[k]; d.copy(r).sub(p); const D = d.length() || 1e-5; if (lo && D < L && D > L * lo) continue; const e = (D - (lo && D < L ? L * lo : L)) / D, w = MASS[i] + MASS[k]; p.addScaledVector(d, e * MASS[k] / w); r.addScaledVector(d, -e * MASS[i] / w); }
      for (const [i, k, L] of APART) { const p = X[i], r = X[k]; d.copy(r).sub(p); const D = d.length() || 1e-5; if (D >= L) continue; const e = (D - L) / D * .5; p.addScaledVector(d, e); r.addScaledVector(d, -e); }
      if (st > 0) TONE.forEach(([i, k], j) => { const p = X[i], r = X[k]; d.copy(r).sub(p); const D = d.length() || 1e-5, e = (D - this.tone[j]) / D * .5 * st; p.addScaledVector(d, e); r.addScaledVector(d, -e); });
      // knees bend forward, elbows back
      for (const [u, k, w, g] of [[10, 12, 14, 1], [11, 13, 15, 1], [4, 6, 8, -1], [5, 7, 9, -1]]) { a.copy(X[u]).add(X[w]).multiplyScalar(.5); const e = (X[k].x - a.x) * f.x + (X[k].y - a.y) * f.y + (X[k].z - a.z) * f.z, z = .015 - e * g; if (z > 0) X[k].addScaledVector(f, g * z * .5); }
      for (let i = 0; i < 16; i++) this.bump(X[i], O[i], RAD[i], W, box); }
  }
  bump(p, o, r, W, box) {
    const g = W.terrain(p.x, p.z) + r; let hit = 0; if (p.y < g) { p.y = g; hit = 1; } for (const k of box) { const dx = p.x - k.x, dz = p.z - k.z, x = dx * k.c - dz * k.s, z = dx * k.s + dz * k.c, y = p.y - k.y; if (Math.abs(x) >= k.hx + r || Math.abs(z) >= k.hz + r) continue; const hy = k.ramp ? W.top(k, Math.max(-k.hz, Math.min(k.hz, z))) - k.y : k.hy; if (y >= hy + r || y <= -k.hy - r) continue;
      const ex = k.hx + r - Math.abs(x), ez = k.hz + r - Math.abs(z), et = hy + r - y, eb = y + k.hy + r; let nx = 0, nz = 0, ny = 0; if (k.ramp || et < .3 && et <= ex * 1.6 && et <= ez * 1.6 || et < ex && et < ez) ny = et; else if (eb < ex && eb < ez && eb < et) ny = -eb; else if (ex < ez) nx = ex * Math.sign(x || 1); else nz = ez * Math.sign(z || 1); p.x += nx * k.c + nz * k.s; p.z += -nx * k.s + nz * k.c; p.y += ny; hit = 1; }
    if (hit) { o.x += (p.x - o.x) * .3; o.z += (p.z - o.z) * .3; o.y += (p.y - o.y) * .55; }
  }
  // the points put back on the skeleton
  write() {
    const B = this.B, X = this.x, lo = this.low(q).multiply(q2.copy(this.lo0).invert()).clone(), hi = this.high(q).multiply(q2.copy(this.hi0).invert()).clone(), Bip = B.Pelvis.parent; Bip.parent.updateWorldMatrix(true, false); Bip.position.copy(X[0]).applyMatrix4(m.copy(Bip.parent.matrixWorld).invert()); Bip.updateMatrix(); Bip.updateWorldMatrix(false, false); const put = (n, dq) => { B[n].updateWorldMatrix(false, false); setWorldQuat(B[n], dq.clone().multiply(this.q0[n])); }; put('Pelvis', lo); put('Spine', lo.clone().slerp(hi, .25)); put('Spine1', lo.clone().slerp(hi, .6)); put('Spine2', hi); const hd = d.copy(X[3]).sub(X[2]).normalize().clone(), nq = new Q().setFromUnitVectors(this.nd.clone().applyQuaternion(hi), hd).multiply(hi); put('Neck', hi.clone().slerp(nq, .5)); put('Head', nq);
    for (const [s, u, e, h] of [['L', 4, 6, 8], ['R', 5, 7, 9]]) { B[s + '_Clavicle'].updateWorldMatrix(false, false); this.limb(B[s + '_UpperArm'], B[s + '_Forearm'], B[s + '_Hand'], X[u], X[e], X[h]); } for (const [s, u, e, h] of [['L', 10, 12, 14], ['R', 11, 13, 15]]) this.limb(B[s + '_Thigh'], B[s + '_Calf'], B[s + '_Foot'], X[u], X[e], X[h]);
  }
  limb(up, fore, end, p, k, e) { up.updateWorldMatrix(false, false); const o = new V().setFromMatrixPosition(up.matrixWorld).sub(p).multiplyScalar(.5), pole = new V().copy(k).sub(p).sub(b.copy(e).sub(p).multiplyScalar(.5)); if (pole.lengthSq() < 1e-6) this.front(pole); reach(up, fore, end, o.add(e), pole.normalize(), null); }
}
