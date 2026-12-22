/* All artwork, drawn in code: skies, terrain, clockwork-bird pilots, guns and effects. */
(function () {
'use strict';
const RW = window.RW, T2 = Math.PI * 2;
function cv(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function sprite(w, h, draw, k) { // a drawing centred on 0,0, stored k times larger than life
  k = k || 3; const c = cv(w * k, h * k), g = c.getContext('2d'); g.scale(k, k); g.translate(w / 2, h / 2); g.lineJoin = g.lineCap = 'round'; draw(g); c.lw = w; c.lh = h; return c;
}
const put = (g, s, x, y) => g.drawImage(s, x - s.lw / 2, y - s.lh / 2, s.lw, s.lh);
function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
function mix(a, b, t) { a = hex(a); b = hex(b); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const lite = (c, t) => mix(c, '#ffffff', t), dark = (c, t) => mix(c, '#0a0610', t);
function rgba(c, a) { const h = hex(c); return `rgba(${h[0]},${h[1]},${h[2]},${a})`; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function poly(g, p) { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); }
function lin(g, x1, y1, x2, y2, cs) { const l = g.createLinearGradient(x1, y1, x2, y2); cs.forEach((c, i) => l.addColorStop(i / (cs.length - 1), c)); return l; }
function dot(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, T2); g.fill(); }
function ink(g, w) { g.strokeStyle = '#1a1019'; g.lineWidth = w || 1.6; g.stroke(); }

/* ---------- glows ---------- */
const glows = {};
function glow(c) { // soft round light, 128px
  if (glows[c]) return glows[c];
  const s = cv(128, 128), g = s.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, rgba(c, 1)); r.addColorStop(.25, rgba(c, .5)); r.addColorStop(.6, rgba(c, .12)); r.addColorStop(1, rgba(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return glows[c] = s;
}
const puffs = {};
function puff(c) { // smoke ball
  if (puffs[c]) return puffs[c];
  const s = cv(96, 96), g = s.getContext('2d'), r = RW.rng(c.length * 91 + parseInt(c.slice(1), 16));
  for (let i = 0; i < 16; i++) { const a = r() * T2, d = r() * 22, q = 12 + r() * 14, x = 48 + Math.cos(a) * d, y = 48 + Math.sin(a) * d, l = g.createRadialGradient(x - 3, y - 5, 0, x, y, q); const k = mix(c, r() < .5 ? '#ffffff' : '#000000', r() * .18); l.addColorStop(0, rgba(k, .5)); l.addColorStop(1, rgba(k, 0)); g.fillStyle = l; g.fillRect(0, 0, 96, 96); }
  return puffs[c] = s;
}

/* ---------- lit surface textures ----------
   Each is a small height field, shaded by a light from the upper left, that repeats without a seam. */
const TEX = 640, texCache = {};
function lattice(seed, n) { const r = RW.rng(seed), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
function field(seed, nx, ny, out, amp, ridged) { // one octave of wrapped value noise
  const n = Math.max(nx, ny), a = lattice(seed, n);
  for (let y = 0; y < TEX; y++) { const v = y / TEX * ny, j = v | 0, fy = v - j, sy = fy * fy * (3 - 2 * fy), j0 = j * n, j1 = (j + 1) % ny * n; for (let x = 0; x < TEX; x++) { const u = x / TEX * nx, i = u | 0, fx = u - i, sx = fx * fx * (3 - 2 * fx), i1 = (i + 1) % nx, p = a[j0 + i], q = a[j0 + i1], s = a[j1 + i], t = a[j1 + i1], k = p + (q - p) * sx + (s + (t - s) * sx - p - (q - p) * sx) * sy; out[y * TEX + x] += amp * (ridged ? 1 - Math.abs(k * 2 - 1) : k); } }
}
function cells(seed, n, out, amp) { // cracked stones: distance between the two nearest seeds
  const r = RW.rng(seed), px = [], py = [], ph = []; for (let i = 0; i < n * n; i++) { px.push(r()); py.push(r()); ph.push(r()); }
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { const u = x / TEX * n, v = y / TEX * n, ci = u | 0, cj = v | 0; let a = 9, b = 9, h = 0; for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { const k = (cj + dj + n) % n * n + (ci + di + n) % n, ex = ci + di + px[k] - u, ey = cj + dj + py[k] - v, d = ex * ex + ey * ey; if (d < a) { b = a; a = d; h = ph[k]; } else if (d < b) b = d; } const e = Math.sqrt(b) - Math.sqrt(a); out[y * TEX + x] += amp * (Math.min(1, e * 4.5) * .75 + h * .35); }
}
function surface(kind, C) {
  const key = kind + C.join(); if (texCache[key]) return texCache[key];
  const h = new Float32Array(TEX * TEX), stain = new Float32Array(TEX * TEX); let depth = 9;
  if (kind === 'rock') { cells(5, 7, h, .5); cells(8, 19, h, .16); field(1, 6, 6, h, .4); field(2, 14, 14, h, .22, 1); field(3, 40, 40, h, .1); field(4, 120, 120, h, .06); field(9, 4, 8, stain, 1); depth = 13; }
  if (kind === 'ice') { cells(5, 5, h, .3); field(1, 5, 5, h, .5); field(2, 11, 20, h, .22, 1); field(3, 60, 60, h, .05); field(9, 4, 5, stain, 1); depth = 9; }
  if (kind === 'metal') { field(1, 6, 6, h, .12); field(2, 10, 160, h, .07); field(3, 160, 160, h, .06); field(4, 24, 24, h, .1, 1); field(9, 7, 5, stain, .7); field(10, 34, 26, stain, .3); depth = 7; }
  if (kind === 'wood') { field(1, 4, 60, h, .3); field(2, 9, 150, h, .22); field(3, 5, 26, h, .22, 1); field(9, 5, 9, stain, 1); depth = 7; }
  const c = cv(TEX, TEX), g = c.getContext('2d'), im = g.createImageData(TEX, TEX), d = im.data, hi = hex(C[0]), md = hex(C[1]), lo = hex(C[2]), rust = [150, 74, 38];
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const i = y * TEX + x, gx = h[y * TEX + (x + 1) % TEX] - h[y * TEX + (x + TEX - 1) % TEX], gy = h[(y + 1) % TEX * TEX + x] - h[(y + TEX - 1) % TEX * TEX + x], l = 1 / Math.sqrt(1 + depth * depth * (gx * gx + gy * gy)), light = Math.max(0, (depth * (gx * .5 + gy * .7) + .62) * l), t = Math.min(1, Math.max(0, h[i] * .8 + stain[i] * .5 - .28)), w = .5 + light * .85;
    for (let k = 0; k < 3; k++) { let v = t < .5 ? lo[k] + (md[k] - lo[k]) * (.45 + t * 1.1) : md[k] + (hi[k] - md[k]) * (t * 2 - 1); if (kind === 'metal' && stain[i] > .56) v += (rust[k] - v) * Math.min(.7, (stain[i] - .56) * 4); d[i * 4 + k] = Math.min(255, v * w); } d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); return texCache[key] = c;
}
function paper(g, kind, C) { const p = g.createPattern(surface(kind, C), 'repeat'); p.setTransform(new DOMMatrix().scale(.8)); return p; }
let grime; function weather(s) { // scratches, soot and a rim of light, on top of a painted part
  if (!grime) { grime = cv(256, 256); const g = grime.getContext('2d'), r = RW.rng(77); for (let i = 0; i < 70; i++) { const x = r() * 256, y = r() * 256, q = 8 + r() * 26, l = g.createRadialGradient(x, y, 0, x, y, q); l.addColorStop(0, `rgba(30,14,16,${.05 + r() * .17})`); l.addColorStop(1, 'rgba(30,14,16,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 256); } for (let i = 0; i < 150; i++) { const x = r() * 256, y = r() * 256, a = r() * T2, q = 3 + r() * 13; g.strokeStyle = r() < .6 ? `rgba(255,244,225,${.12 + r() * .3})` : `rgba(20,8,14,${.15 + r() * .3})`; g.lineWidth = .5 + r() * .9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); g.stroke(); } }
  const g = s.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.drawImage(grime, 0, 0, 256, 256, 0, 0, Math.max(256, s.width), Math.max(256, s.height)); g.fillStyle = lin(g, s.width * .2, 0, s.width * .7, s.height, ['rgba(255,246,220,.3)', 'rgba(255,246,220,0)', 'rgba(16,4,22,.42)']); g.fillRect(0, 0, s.width, s.height); g.globalCompositeOperation = 'source-over'; return s;
}

/* ---------- pilots: clockwork birds ---------- */
const LOOK = [
  { c: '#f2683c', a: '#ffd9a0', eye: '#8ff7ff' }, { c: '#6d86a8', a: '#e8c15a', eye: '#ffb84a' }, { c: '#f0b429', a: '#5b3a8c', eye: '#ff7ad1' },
  { c: '#5d4a8a', a: '#c9d2e8', eye: '#ff5a5a' }, { c: '#6fa53f', a: '#f3e6b8', eye: '#ffe45a' }, { c: '#23a5a0', a: '#ff9ac0', eye: '#c8ff6a' },
];
const TEAM = ['#ef4b35', '#2b9fe0'];
const birds = {};
function bird(ch, col) {
  const key = ch + col; if (birds[key]) return birds[key];
  const L = LOOK[ch], c = col || L.c, a = L.a, d = dark(c, .45), l = lite(c, .4), steel = '#8d8791', b = {};
  const wide = ch === 1 ? 1.16 : ch === 4 ? 1.12 : ch === 5 ? .92 : 1;
  b.body = sprite(56, 56, g => {
    g.scale(wide, 1);
    g.fillStyle = lin(g, -15, 0, 15, 0, [l, c, d]); g.beginPath(); g.moveTo(-9, -15); g.quadraticCurveTo(12, -19, 14, -3); g.quadraticCurveTo(15, 13, 2, 16); g.quadraticCurveTo(-14, 16, -14, 1); g.quadraticCurveTo(-14, -10, -9, -15); g.fill(); ink(g);
    g.save(); g.clip(); g.fillStyle = lin(g, 0, -8, 0, 16, [lite(a, .3), a, dark(a, .3)]); g.beginPath(); g.ellipse(9, 5, 10, 13, .1, 0, T2); g.fill(); g.strokeStyle = 'rgba(30,10,20,.45)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(30,10,20,.3)'; g.beginPath(); g.moveTo(-16, -6); g.lineTo(3, -7); g.moveTo(-16, 7); g.lineTo(1, 8); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 12, 3.6, 4.6); g.stroke(); g.restore();
    dot(g, 8, 3, 4.6, '#2b2028'); dot(g, 8, 3, 3.4, '#fdf3d6'); g.strokeStyle = '#d6372c'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(8, 3); g.lineTo(10, 1); g.stroke();
    [[-10, -9], [-11, 3], [-7, 11]].forEach(q => dot(g, q[0], q[1], 1.1, dark(c, .6)));
  });
  b.head = sprite(76, 70, g => {
    const beak = (pts, col2) => { g.fillStyle = lin(g, 0, -6, 0, 10, [lite(col2, .35), col2, dark(col2, .35)]); poly(g, pts); g.fill(); ink(g); };
    const eye = (x, y, r) => { dot(g, x, y, r + 2.4, '#2b2028'); g.fillStyle = steel; g.beginPath(); g.arc(x, y, r + 1.5, 0, T2); g.lineWidth = 1.2; g.strokeStyle = lite(steel, .5); g.stroke(); dot(g, x, y, r, dark(L.eye, .35)); dot(g, x + .6, y, r * .72, L.eye); dot(g, x + r * .3, y - r * .35, r * .26, '#fff'); };
    const skull = (rx, ry) => { g.fillStyle = lin(g, -6, -ry, 6, ry, [l, c, d]); g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, T2); g.fill(); ink(g); };
    if (ch === 0) { g.strokeStyle = d; g.lineWidth = 2; g.beginPath(); g.moveTo(-3, -13); g.quadraticCurveTo(-8, -22, -14, -20); g.stroke(); dot(g, -14, -20, 2.6, a); beak([[10, -2], [24, 3], [10, 8]], '#ffb43a'); skull(15, 14); eye(6, -2, 5); g.fillStyle = rgba(a, .9); g.beginPath(); g.ellipse(-3, 8, 7, 3, 0, 0, T2); g.fill(); }
    if (ch === 1) { beak([[10, -5], [21, -3], [22, 7], [16, 11], [9, 9]], '#b9a27a'); g.fillStyle = lin(g, 0, -14, 0, 13, [l, c, d]); rr(g, -16, -13, 30, 26, 8); g.fill(); ink(g); g.fillStyle = dark(c, .3); rr(g, -17, -16, 31, 8, 3); g.fill(); ink(g); eye(6, 0, 4.4); [[-12, 8], [-6, 8]].forEach(q => dot(g, q[0], q[1], 1.2, d)); }
    if (ch === 2) { [[-20, -22, -.5], [-14, -28, -.2], [-5, -29, .1]].forEach((q, i) => { g.strokeStyle = i % 2 ? a : lite(a, .3); g.lineWidth = 4; g.beginPath(); g.moveTo(-4, -8); g.quadraticCurveTo(q[0] * .4, q[1] * .8, q[0], q[1]); g.stroke(); }); beak([[9, -3], [22, 1], [19, 9], [14, 6], [9, 8]], '#ff7f50'); skull(14, 13); eye(5, -2, 5.4); }
    if (ch === 3) { beak([[8, -5], [33, 6], [34, 9], [9, 8]], '#c9c2b4'); skull(14, 12); g.fillStyle = '#2b2028'; g.beginPath(); g.ellipse(-3, -10, 15, 4, -.12, 0, T2); g.fill(); ink(g); g.fillStyle = dark(c, .35); g.beginPath(); g.moveTo(-10, -11); g.lineTo(-7, -23); g.lineTo(6, -23); g.lineTo(7, -13); g.fill(); ink(g); g.fillStyle = a; g.fillRect(-9, -15, 15, 2.6); eye(5, -1, 4.4); }
    if (ch === 4) { beak([[11, -1], [21, 0], [22, 6], [11, 8]], '#e8963c'); skull(17, 13); g.fillStyle = lin(g, 0, -20, 0, -4, [lite(a, .3), a, dark(a, .3)]); g.beginPath(); g.arc(-1, -4, 15, Math.PI, 0); g.fill(); ink(g); g.strokeStyle = d; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-1, -19); g.lineTo(-1, -5); g.stroke(); eye(7, 1, 4); eye(-3, 1, 3.4); }
    if (ch === 5) { [[-24, -10], [-26, -2], [-23, 6]].forEach((q, i) => { g.fillStyle = i === 1 ? a : c; g.beginPath(); g.moveTo(-6, -7 + i * 4); g.lineTo(q[0], q[1]); g.lineTo(-6, 2 + i * 4); g.fill(); ink(g, 1.2); }); beak([[9, -4], [27, -1], [10, 6]], '#f7e3b0'); skull(13, 12); g.fillStyle = '#2b2028'; rr(g, -6, -7, 20, 9, 4.5); g.fill(); g.fillStyle = lin(g, -4, 0, 13, 0, [dark(L.eye, .4), L.eye]); rr(g, -4, -5.4, 16, 5.8, 3); g.fill(); dot(g, 9, -3.6, 1.2, '#fff'); }
  });
  b.leg = sprite(14, 22, g => { g.strokeStyle = '#1a1019'; g.lineWidth = 6; g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 7); g.stroke(); g.strokeStyle = lite(steel, .1); g.lineWidth = 3.4; g.stroke(); dot(g, 0, -7, 3, c); });
  b.foot = sprite(24, 14, g => { g.strokeStyle = '#1a1019'; g.lineWidth = 5; g.beginPath(); g.moveTo(-7, 3); g.lineTo(0, -1); g.lineTo(9, 3); g.moveTo(0, -1); g.lineTo(3, 4); g.stroke(); g.strokeStyle = '#e0a03c'; g.lineWidth = 2.6; g.stroke(); });
  b.blade = sprite(20, 48, g => { g.fillStyle = lin(g, -7, 0, 7, 0, [l, c, d]); g.beginPath(); g.moveTo(-3, 20); g.quadraticCurveTo(-9, -4, 0, -21); g.quadraticCurveTo(9, -4, 3, 20); g.closePath(); g.fill(); ink(g, 1.4); g.strokeStyle = a; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 16); g.lineTo(0, -12); g.stroke(); });
  b.pack = sprite(26, 34, g => { g.fillStyle = lin(g, -8, 0, 8, 0, ['#c9c3cc', '#77707c', '#3c3642']); rr(g, -7, -11, 13, 22, 5); g.fill(); ink(g); g.fillStyle = a; g.fillRect(-7, -4, 13, 3); g.fillStyle = '#2b2028'; poly(g, [[-5, 11], [5, 11], [7, 16], [-7, 16]]); g.fill(); });
  b.arm = sprite(20, 20, g => { dot(g, 0, 0, 6.2, '#1a1019'); dot(g, 0, 0, 4.8, c); dot(g, -1.4, -1.6, 1.7, l); });
  for (const k of ['body', 'head', 'blade', 'pack', 'arm', 'leg']) weather(b[k]);
  b.c = c; b.a = a; b.eye = L.eye;
  return birds[key] = b;
}
function drawBird(g, b, s) { // s: x y aim run(phase) spd og cr jet glide wep kick t dash rel hurt melee
  const f = Math.cos(s.aim) < 0 ? -1 : 1, aim = f > 0 ? s.aim : Math.PI - s.aim, sp = RW.clamp(s.vx * f / 225, -1.3, 1.3), low = s.cr ? 11 : 0;
  const bob = s.og && Math.abs(sp) > .1 ? Math.abs(Math.sin(s.run)) * -2.5 : Math.sin(s.t * 2.4) * .7, lean = s.og ? sp * .1 : sp * .24;
  g.save(); g.translate(s.x, s.y); g.scale(f, 1);
  // wings
  const open = s.wing, flap = s.glide ? Math.sin(s.t * 7) * .06 : s.jet ? Math.sin(s.t * 40) * .05 : 0;
  g.save(); g.translate(-10, -7 + bob + low); g.rotate(lean);
  for (let i = 0; i < 4; i++) { g.save(); g.rotate(-2.75 + open * (.62 - i * .42) + i * .13 * (1 - open) + flap * (i + 1)); g.scale(.8 + open * .35, .72 + open * .5); put(g, b.blade, 0, -20); g.restore(); }
  put(g, b.pack, -2, 4); g.restore();
  // legs with a backwards knee
  for (let i = 0; i < 2; i++) {
    const ph = s.run + i * Math.PI, sw = s.og ? Math.sin(ph) * 11 * Math.min(1, Math.abs(sp) * 1.5) : -5 - i * 5 - sp * 5, up = s.og ? Math.max(0, Math.cos(ph)) * 8 * Math.min(1, Math.abs(sp) * 1.5) : i * 4 + 1;
    const hx = i ? -3 : 4, hy = 8 + bob + low, fx = hx + sw * (sp < 0 ? -1 : 1), fy = 27 - up, L1 = 11, dx = fx - hx, dy = fy - hy, d = Math.min(21, Math.hypot(dx, dy)) || 1, h = Math.sqrt(Math.max(0, L1 * L1 - d * d / 4)), kx = hx + dx / 2 - dy / d * h, ky = hy + dy / 2 + dx / d * h;
    if (i) g.globalAlpha *= .85;
    [[hx, hy, kx, ky], [kx, ky, fx, fy]].forEach(q => { g.save(); g.translate((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); g.rotate(Math.atan2(q[3] - q[1], q[2] - q[0]) - Math.PI / 2); g.scale(1, .75); put(g, b.leg, 0, 0); g.restore(); });
    g.save(); g.translate(fx, fy); if (!s.og) g.rotate(.6); put(g, b.foot, 1, 0); g.restore();
    if (i) g.globalAlpha /= .85;
  }
  g.save(); g.translate(0, bob + low); g.rotate(lean); put(g, b.body, 0, 0);
  g.save(); g.translate(2, -19); g.rotate(RW.clamp(aim, -.9, .9) * .42 - lean * .5); put(g, b.head, 0, 0); g.restore(); g.restore();
  // gun and hands
  g.save(); g.translate(0, (s.cr ? 0 : -8) + bob * .5 + 6 - (s.cr ? 0 : 0)); g.translate(0, -6); g.rotate(aim);
  if (s.melee > 0) { g.rotate(-1.5 + (1 - s.melee) * 2.9); put(g, wrench(), 26, 0); put(g, b.arm, 9, 1); }
  else { g.rotate(s.rel ? .55 + Math.sin(s.t * 14) * .08 : 0); const k = GUNS[s.wep] || GUNS[0]; g.translate(-(s.kick || 0) * 7, 0); put(g, gun(s.wep, s.spin ? Math.floor(s.t * 30) % 2 : 0), k.x, 1); put(g, b.arm, 6, 4); if (k.two) put(g, b.arm, k.two, 4); }
  g.restore(); g.restore();
}

/* ---------- guns, drawn pointing right ---------- */
const GUNS = [{ x: 24 }, { x: 28, two: 24 }, { x: 32, two: 27 }, { x: 32, two: 28 }, { x: 40, two: 30 }, { x: 30, two: 24 }, { x: 30, two: 25 }, { x: 34, two: 27 }, { x: 34, two: 22 }, { x: 28, two: 22 }, { x: 28, two: 22 }];
const gunCache = {};
function gun(i, f) {
  const key = i + '-' + (f || 0); if (gunCache[key]) return gunCache[key];
  const ST = ['#e4e0ea', '#8b8593', '#46404d'], BR = ['#ffe09a', '#d99a3a', '#7d4a1e'], WD = ['#c98a55', '#8a5230', '#4d2a1c'];
  return gunCache[key] = weather(sprite(92, 40, g => {
    const bar = (x, y, w, h, c, r) => { g.fillStyle = lin(g, 0, y, 0, y + h, c); rr(g, x, y, w, h, r === undefined ? 2 : r); g.fill(); ink(g, 1.5); };
    const grip = (x, c) => { g.fillStyle = lin(g, 0, 0, 0, 12, c || WD); poly(g, [[x, 2], [x + 7, 2], [x + 4, 13], [x - 3, 12]]); g.fill(); ink(g, 1.5); };
    const paint = c => [lite(c, .4), c, dark(c, .4)];
    switch (i) {
      case 0: grip(-12); bar(-14, -5, 30, 8, BR); for (let k = 0; k < 3; k++) bar(10, -6 + k * 3, 10, 3, ST, 1); break;
      case 1: grip(-14); bar(-20, -5, 34, 10, paint('#3f8f7a')); bar(14, -2.5, 14, 5, ST); bar(-2, 4, 7, 13, BR); for (let k = 0; k < 3; k++) dot(g, -12 + k * 5, 0, 1.4, '#123'); break;
      case 2: bar(-34, -3, 16, 9, WD, 3); grip(-14); bar(-20, -6, 36, 11, ST); bar(16, -3, 20, 5, ST); g.fillStyle = BR[1]; g.beginPath(); for (let k = 0; k < 16; k++) { const r = k % 2 ? 8.5 : 6.4, a = k / 16 * T2; g.lineTo(1 + Math.cos(a) * r, 5 + Math.sin(a) * r); } g.closePath(); g.fill(); ink(g, 1.4); dot(g, 1, 5, 2.4, '#3a2a24'); break;
      case 3: bar(-34, -2, 20, 9, WD, 3); grip(-12); bar(-16, -6, 22, 11, BR); g.fillStyle = lin(g, 0, -8, 0, 8, ST); poly(g, [[6, -5], [24, -8], [27, -8], [27, 8], [24, 8], [6, 5]]); g.fill(); ink(g, 1.5); bar(4, 3, 14, 6, WD, 3); break;
      case 4: bar(-42, -2, 24, 8, WD, 3); grip(-16); bar(-20, -4, 28, 8, paint('#4b6a8c')); bar(8, -2, 34, 4, ST, 1); bar(-14, -12, 20, 6, BR, 3); dot(g, 5, -9, 2.4, '#8ff7ff'); bar(38, -3.5, 6, 7, ST); break;
      case 5: grip(-10); bar(-28, -7, 48, 13, paint('#c65a34'), 5); g.fillStyle = lin(g, 0, -10, 0, 10, BR); g.beginPath(); g.ellipse(-6, -2, 13, 11, 0, 0, T2); g.fill(); ink(g, 1.5); bar(-10, -17, 8, 5, BR, 2); bar(18, -9, 8, 17, ST, 3); break;
      case 6: grip(-12); g.fillStyle = lin(g, 0, 0, 0, 14, paint('#d2432e')); rr(g, -24, 2, 24, 11, 5); g.fill(); ink(g, 1.5); bar(-22, -6, 32, 8, ST); bar(10, -3, 16, 5, BR); g.fillStyle = '#2b2028'; poly(g, [[25, -5], [33, -7], [33, 5], [25, 3]]); g.fill(); dot(g, 32, 4, 2, '#5ad1ff'); break;
      case 7: bar(-32, -3, 14, 9, paint('#5b4a9c'), 3); grip(-14); bar(-20, -6, 24, 11, paint('#5b4a9c')); for (let k = 0; k < 4; k++) { bar(5 + k * 8, -7 + k * .6, 4, 13 - k * 1.2, BR, 1.5); } bar(4, -1.5, 32, 3, ['#d8ffff', '#6fe8ff', '#2a8fc0'], 1); dot(g, 38, 0, 3.4, '#c9ffff'); break;
      case 8: bar(-28, -9, 26, 18, paint('#7a8a3c'), 4); bar(-20, -15, 14, 6, WD, 3); for (let k = 0; k < 4; k++) bar(-2, -8 + k * 4 + (f ? 1.6 : 0), 34, 3, ST, 1); bar(6, -10, 5, 19, BR); bar(26, -10, 5, 19, BR); break;
      case 9: grip(-12); bar(-22, -4, 40, 9, paint('#c99a2e')); g.fillStyle = '#d8dde6'; g.beginPath(); for (let k = 0; k < 20; k++) { const r = k % 2 ? 11 : 8, a = k / 20 * T2; g.lineTo(10 + Math.cos(a) * r, -5 + Math.sin(a) * r * .55); } g.closePath(); g.fill(); ink(g, 1.4); dot(g, 10, -5, 2.4, '#5a4a40'); bar(16, -3, 10, 4, ST); break;
      case 10: grip(-12); bar(-24, -9, 42, 18, paint('#4d5a66'), 4); for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) { dot(g, 21 + x * .1, -5 + y * 5, 2.6, '#1a1019'); dot(g, 21, -5 + y * 5, 1.3, '#ff7a4a'); } g.fillStyle = '#ffcf3a'; for (let k = 0; k < 4; k++) { poly(g, [[-20 + k * 9, 9], [-16 + k * 9, 9], [-12 + k * 9, 4], [-16 + k * 9, 4]]); g.fill(); } break;
    }
  }));
}
let wr; function wrench() { return wr || (wr = sprite(56, 26, g => { g.fillStyle = lin(g, 0, -5, 0, 5, ['#eceaf0', '#98929e', '#4a4450']); g.beginPath(); g.moveTo(-24, -3); g.lineTo(8, -3); g.lineTo(13, -9); g.lineTo(23, -9); g.lineTo(16, -2); g.lineTo(16, 2); g.lineTo(23, 9); g.lineTo(13, 9); g.lineTo(8, 3); g.lineTo(-24, 3); g.closePath(); g.fill(); ink(g); })); }

/* ---------- things lying about ---------- */
const ICON = { hp: '#ff5a5a', ar: '#58b7ff', nade: '#a8d84a', mine: '#ff9a3a', flask: '#ff6a2a', fuel: '#5cf0d0', rage: '#ff4fa0', w: '#ffe09a' };
const itemCache = {};
function item(k) {
  return itemCache[k] || (itemCache[k] = sprite(44, 44, g => {
    const c = ICON[k];
    if (k === 'hp') { g.fillStyle = lin(g, 0, -12, 0, 12, ['#fff7e8', '#d9cdbb']); rr(g, -15, -10, 30, 22, 5); g.fill(); ink(g); g.strokeStyle = '#1a1019'; g.beginPath(); g.arc(0, -11, 6, Math.PI, 0); g.stroke(); g.fillStyle = c; g.fillRect(-3, -6, 6, 15); g.fillRect(-7.5, -1.5, 15, 6); }
    if (k === 'ar') { g.fillStyle = lin(g, -12, 0, 12, 0, [lite(c, .5), c, dark(c, .4)]); g.beginPath(); g.moveTo(0, -15); g.lineTo(13, -10); g.quadraticCurveTo(13, 8, 0, 16); g.quadraticCurveTo(-13, 8, -13, -10); g.closePath(); g.fill(); ink(g); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-7, -6); g.lineTo(0, 1); g.lineTo(7, -6); g.moveTo(-7, 1); g.lineTo(0, 8); g.lineTo(7, 1); g.stroke(); }
    if (k === 'nade') { g.save(); g.translate(-7, 3); g.scale(.95, .95); put(g, ammo(0), 0, 0); g.restore(); g.save(); g.translate(7, 5); put(g, ammo(0), 0, 0); g.restore(); }
    if (k === 'mine') { g.save(); g.scale(1.2, 1.2); put(g, ammo(1), 0, 2); g.restore(); }
    if (k === 'flask') { g.save(); g.scale(1.3, 1.3); put(g, ammo(2), 0, 0); g.restore(); }
    if (k === 'fuel') { g.fillStyle = lin(g, -9, 0, 9, 0, ['#eafff9', c, dark(c, .5)]); rr(g, -8, -13, 16, 27, 5); g.fill(); ink(g); g.fillStyle = '#8b8593'; rr(g, -5, -17, 10, 5, 2); g.fill(); ink(g); g.fillStyle = '#123'; poly(g, [[1, -8], [-4, 2], [0, 2], [-1, 9], [4, -1], [0, -1]]); g.fill(); }
    if (k === 'rage') { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 16 : 10, a = i / 16 * T2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); ink(g); dot(g, 0, 0, 7, '#fff0c0'); g.fillStyle = '#7a1040'; poly(g, [[-4, 3], [0, -5], [4, 3]]); g.fill(); }
  }));
}
const ammoCache = {};
function ammo(k) { // throwables
  return ammoCache[k] || (ammoCache[k] = sprite(26, 26, g => {
    if (k === 0) { g.fillStyle = lin(g, -7, -7, 7, 8, ['#d6f07a', '#7ba23a', '#3c5520']); g.beginPath(); g.ellipse(0, 2, 7.5, 8.5, 0, 0, T2); g.fill(); ink(g); g.strokeStyle = 'rgba(20,30,10,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-7, 0); g.lineTo(7, 0); g.moveTo(-7, 5); g.lineTo(7, 5); g.moveTo(0, -6); g.lineTo(0, 10); g.stroke(); g.fillStyle = '#d99a3a'; g.fillRect(-3, -9.5, 6, 4); g.strokeStyle = '#1a1019'; g.beginPath(); g.arc(5, -8, 2.6, 0, T2); g.stroke(); }
    if (k === 1) { g.fillStyle = lin(g, 0, -5, 0, 7, ['#f0a04a', '#a8501e', '#4a2012']); g.beginPath(); g.moveTo(-11, 5); g.lineTo(-7, -3); g.lineTo(7, -3); g.lineTo(11, 5); g.closePath(); g.fill(); ink(g); g.fillStyle = '#3a2a30'; g.fillRect(-11, 3, 22, 3); dot(g, 0, -4, 3.2, '#1a1019'); dot(g, 0, -4, 2.1, '#ff3a2a'); }
    if (k === 2) { g.fillStyle = lin(g, -6, 0, 6, 0, ['#ffe08a', '#ff7a2a', '#a8301a']); g.beginPath(); g.moveTo(-2.5, -5); g.lineTo(2.5, -5); g.lineTo(7, 5); g.quadraticCurveTo(6, 10, 0, 10); g.quadraticCurveTo(-6, 10, -7, 5); g.closePath(); g.fill(); ink(g); g.fillStyle = '#e8d8b8'; g.fillRect(-2.5, -10, 5, 6); dot(g, -2, 4, 1.6, 'rgba(255,255,255,.7)'); }
  }));
}

/* ---------- places ---------- */
const THEMES = {
  quarry: { sky: ['#2a1a4a', '#8f345c', '#ee7446', '#ffc874'], rock: ['#c0603c', '#7c3530', '#3a1a28'], lip: '#f2b266', back: ['#b5524f', '#8a3b4d', '#5d2844'], dust: '#ffd9a0', sun: [.68, .52, '#ffe9b0'], amb: 'dust', haze: '#ffb070' },
  foundry: { sky: ['#17110f', '#2c1d18', '#4a2717', '#8a3a16'], rock: ['#8a8078', '#575055', '#2b2730'], lip: '#c9bba6', back: ['#3a2a25', '#2c201f', '#201719'], dust: '#ff9a4a', amb: 'ember', haze: '#ff6a2a' },
  cloud: { sky: ['#2467b4', '#4fa0dc', '#a8dcf2', '#fff0d0'], rock: ['#a88462', '#6f4f42', '#3c2a34'], lip: '#8fcf4a', back: ['#9fc8e4', '#7fb0d6', '#6a9ac8'], dust: '#ffffff', sun: [.3, .25, '#fffbe0'], amb: 'leaf', haze: '#eaf8ff' },
  glow: { sky: ['#050c16', '#08202a', '#0d3a40', '#104a48'], rock: ['#3f5a68', '#23333f', '#0d151f'], lip: '#3fd0a0', back: ['#0f3038', '#0b242e', '#081a24'], dust: '#6ff0d0', amb: 'spore', haze: '#1a7a70' },
  frost: { sky: ['#0a1036', '#1f2f6e', '#4a6fae', '#b8d4e6'], rock: ['#8fb2d2', '#4d6d9a', '#25355f'], lip: '#f4fbff', back: ['#6d8fc0', '#4d6da6', '#36508a'], dust: '#ffffff', amb: 'snow', haze: '#cfe6ff' },
};
function ridge(g, w, h, y, amp, r, col, step) { // a skyline
  g.fillStyle = col; g.beginPath(); g.moveTo(0, h); let v = y; for (let x = 0; x <= w + step; x += step) { v = RW.clamp(v + (r() - .5) * amp, y - amp, y + amp); g.lineTo(x, v); } g.lineTo(w, h); g.fill();
}
function cloud(g, x, y, s, r, top, bot) {
  for (let i = 0; i < 14; i++) { const a = r(), px = x + (a - .5) * s * 2.4, q = s * (.25 + (1 - Math.abs(a - .5) * 1.7) * .5 * (.6 + r() * .5)), py = y - q * .55, l = g.createRadialGradient(px - q * .25, py - q * .4, q * .1, px, py, q); l.addColorStop(0, rgba(top, .95)); l.addColorStop(.7, rgba(bot, .8)); l.addColorStop(1, rgba(bot, 0)); g.fillStyle = l; g.beginPath(); g.arc(px, py, q, 0, T2); g.fill(); }
}
function gear(g, x, y, r, n, col) { g.fillStyle = col; g.beginPath(); for (let k = 0; k < n * 4; k++) { const q = k % 4 < 2 ? r : r * .84, a = k / (n * 4) * T2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.moveTo(x + r * .55, y); g.arc(x, y, r * .55, 0, T2, true); g.fill('evenodd'); g.fillRect(x - r * .6, y - r * .08, r * 1.2, r * .16); g.fillRect(x - r * .08, y - r * .6, r * .16, r * 1.2); }
// Painted once per match. f is how fast a layer follows the camera; k is its stored resolution
function backdrop(theme, W, H, q) {
  const T = THEMES[theme], out = [], VW = 2100, VH = 1000, r = RW.rng(99);
  const add = (f, k, draw) => { k *= q; const w = VW + f * W, h = VH + f * H, c = cv(w * k, h * k), g = c.getContext('2d'); g.scale(k, k); draw(g, w, h); out.push({ c, f, w, h }); };
  add(0, .5, (g, w, h) => {
    g.fillStyle = lin(g, 0, 0, 0, h, T.sky); g.fillRect(0, 0, w, h);
    if (theme === 'frost' || theme === 'quarry') for (let i = 0; i < 170; i++) dot(g, r() * w, r() * r() * h * .6, .6 + r() * 1.3, `rgba(255,255,255,${.2 + r() * .6})`);
    if (T.sun) { const x = w * T.sun[0], y = h * T.sun[1]; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .75; g.drawImage(glow(T.sun[2]), x - 520, y - 520, 1040, 1040); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; dot(g, x, y, 62, T.sun[2]); }
    if (theme === 'frost') { g.globalCompositeOperation = 'lighter'; for (let b = 0; b < 4; b++) for (let x = 0; x < w; x += 6) { const y = 190 + b * 60 + Math.sin(x * .004 + b * 1.7) * 90 + Math.sin(x * .011 + b) * 30, l = 130 + Math.sin(x * .02 + b * 3) * 50; g.fillStyle = lin(g, 0, y - l, 0, y + 30, ['rgba(120,80,255,0)', b % 2 ? 'rgba(70,255,190,.13)' : 'rgba(90,200,255,.12)', 'rgba(70,255,190,0)']); g.fillRect(x, y - l, 6, l + 30); } g.globalCompositeOperation = 'source-over'; dot(g, w * .78, h * .2, 44, '#f3f6ff'); dot(g, w * .78 - 16, h * .2 - 8, 38, 'rgba(31,47,110,.35)'); }
    if (theme === 'cloud') for (let i = 0; i < 9; i++) cloud(g, r() * w, h * (.35 + r() * .5), 70 + r() * 90, r, '#ffffff', '#cfe8f6');
    if (theme === 'quarry') for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(255,170,120,${.12 + r() * .14})`; g.beginPath(); g.ellipse(r() * w, h * (.18 + r() * .3), 200 + r() * 260, 7 + r() * 12, 0, 0, T2); g.fill(); }
  });
  for (let n = 0; n < 3; n++) add([.12, .26, .45][n], [.5, .5, .6][n], (g, w, h) => {
    const col = T.back[n], base = h * [.62, .68, .76][n];
    if (theme === 'quarry') {
      for (let x = -100; x < w; x += 260 + r() * 260) { const bw = 170 + r() * 260, bh = 170 + r() * 280 - n * 30, y = base - bh; g.fillStyle = lin(g, x, 0, x + bw, 0, [lite(col, .12), col, dark(col, .22)]); g.beginPath(); g.moveTo(x - 40, h); g.lineTo(x + 12, y + bh * .5); g.lineTo(x + 20, y + 14); g.lineTo(x + 40, y); g.lineTo(x + bw * .6, y - 8); g.lineTo(x + bw - 30, y + 4); g.lineTo(x + bw - 14, y + bh * .4); g.lineTo(x + bw + 50, h); g.fill(); g.fillStyle = rgba(T.lip, .13); for (let k = 0; k < 6; k++) g.fillRect(x + 22, y + 22 + k * bh * .13, bw - 50, 4 + r() * 6); }
      if (n === 1) for (let i = 0; i < 4; i++) { const x = r() * w, y = base - 40; g.strokeStyle = dark(col, .3); g.lineWidth = 6; g.beginPath(); g.moveTo(x - 40, h); g.lineTo(x, y - 160); g.lineTo(x + 40, h); g.moveTo(x - 110, y - 120); g.lineTo(x + 90, y - 185); g.stroke(); }
    } else if (theme === 'foundry') {
      g.fillStyle = col; if (n === 0) g.fillRect(0, 0, w, h);
      if (n === 0) for (let x = 60; x < w; x += 330) { g.fillStyle = lin(g, 0, 140, 0, h, ['#ffb35a', '#d1521c', '#5d1f12']); for (let k = 0; k < 6; k++) g.fillRect(x + (k % 3) * 62, 170 + (k > 2 ? 190 : 0), 52, 176); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .28; g.drawImage(glow('#ff8a3a'), x - 200, 60, 600, 640); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      for (let i = 0; i < 7; i++) if (n < 2) gear(g, r() * w, r() * h, 80 + r() * 130, 12, n ? '#241a1a' : '#33231e');
      if (n > 0) { for (let x = 0; x < w; x += 420 + r() * 200) { g.fillStyle = lin(g, x, 0, x + 60, 0, [lite(col, .15), col, dark(col, .5)]); g.fillRect(x, 0, 56, h); for (let y = 30; y < h; y += 90) { g.fillStyle = lite(col, .1); g.fillRect(x - 6, y, 68, 14); } } for (let i = 0; i < 5; i++) { const y = r() * h; g.fillStyle = lin(g, 0, y, 0, y + 30, [lite(col, .2), col, dark(col, .5)]); g.fillRect(0, y, w, 26); } }
    } else if (theme === 'cloud') {
      for (let i = 0; i < 5 + n * 2; i++) { const x = r() * w, y = h * (.25 + r() * .5), s = 90 + r() * 90 + n * 30; if (n < 2) { g.fillStyle = lin(g, 0, y, 0, y + s, [lite(col, .3), col, rgba(col, .2)]); g.beginPath(); g.moveTo(x - s, y); g.quadraticCurveTo(x, y - 24, x + s, y); g.lineTo(x + s * .4, y + s * .6); g.lineTo(x, y + s); g.lineTo(x - s * .5, y + s * .5); g.fill(); g.fillStyle = rgba('#8fcf8a', .5); g.beginPath(); g.ellipse(x, y - 2, s, 9, 0, 0, T2); g.fill(); } }
      for (let i = 0; i < 9 + n * 3; i++) cloud(g, r() * w, h * (.5 + r() * .5), 90 + n * 50 + r() * 80, r, '#ffffff', ['#d3e8f5', '#e2f1fa', '#f3faff'][n]);
    } else if (theme === 'glow') {
      g.fillStyle = lin(g, 0, 0, 0, h, [dark(col, .2), col]); for (let x = 0; x < w; x += 150 + r() * 200) { const cw = 60 + r() * 120, full = r() < .45, yl = h * (.25 + r() * .3); g.beginPath(); g.moveTo(x - 60, 0); g.quadraticCurveTo(x + cw * .3, h * .2, x + cw * .35, full ? h * .5 : yl); if (full) { g.quadraticCurveTo(x + cw * .3, h * .8, x - 60, h); g.lineTo(x + cw + 60, h); g.quadraticCurveTo(x + cw * .7, h * .8, x + cw * .65, h * .5); } g.quadraticCurveTo(x + cw * .7, h * .2, x + cw + 60, 0); g.fill(); }
      ridge(g, w, h, base + 80, 70, r, g.fillStyle, 70);
      for (let i = 0; i < 16; i++) { const x = r() * w, y = h * (.45 + r() * .5), s = 14 + r() * 40, c = r() < .6 ? '#3fe0c0' : '#b05aff'; g.fillStyle = dark(c, .55); g.fillRect(x - s * .12, y, s * .24, s * 1.6); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.drawImage(glow(c), x - s * 3, y - s * 3, s * 6, s * 6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = lin(g, 0, y - s, 0, y, [c, dark(c, .5)]); g.beginPath(); g.ellipse(x, y, s, s * .7, 0, Math.PI, 0); g.fill(); }
    } else {
      let y = base; const pk = []; for (let x = -80; x < w + 200; x += 130 + r() * 130) pk.push([x, y - 80 - r() * (300 - n * 70)], [x + 70 + r() * 50, y - r() * 60]);
      g.fillStyle = lin(g, 0, base - 350, 0, h, [lite(col, .15), col, lite(col, .3)]); g.beginPath(); g.moveTo(-80, h); pk.forEach(q => g.lineTo(q[0], q[1])); g.lineTo(w + 200, h); g.fill();
      g.fillStyle = 'rgba(240,248,255,.75)'; for (let i = 0; i + 1 < pk.length; i += 2) { const p = pk[i], q = pk[i + 1], o = pk[i - 1] || [p[0] - 70, base]; const a = .34; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] + (q[0] - p[0]) * a, p[1] + (q[1] - p[1]) * a); g.lineTo(p[0] + 8, p[1] + (q[1] - p[1]) * a * .7); g.lineTo(p[0] - 9, p[1] + (o[1] - p[1]) * a * 1.1); g.lineTo(p[0] + (o[0] - p[0]) * a, p[1] + (o[1] - p[1]) * a); g.fill(); }
      if (n === 2) for (let i = 0; i < 60; i++) pine(g, r() * w, base + 30 + r() * 90, .5 + r() * .8, dark(col, .25), lite(col, .4));
    }
    g.fillStyle = lin(g, 0, h * .4, 0, h, [rgba(T.haze, 0), rgba(T.haze, theme === 'foundry' || theme === 'glow' ? .16 : .32)]); g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, w, h);
  });
  // blur the distance like a camera focused on the fight, and calm its contrast
  const veil = { quarry: 'rgba(120,52,62,.26)', foundry: 'rgba(22,14,18,.42)', cloud: 'rgba(150,190,216,.3)', glow: 'rgba(5,18,26,.4)', frost: 'rgba(38,58,110,.3)' }[theme];
  out.forEach((l, i) => { const c = cv(l.c.width, l.c.height), g = c.getContext('2d'), b = [1.5, 3.4, 2.8, 2.2][i]; if ('filter' in g) { g.filter = `blur(${b * q}px)`; g.drawImage(l.c, 0, 0); g.filter = 'none'; } else { const s = cv(c.width / 3, c.height / 3); s.getContext('2d').drawImage(l.c, 0, 0, s.width, s.height); g.drawImage(s, 0, 0, c.width, c.height); } g.globalCompositeOperation = 'source-atop'; g.fillStyle = veil; g.fillRect(0, 0, c.width, c.height); l.c.width = 1; l.c = c; });
  return out;
}
function pine(g, x, y, s, col, snow) { g.fillStyle = '#3a2a3a'; g.fillRect(x - 4 * s, y - 18 * s, 8 * s, 20 * s); for (let i = 0; i < 4; i++) { const w = (40 - i * 8) * s, b = y - (12 + i * 24) * s; g.fillStyle = col; poly(g, [[x - w, b], [x, b - 42 * s], [x + w, b]]); g.fill(); g.fillStyle = snow; poly(g, [[x - w * .62, b - 15 * s], [x, b - 42 * s], [x + w * .5, b - 20 * s], [x + w * .1, b - 22 * s], [x - w * .2, b - 14 * s]]); g.fill(); } }

function edges(p) { // edges with their outward direction
  const out = [], n = p.pts.length; let area = 0; for (let i = 0; i < n; i++) { const a = p.pts[i], b = p.pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  for (let i = 0; i < n; i++) { const a = p.pts[i], b = p.pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = area > 0 ? 1 : -1; out.push({ a, b, l, nx: (b[1] - a[1]) / l * s, ny: -(b[0] - a[0]) / l * s }); }
  return out;
}
function paintSolid(g, p, T, theme, r) {
  const [x0, y0, x1, y1] = p.bb, W = x1 - x0, H = y1 - y0, m = p.mat, es = edges(p);
  const C = m === 'metal' ? ['#93887e', '#5b5458', '#2e2a34'] : m === 'wood' ? ['#b07644', '#7a4a30', '#3f2527'] : m === 'cloth' ? ['#f2674a', '#b23a3a', '#5a1f38'] : T.rock;
  g.save(); g.shadowColor = 'rgba(8,4,16,.5)'; g.shadowBlur = 40; g.shadowOffsetY = 14; poly(g, p.pts); g.fillStyle = C[2]; g.fill(); g.restore();
  g.save(); poly(g, p.pts); g.clip();
  const skin = m === 'cloth' ? C[1] : paper(g, m, C); g.fillStyle = skin; g.fillRect(x0, y0, W, H);
  if (m === 'metal' || m === 'wood') { g.fillStyle = lin(g, 0, y0, 0, Math.min(y1, y0 + 520), ['rgba(12,6,18,0)', 'rgba(12,6,18,.5)']); g.fillRect(x0, y0, W, H); }
  if (m === 'rock' || m === 'ice') { // lit crust fading to a dark core
    g.fillStyle = 'rgba(10,4,18,.66)'; g.fillRect(x0, y0, W, H); g.lineJoin = 'round';
    for (const q of [[210, .16], [150, .2], [100, .28], [62, .36], [32, .45]]) { poly(g, p.pts); g.strokeStyle = skin; g.globalAlpha = q[1]; g.lineWidth = q[0]; g.stroke(); } g.globalAlpha = 1;
    if (theme === 'quarry') for (let y = y0 + 40; y < y1; y += 30 + r() * 34) { g.strokeStyle = r() < .5 ? 'rgba(255,190,130,.09)' : 'rgba(40,5,25,.16)'; g.lineWidth = 3 + r() * 9; g.beginPath(); for (let x = x0; x <= x1 + 40; x += 40) g.lineTo(x, y + Math.sin(x * .006 + y) * 9 + Math.sin(x * .021) * 4); g.stroke(); }
    if (m === 'ice') for (let i = 0; i < W * H / 26000; i++) { const x = x0 + r() * W, y = y0 + r() * H, s = 40 + r() * 110; g.fillStyle = `rgba(210,240,255,${.05 + r() * .09})`; poly(g, [[x, y], [x + s * .3, y - s * .1], [x + s * .75, y + s], [x + s * .5, y + s * 1.05]]); g.fill(); }
    if (theme === 'glow') for (let i = 0; i < W * H / 52000; i++) { const x = x0 + r() * W, y = y0 + r() * H; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.drawImage(glow('#2fd0b0'), x - 14, y - 14, 28, 28); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; dot(g, x, y, 1.6, '#b8fff0'); }
  } else if (m === 'metal') {
    const s = 74, ox = Math.max(x0, -40), ex = Math.min(x1, 5000);
    for (let y = y0; y < y1; y += s) for (let x = ox; x < ex; x += s * 1.6) { const o = ((y - y0) / s | 0) % 2 * s * .8; g.fillStyle = r() < .5 ? `rgba(255,235,210,${r() * .08})` : `rgba(10,5,15,${r() * .16})`; g.fillRect(x + o, y, s * 1.6, s); g.strokeStyle = 'rgba(12,8,16,.6)'; g.lineWidth = 2; g.strokeRect(x + o, y, s * 1.6, s); g.strokeStyle = 'rgba(255,240,220,.12)'; g.lineWidth = 1; g.strokeRect(x + o + 2, y + 2, s * 1.6 - 3, s - 3); for (const q of [[8, 8], [s * 1.6 - 8, 8], [8, s - 8], [s * 1.6 - 8, s - 8]]) { dot(g, x + o + q[0], y + q[1], 2.4, 'rgba(12,8,16,.7)'); dot(g, x + o + q[0] - .6, y + q[1] - .8, 1.5, 'rgba(255,240,220,.4)'); } if (r() < .35) { const rx = x + o + r() * 100, l = 20 + r() * 60; g.fillStyle = lin(g, 0, y, 0, y + l, ['rgba(190,84,30,.5)', 'rgba(190,84,30,0)']); g.fillRect(rx, y, 6 + r() * 16, l); } }
    if (H < 70 && W > 160) { g.save(); g.beginPath(); g.rect(x0, y1 - 13, W, 13); g.clip(); g.fillStyle = '#e2a32e'; g.fillRect(x0, y1 - 13, W, 13); g.fillStyle = '#231a20'; for (let x = x0 - 20; x < x1; x += 30) { poly(g, [[x, y1], [x + 14, y1], [x + 28, y1 - 14], [x + 14, y1 - 14]]); g.fill(); } g.restore(); }
  } else if (m === 'wood') {
    for (let y = y0; y < y1; y += 17) { g.fillStyle = r() < .5 ? `rgba(255,220,170,${r() * .14})` : `rgba(30,8,10,${r() * .2})`; g.fillRect(x0, y, W, 17); g.fillStyle = 'rgba(25,8,12,.55)'; g.fillRect(x0, y, W, 1.8); for (let x = x0 + r() * 120; x < x1; x += 110 + r() * 90) { g.fillRect(x, y, 2, 17); dot(g, x - 6, y + 8, 1.5, 'rgba(25,8,12,.7)'); dot(g, x + 8, y + 8, 1.5, 'rgba(25,8,12,.7)'); } }
  } else for (let i = 0; i < 12; i++) { const x = x0 + W * i / 12; g.fillStyle = i % 2 ? '#f3dfb8' : '#d9493a'; g.beginPath(); g.moveTo(x, y0 - 20); g.quadraticCurveTo(x + (i - 6) * 9, (y0 + y1) / 2, x, y1 + 20); g.lineTo(x + W / 12 + 1, y1 + 20); g.quadraticCurveTo(x + W / 12 + (i - 5) * 9, (y0 + y1) / 2, x + W / 12 + 1, y0 - 20); g.fill(); }
  if (m === 'cloth') { g.fillStyle = lin(g, 0, y0, 0, y1, ['rgba(255,255,255,.3)', 'rgba(255,255,255,0)', 'rgba(40,10,50,.6)']); g.fillRect(x0, y0, W, H); }
  // undersides sink into shade, tops catch light
  g.lineCap = 'round';
  for (const e of es) { if (e.ny > .3) { [[44, .12], [22, .16], [9, .25]].forEach(q => { g.strokeStyle = `rgba(8,2,18,${q[1] * e.ny})`; g.lineWidth = q[0]; g.beginPath(); g.moveTo(e.a[0], e.a[1]); g.lineTo(e.b[0], e.b[1]); g.stroke(); }); } else if (e.ny < -.35) { [[16, .14], [6, .3]].forEach(q => { g.strokeStyle = rgba(T.lip, q[1]); g.lineWidth = q[0]; g.beginPath(); g.moveTo(e.a[0], e.a[1]); g.lineTo(e.b[0], e.b[1]); g.stroke(); }); } }
  g.restore();
  poly(g, p.pts); g.strokeStyle = 'rgba(20,8,20,.85)'; g.lineWidth = 3; g.stroke();
  for (const e of es) if (e.ny < -.45) lip(g, e, m, theme, T, r);
}
function lip(g, e, m, theme, T, r) { // what grows or settles on top
  const dx = (e.b[0] - e.a[0]) / e.l, dy = (e.b[1] - e.a[1]) / e.l, at = t => [e.a[0] + dx * t, e.a[1] + dy * t];
  if (m === 'metal' || m === 'wood') { g.strokeStyle = m === 'wood' ? '#d99a5a' : '#d8cbb8'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(e.a[0], e.a[1] + 1); g.lineTo(e.b[0], e.b[1] + 1); g.stroke(); return; }
  if (m === 'cloth') return;
  if (m === 'ice' || theme === 'quarry') { const c = m === 'ice' ? '#f4fbff' : '#f0b06a'; for (let t = 0; t <= e.l; t += 7) { const q = at(t), s = (m === 'ice' ? 8 : 5) + r() * 5; g.fillStyle = m === 'ice' ? '#a9c9e6' : '#b8683e'; g.beginPath(); g.ellipse(q[0], q[1] + 5, 7, s, 0, 0, Math.PI); g.fill(); } for (let t = 0; t <= e.l; t += 6) { const q = at(t); g.fillStyle = c; g.beginPath(); g.ellipse(q[0], q[1] + 1.5, 7, 5 + r() * 2, 0, 0, T2); g.fill(); } if (theme === 'quarry') for (let t = 0; t < e.l; t += 40 + r() * 90) { const q = at(t); g.strokeStyle = '#d99a4a'; g.lineWidth = 1.5; for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + k * 4, q[1] - 7 - r() * 7); g.stroke(); } } return; }
  const G = theme === 'glow' ? ['#0f6a5c', '#23a884', '#7af0c0'] : ['#3f7a2e', '#72b83e', '#c8ee6a'];
  for (let t = 0; t <= e.l; t += 5) { const q = at(t); g.fillStyle = G[0]; g.beginPath(); g.ellipse(q[0], q[1] + 4, 6, 6 + r() * 9, 0, 0, Math.PI); g.fill(); }
  for (let t = 0; t <= e.l; t += 5) { const q = at(t); dot(g, q[0], q[1] + 2, 4.6, G[1]); }
  g.lineWidth = 1.7; for (let t = 0; t <= e.l; t += 3.2) { const q = at(t); g.strokeStyle = r() < .3 ? G[2] : G[1]; g.beginPath(); g.moveTo(q[0], q[1] + 2); g.quadraticCurveTo(q[0] + 1, q[1] - 4, q[0] + (r() - .4) * 8, q[1] - 5 - r() * 8); g.stroke(); }
  if (theme === 'cloud') for (let t = r() * 60; t < e.l; t += 50 + r() * 80) { const q = at(t); dot(g, q[0], q[1] - 8, 2.6, ['#fff', '#ffd84a', '#ff8ab0'][r() * 3 | 0]); dot(g, q[0], q[1] - 8, 1, '#e08a1a'); }
}
function paintPlat(g, q, theme, r) {
  const [a, b, y] = q, w = b - a; g.save(); g.shadowColor = 'rgba(8,4,16,.5)'; g.shadowBlur = 14; g.shadowOffsetY = 7;
  if (theme === 'glow') { const c = r() < .5 ? '#35c8b0' : '#a45ae8'; g.fillStyle = '#c8d8c0'; g.beginPath(); g.moveTo(a + w * .42, y + 10); g.lineTo(a + w * .58, y + 10); g.lineTo(a + w * .54, y + 54); g.lineTo(a + w * .47, y + 54); g.fill(); g.fillStyle = lin(g, 0, y - 2, 0, y + 26, [lite(c, .45), c, dark(c, .5)]); g.beginPath(); g.moveTo(a - 6, y + 18); g.quadraticCurveTo(a, y, a + 34, y); g.lineTo(b - 34, y); g.quadraticCurveTo(b, y, b + 6, y + 18); g.quadraticCurveTo((a + b) / 2, y + 30, a - 6, y + 18); g.fill(); g.shadowColor = 'transparent'; for (let i = 0; i < w / 26; i++) { g.fillStyle = 'rgba(255,255,240,.6)'; g.beginPath(); g.ellipse(a + 16 + r() * (w - 32), y + 6 + r() * 7, 3 + r() * 5, 2 + r() * 2, 0, 0, T2); g.fill(); } }
  else if (theme === 'foundry' || theme === 'frost') { g.fillStyle = lin(g, 0, y, 0, y + 12, ['#d6d0d8', '#7d7886', '#3a3542']); g.fillRect(a, y, w, 11); g.shadowColor = 'transparent'; g.fillStyle = 'rgba(15,10,20,.65)'; for (let x = a + 6; x < b - 8; x += 13) g.fillRect(x, y + 4, 8, 4); g.strokeStyle = '#4a4452'; g.lineWidth = 4; g.beginPath(); g.moveTo(a + 8, y + 11); g.lineTo(a + 26, y + 26); g.moveTo(b - 8, y + 11); g.lineTo(b - 26, y + 26); g.stroke(); if (theme === 'frost') { g.fillStyle = '#f4fbff'; for (let x = a; x < b; x += 6) { g.beginPath(); g.ellipse(x + 3, y + 1, 6, 3 + r() * 3, 0, 0, T2); g.fill(); } } }
  else { for (let x = a; x < b; x += 26) { const ww = Math.min(25, b - x); g.fillStyle = lin(g, 0, y, 0, y + 13, ['#e0a868', '#9a6238', '#5a3324']); g.fillRect(x, y + r() * 2, ww, 12); dot(g, x + ww / 2, y + 6, 1.4, '#2a1518'); } g.shadowColor = 'transparent'; g.strokeStyle = '#6a4a38'; g.lineWidth = 3; g.beginPath(); g.moveTo(a + 6, y + 12); g.lineTo(a + 6, y + 24); g.moveTo(b - 6, y + 12); g.lineTo(b - 6, y + 24); g.moveTo(a + 6, y + 19); g.quadraticCurveTo((a + b) / 2, y + 32, b - 6, y + 19); g.stroke(); }
  g.restore();
}
function paintProp(g, [t, x, y, s], theme, r) {
  g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = g.lineCap = 'round';
  const shade = (c, x0, x1) => lin(g, x0, 0, x1, 0, [lite(c, .3), c, dark(c, .45)]);
  if (t === 'cactus') { g.strokeStyle = '#24361f'; for (const w of [22, 16]) { g.lineWidth = w; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -78); g.moveTo(0, -30); g.quadraticCurveTo(26, -30, 26, -58); g.moveTo(0, -42); g.quadraticCurveTo(-24, -42, -24, -64); g.stroke(); g.strokeStyle = '#5f8f45'; } g.strokeStyle = 'rgba(210,240,150,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-4, 0); g.lineTo(-4, -78); g.stroke(); dot(g, 0, -87, 5, '#ff7aa0'); }
  if (t === 'cart') { g.fillStyle = shade('#7a5238', -40, 40); poly(g, [[-42, -48], [42, -48], [32, -12], [-32, -12]]); g.fill(); ink(g, 3); for (let i = 0; i < 9; i++) dot(g, -32 + i * 8, -50 - r() * 10, 9, i % 3 ? '#c06a3c' : '#e8b04a'); [-20, 20].forEach(q => { dot(g, q, -8, 11, '#1a1019'); dot(g, q, -8, 7, '#8b8593'); dot(g, q, -8, 2.5, '#1a1019'); }); }
  if (t === 'crane') { g.strokeStyle = '#3a1f28'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -190); g.moveTo(-60, -170); g.lineTo(120, -190); g.stroke(); g.strokeStyle = '#a85a3a'; g.lineWidth = 3; g.stroke(); g.beginPath(); for (let i = 0; i < 6; i++) { g.moveTo(-8, -i * 30); g.lineTo(8, -i * 30 - 30); } g.moveTo(110, -188); g.lineTo(110, -130); g.stroke(); g.fillStyle = '#5a3a30'; g.fillRect(-70, -176, 34, 30); }
  if (t === 'sign') { g.fillStyle = '#5a3a2c'; g.fillRect(-4, -54, 8, 56); g.fillStyle = shade('#c98a4a', -34, 34); g.save(); g.translate(0, -58); g.rotate(-.07); rr(g, -34, -16, 68, 30, 4); g.fill(); ink(g, 2.5); g.fillStyle = '#4a1f1a'; poly(g, [[-20, -5], [6, -5], [6, -11], [22, -1], [6, 9], [6, 3], [-20, 3]]); g.fill(); g.restore(); }
  if (t === 'tank') { g.fillStyle = shade('#a8593a', -46, 46); rr(g, -46, -130, 92, 130, 20); g.fill(); ink(g, 3); g.fillStyle = 'rgba(20,8,16,.4)'; g.fillRect(-46, -96, 92, 5); g.fillRect(-46, -38, 92, 5); dot(g, 0, -66, 17, '#2b2028'); dot(g, 0, -66, 13, '#fdf3d6'); g.strokeStyle = '#d6372c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -66); g.lineTo(7, -75); g.stroke(); }
  if (t === 'gauge') { g.strokeStyle = '#4a4048'; g.lineWidth = 16; g.beginPath(); g.moveTo(-70, 0); g.lineTo(70, 0); g.stroke(); g.strokeStyle = '#8a7a78'; g.lineWidth = 9; g.stroke(); dot(g, 0, 0, 27, '#2b2028'); dot(g, 0, 0, 21, '#f3e6c8'); g.strokeStyle = '#2b2028'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { const a = 2.4 + i * .65; g.beginPath(); g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 19, Math.sin(a) * 19); g.stroke(); } g.strokeStyle = '#d6372c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(11, -10); g.stroke(); }
  if (t === 'chain') { for (let i = 0; i < 12; i++) { g.strokeStyle = i % 2 ? '#6a6068' : '#8d8288'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, i * 17 + 8, i % 2 ? 3 : 6, 10, 0, 0, T2); g.stroke(); } g.strokeStyle = '#b9aa9a'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 210); g.arc(0, 232, 16, -1.4, 2.4); g.stroke(); }
  if (t === 'tree') { g.strokeStyle = '#4a3030'; g.lineWidth = 17; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(-8, -50, 6, -92); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(0, -52); g.quadraticCurveTo(28, -66, 40, -92); g.moveTo(-3, -60); g.quadraticCurveTo(-28, -74, -38, -92); g.stroke(); for (let i = 0; i < 46; i++) { const a = r() * T2, d = Math.sqrt(r()), px = Math.cos(a) * d * 76, py = -128 + Math.sin(a) * d * 44, k = (py + 172) / 90; dot(g, px, py, 14 + r() * 13, mix('#c9ec62', '#2f6a38', RW.clamp(k + (r() - .5) * .35, 0, 1))); } }
  if (t === 'flag') { g.strokeStyle = '#4a3030'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -104); g.stroke(); g.fillStyle = lin(g, 0, 0, 60, 0, ['#ffcf4a', '#e8932a']); g.beginPath(); g.moveTo(0, -102); g.quadraticCurveTo(24, -114, 62, -92); g.quadraticCurveTo(28, -86, 0, -66); g.fill(); ink(g, 2); }
  if (t === 'mast') { g.fillStyle = shade('#8a5a38', -9, 9); g.fillRect(-8, -460, 16, 460); ink(g, 1); g.strokeStyle = 'rgba(60,35,40,.8)'; g.lineWidth = 3; for (const q of [-150, -75, 75, 150]) { g.beginPath(); g.moveTo(q, 0); g.lineTo(0, -430); g.stroke(); } }
  if (t === 'shroomA' || t === 'shroomB') { const c = t === 'shroomA' ? '#2fd8b8' : '#b562ff'; [[0, 1], [42, .5], [-36, .38]].forEach(([ox, k]) => { g.save(); g.translate(ox, 2); g.scale(k, k); g.fillStyle = lin(g, -16, 0, 16, 0, ['#e8f4e0', '#a8c4b8', '#4a6a70']); g.beginPath(); g.moveTo(-16, 0); g.quadraticCurveTo(-7, -60, -10, -108); g.lineTo(10, -108); g.quadraticCurveTo(7, -60, 17, 0); g.fill(); g.fillStyle = dark(c, .5); g.beginPath(); g.ellipse(0, -104, 68, 15, 0, 0, T2); g.fill(); g.strokeStyle = rgba(lite(c, .5), .5); g.lineWidth = 1.6; for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(i * 2, -106); g.lineTo(i * 10, -97); g.stroke(); } g.fillStyle = lin(g, 0, -170, 0, -98, [lite(c, .6), c, dark(c, .35)]); g.beginPath(); g.moveTo(-72, -104); g.bezierCurveTo(-60, -186, 60, -186, 72, -104); g.quadraticCurveTo(0, -122, -72, -104); g.fill(); [[-30, -132, 9], [4, -148, 11], [34, -128, 7], [-6, -124, 5]].forEach(q => { g.fillStyle = 'rgba(255,255,235,.8)'; g.beginPath(); g.ellipse(q[0], q[1], q[2], q[2] * .7, 0, 0, T2); g.fill(); }); g.restore(); }); }
  if (t === 'crystal') [[-22, 44, -.35], [0, 78, 0], [20, 52, .3], [36, 30, .6]].forEach(([ox, h, a]) => { g.save(); g.translate(ox, 4); g.rotate(a); g.fillStyle = lin(g, -10, 0, 10, 0, ['#e6d8ff', '#a06af0', '#4a2a9a']); poly(g, [[-9, 0], [-10, -h * .75], [0, -h], [10, -h * .7], [9, 0]]); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -h); g.lineTo(-2, 0); g.stroke(); g.restore(); });
  if (t === 'pine') pine(g, 0, 4, 1.15, '#2d5a68', '#f4fbff');
  if (t === 'icicle') { g.fillStyle = lin(g, 0, 0, 0, 60, ['#e8f8ff', 'rgba(150,210,250,.6)']); for (let i = -4; i < 5; i++) { poly(g, [[i * 13 - 6, -8], [i * 13 + 6, -8], [i * 13, 18 + r() * 44]]); g.fill(); } }
  if (t === 'dish') { g.strokeStyle = '#3a3a52'; g.lineWidth = 9; g.beginPath(); g.moveTo(-24, 0); g.lineTo(0, -70); g.lineTo(24, 0); g.moveTo(-14, -30); g.lineTo(14, -30); g.stroke(); g.save(); g.translate(0, -84); g.rotate(-.5); g.fillStyle = lin(g, 0, -60, 0, 60, ['#ffffff', '#a8b8cc', '#5a6a8a']); g.beginPath(); g.ellipse(0, 0, 24, 64, 0, 0, T2); g.fill(); ink(g, 3); g.strokeStyle = '#5a6a8a'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(48, 0); g.stroke(); dot(g, 50, 0, 7, '#ff5a4a'); g.restore(); }
  g.restore();
}
// The whole level, cut into tiles so any phone can hold it
function terrain(map, k) {
  const c = cv(map.W * k, map.H * k), g = c.getContext('2d'), r = RW.rng(31), T = THEMES[map.theme]; g.scale(k, k); g.lineJoin = 'round';
  if (map.theme === 'frost') { g.fillStyle = 'rgba(24,34,74,.72)'; g.fillRect(1290, 940, 820, 300); g.strokeStyle = 'rgba(130,170,220,.25)'; g.lineWidth = 3; for (let x = 1290; x < 2110; x += 82) g.strokeRect(x, 940, 82, 300); }
  if (map.theme === 'cloud') { g.fillStyle = lin(g, 0, 860, 0, 1300, ['rgba(74,42,40,.85)', 'rgba(40,20,32,.92)']); poly(g, [[1270, 1090], [1340, 1290], [2230, 1290], [2380, 1130], [2250, 1090], [2250, 880], [1970, 880], [1970, 1090]]); g.fill(); g.strokeStyle = 'rgba(200,140,90,.22)'; g.lineWidth = 5; for (let x = 1360; x < 2240; x += 88) { g.beginPath(); g.moveTo(x, x > 1970 ? 880 : 1090); g.lineTo(x, 1290); g.stroke(); } for (let x = 1450; x < 2200; x += 176) { dot(g, x, 1190, 25, '#c98a4a'); dot(g, x, 1190, 19, '#9fd8f0'); } }
  map.props.forEach(p => paintProp(g, p, map.theme, r));
  map.plats.forEach(p => paintPlat(g, p, map.theme, r));
  map.polys.forEach(p => paintSolid(g, p, T, map.theme, r));
  g.globalCompositeOperation = 'source-atop'; // lamplight falls only on solid things
  for (const l of map.lamps) { g.globalAlpha = .38; g.drawImage(glow(l[2]), l[0] - l[3], l[1] - l[3], l[3] * 2, l[3] * 2); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const S = 768, tiles = []; for (let y = 0; y < c.height; y += S) for (let x = 0; x < c.width; x += S) { const w = Math.min(S, c.width - x), h = Math.min(S, c.height - y), t = cv(w, h); t.getContext('2d').drawImage(c, x, y, w, h, 0, 0, w, h); tiles.push({ c: t, x: x / k, y: y / k, w: w / k, h: h / k }); }
  c.width = c.height = 1; return { tiles, k };
}
function thumb(map, w, h) {
  const c = cv(w * 2, h * 2), g = c.getContext('2d'), T = THEMES[map.theme]; g.scale(2, 2); g.fillStyle = lin(g, 0, 0, 0, h, T.sky); g.fillRect(0, 0, w, h);
  if (T.sun) { g.globalAlpha = .8; g.drawImage(glow(T.sun[2]), w * T.sun[0] - 50, h * T.sun[1] - 50, 100, 100); g.globalAlpha = 1; }
  const r = RW.rng(5); ridge(g, w, h, h * .62, 22, r, rgba(T.back[0], .8), 14); ridge(g, w, h, h * .74, 16, r, rgba(T.back[2], .8), 10);
  const s = Math.max(w / map.W, h / map.H); g.translate((w - map.W * s) / 2, (h - map.H * s) / 2); g.scale(s, s);
  map.hazards.forEach(z => { if (z.t === 'melt') { g.fillStyle = '#ff7a2a'; g.fillRect(z.x, z.y, z.w, z.h); } });
  map.lamps.forEach(l => { g.globalAlpha = .5; g.drawImage(glow(l[2]), l[0] - l[3], l[1] - l[3], l[3] * 2, l[3] * 2); g.globalAlpha = 1; });
  map.plats.forEach(p => { g.fillStyle = T.lip; g.fillRect(p[0], p[2], p[1] - p[0], 16); });
  map.polys.forEach(p => { poly(g, p.pts); g.fillStyle = p.mat === 'cloth' ? '#d9493a' : p.mat === 'wood' ? '#8a5a38' : lin(g, 0, p.bb[1], 0, p.bb[1] + 500, [T.rock[0], T.rock[2]]); g.fill(); edges(p).forEach(e => { if (e.ny < -.45) { g.strokeStyle = T.lip; g.lineWidth = 15; g.beginPath(); g.moveTo(e.a[0], e.a[1]); g.lineTo(e.b[0], e.b[1]); g.stroke(); } }); });
  return c;
}
window.Art = { cv, sprite, put, mix, lite, dark, rgba, glow, puff, bird, drawBird, gun, GUNS, item, ammo, ICON, THEMES, LOOK, TEAM, backdrop, terrain, thumb, dot, rr, poly };
})();
