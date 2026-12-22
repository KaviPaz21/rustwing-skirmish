/* The browser side of a match: prediction, smoothing, effects and drawing. */
(function () {
'use strict';
const RW = window.RW, A = window.Art, S = window.Sound, { B, WEAPONS, PF, clamp, wrap, DT } = RW, T2 = Math.PI * 2;
const F = { ALIVE: 1, OG: 2, CR: 4, JET: 8, GLIDE: 16, DASH: 32, BURN: 64, RAGE: 128, SAFE: 256, REL: 512, SPIN: 1024, BOOST: 2048 };
const lerp = (a, b, t) => a + (b - a) * t;

const PAINT = ['#6d86a8', '#f0b429', '#7a5cc0', '#6fa53f', '#23a5a0', '#d85a9a', '#c9c2b4', '#a8683c', '#4a78d8', '#b8405a', '#f2683c'];

class Game {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d', { alpha: false }); this.hooks = {}; this.quality = 1; this.auto = true; this.slow = 0; this.fast = 0;
    this.net = null; this.on = false; this.cam = { x: 0, y: 0, z: 1, s: 0 }; this.pad = { bits: 0, tap: 0, aim: null, mx: 0, my: 0 }; this.view = 640; this.time = 0; this.reset(); this.resize();
    addEventListener('resize', () => this.resize());
  }
  reset() {
    this.me = RW.resetPilot({ id: 0 }, 0, 0); this.id = 0; this.alive = false; this.ex = this.ey = 0; this.pend = []; this.seq = 0; this.buf = new Map(); this.anim = new Map(); this.names = new Map();
    this.shots = []; this.parts = []; this.debris = []; this.beams = []; this.rings = []; this.texts = []; this.evq = []; this.nades = []; this.nprev = new Map(); this.picks = []; this.fires = []; this.blips = new Map(); this.info = [0, 0, 0, 0]; this.off = null; this.kt = 0; this.vt = 0; this.wait = 0; this.killer = 0; this.shake = 0; this.flash = 0; this.hurtT = 0; this.hitT = 0; this.outq = []; this.acc = 0; this.lastCount = -1;
  }
  resize() {
    const d = Math.min(window.devicePixelRatio || 1, 2) * this.quality, w = innerWidth, h = innerHeight; this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); this.dpr = d;
    const v = this.g.createRadialGradient(0, 0, .55, 0, 0, 1.25); v.addColorStop(0, 'rgba(10,2,20,0)'); v.addColorStop(1, 'rgba(10,2,20,.62)'); this.vig = v;
  }
  load(id) {
    if (this.map && this.map.id === id) { this.land = A.terrain(this.map, this.land.k); return; }
    const m = this.map = RW.getMap(id), low = Math.min(screen.width, screen.height) < 500; this.theme = A.THEMES[m.theme];
    this.land = A.terrain(m, low ? 1 : 2); this.back = A.backdrop(m.theme, m.W, m.H, low ? .7 : 1);
    this.mini = this.minimap(m); this.motes = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), z: .4 + Math.random() * 1.1, p: Math.random() * 9 }));
  }
  minimap(m) { const c = A.cv(220, 220 * m.H / m.W), g = c.getContext('2d'), k = 220 / m.W; g.scale(k, k); g.fillStyle = 'rgba(255,243,216,.85)'; m.polys.forEach(p => { A.poly(g, p.pts); g.fill(); }); m.plats.forEach(p => g.fillRect(p[0], p[2], p[1] - p[0], 18)); return c; }
  attach(net) { this.reset(); this.net = net; this.on = true; }
  stop() { this.on = false; this.net = null; S.thrust(false); }

  /* ----- messages ----- */
  msg(m) {
    if (m.t === 'room') { this.room = m; this.names = new Map(m.ps.map(p => [p[0], { id: p[0], name: p[1], team: p[2], ch: p[3], bot: p[4], k: p[5], d: p[6], ping: p[7], best: p[8] }])); if (this.hooks.room) this.hooks.room(m); }
    else if (m.t === 'start') { const net = this.net; this.reset(); this.net = net; this.id = m.you; this.mode = m.mode; if (this.hooks.load) this.hooks.load(m); this.load(m.map); this.cam.x = this.map.W / 2; this.cam.y = this.map.H / 2; this.playing = true; if (this.room) this.names = new Map(this.room.ps.map(p => [p[0], { id: p[0], name: p[1], team: p[2], ch: p[3], bot: p[4], k: p[5], d: p[6] }])); if (this.hooks.start) this.hooks.start(m); }
    else if (m.t === 's' && this.playing) this.snap(m);
    else if (m.t === 'end') { if (this.hooks.end) this.hooks.end(m); }
    else if (m.t === 'chat' && this.hooks.chat) this.hooks.chat(m);
  }
  snap(m) {
    const now = performance.now() * .06; this.kt = m.k; const o = m.k - now; this.off = this.off === null || Math.abs(o - this.off) > 30 ? o : this.off + (o - this.off) * (o > this.off ? .12 : .02);
    for (const p of m.p) { let b = this.buf.get(p[0]); if (!b) this.buf.set(p[0], b = []); b.push([m.k, p]); if (b.length > 24) b.shift(); if (p[0] === this.id) this.mine = p; }
    for (const id of this.buf.keys()) if (!m.p.some(p => p[0] === id)) { this.buf.delete(id); this.anim.delete(id); }
    for (const e of m.e) this.evq.push([m.k, e]); this.nadeSnap = [m.k, m.n]; this.nq = this.nq || []; this.nq.push([m.k, m.n]); if (this.nq.length > 12) this.nq.shift();
    if (m.i) this.picks = m.i; this.info = m.c; this.wait = m.w;
    if (m.c[1] > 0) { const n = Math.ceil(m.c[1] / 60); if (n !== this.lastCount) { this.lastCount = n; S.play('tick', .8); } } else if (this.lastCount > 0) { this.lastCount = 0; S.play('go', .9); }
    // our own pilot: take the server's word, then replay what it has not seen yet
    const was = this.alive, p = this.me, ox = p.x, oy = p.y; PF.forEach((k, i) => p[k] = m.me[i]);
    this.alive = !!(this.mine && this.mine[8] & F.ALIVE); this.pend = this.pend.filter(i => i[0] > m.a);
    if (this.alive) { for (const i of this.pend) RW.stepPilot(p, m.c[1] > 0 ? 0 : i[1], i[2], this.map, null); if (was) { const dx = ox - p.x, dy = oy - p.y; if (dx * dx + dy * dy < 22500) { this.ex += dx; this.ey += dy; } else this.ex = this.ey = 0; } else { this.ex = this.ey = 0; this.killer = 0; this.cam.x = lerp(this.cam.x, p.x, .7); this.cam.y = lerp(this.cam.y, p.y, .7); } }
  }

  /* ----- one tick of our own pilot ----- */
  tick() {
    if (!this.playing || !this.id || this.demo) { this.stepShots(); return; }
    let bits = this.pad.bits | this.pad.tap; this.pad.tap = 0; const p = this.me;
    if (this.pad.aim !== null) this.aim = this.pad.aim; else { const c = this.cam; this.aim = Math.atan2(c.y + (this.pad.my - innerHeight / 2) / c.k - (p.y + this.ey - 8), c.x + (this.pad.mx - innerWidth / 2) / c.k - (p.x + this.ex)); }
    if (!Number.isFinite(this.aim)) this.aim = 0; const aim = Math.round(wrap(this.aim) * 1000) / 1000, i = [++this.seq, bits, aim, Math.round(this.vt)];
    this.pend.push(i); if (this.pend.length > 90) this.pend.shift(); this.outq.push(i);
    if (this.alive) RW.stepPilot(p, this.info[1] > 0 ? 0 : bits, aim, this.map, {
      fire: w => { const q = RW.muzzle(this.map, p, aim, w); this.shoot(this.id, w, q[0], q[1], aim, this.seq); this.shake = Math.min(9, this.shake + WEAPONS[w].kick * .12); },
      sfx: k => this.act(this.id, k), toss: () => S.play('toss', .7), melee: () => this.act(this.id, 'melee'),
    });
    this.ex *= .86; this.ey *= .86; if (this.outq.length >= (this.net.local ? 1 : 2)) { this.net.send({ t: 'i', a: this.outq }); this.outq = []; }
    this.stepShots();
  }

  /* ----- effects ----- */
  spot(x, y) { const dx = x - this.cam.x, dy = y - this.cam.y; return [clamp(1 - Math.hypot(dx, dy) / 1500, 0, 1) ** 1.6 * (this.demo ? .0 : 1), dx / 900]; }
  snd(k, x, y, v) { const q = this.spot(x, y); S.play(k, q[0] * (v || 1), q[1]); }
  part(o) { if (this.parts.length > 620 * this.quality) this.parts.shift(); o.max = o.life; this.parts.push(o); }
  sparks(x, y, n, c, sp, dir, arc) { for (let i = 0; i < n; i++) { const a = dir === undefined ? Math.random() * T2 : dir + (Math.random() - .5) * (arc || 1.6), s = sp * (.3 + Math.random() * .8); this.part({ k: 1, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 12 + Math.random() * 18, c, w: 1 + Math.random() * 1.8, gr: 700, dr: .95 }); } }
  smoke(x, y, n, c, s, sp, life, add) { for (let i = 0; i < n; i++) { const a = Math.random() * T2, v = sp * Math.random(); this.part({ k: add ? 2 : 0, x: x + Math.cos(a) * s * .3, y: y + Math.sin(a) * s * .3, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 18, life: life * (.6 + Math.random() * .7), c, s: s * (.6 + Math.random() * .7), gw: s * .03, gr: -40, dr: .94, a: Math.random() * T2 }); } }
  act(id, k) { const q = id === this.id ? this.me : this.last(id); if (!q) return; const an = this.an(id); if (k === 'melee') an.melee = 1; if (k === 'dash') this.smoke(q.x, q.y, 7, '#ffffff', 26, 90, 22); if (k === 'jump') this.smoke(q.x, q.y + 28, 3, '#d8c0a8', 14, 50, 16); this.snd(k, q.x, q.y, id === this.id ? .8 : .5); }
  an(id) { let a = this.anim.get(id); if (!a) this.anim.set(id, a = { run: 0, wing: 0, kick: 0, melee: 0, hurt: 0 }); return a; }
  last(id) { return this.anim.get(id); }
  shoot(id, w, x, y, aim, sq) {
    const g = WEAPONS[w], an = this.an(id); an.kick = 1; this.snd(w, x, y, id === this.id ? .9 : .65); this.blips.set(id, this.time);
    if (g.beam) {
      const h = RW.ray(this.map, x, y, x + Math.cos(aim) * g.beam, y + Math.sin(aim) * g.beam), ex = h ? h.x : x + Math.cos(aim) * g.beam, ey = h ? h.y : y + Math.sin(aim) * g.beam;
      const n = Math.max(2, Math.hypot(ex - x, ey - y) / 28 | 0), z = []; for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 10 : 0; z.push([lerp(x, ex, t) + (Math.random() - .5) * j, lerp(y, ey, t) + (Math.random() - .5) * j]); } this.beams.push({ z, life: 16 }); this.sparks(ex, ey, 14, '#a8f4ff', 420); return;
    }
    if (!g.flame) { this.part({ k: 3, x, y, vx: 0, vy: 0, life: 4, c: w === 10 ? '#ffb070' : '#ffe0a0', s: 26 + g.kick * 4, a: aim, gr: 0, dr: 1 }); this.sparks(x, y, 3, '#ffd98a', 480, aim, .5); if (g.kick > 9) this.smoke(x, y, 4, '#cfc4c0', 20, 70, 26); if (w < 5 || w === 8) this.part({ k: 4, x: x - Math.cos(aim) * g.len * .6, y: y - Math.sin(aim) * g.len * .6, vx: -Math.cos(aim) * 90 + (Math.random() - .5) * 60, vy: -190 - Math.random() * 90, life: 46, c: '#e8b04a', a: 0, gr: 1100, dr: 1 }); }
    for (const b of RW.shots(w, x, y, aim, id, sq)) { b.px = x; b.py = y; b.ox = x; b.oy = y; this.shots.push(b); }
  }
  stepShots() {
    if (!this.map) return; const foes = []; for (const [id, a] of this.anim) if (a.x !== undefined && a.live) foes.push([id, a]);
    this.shots = this.shots.filter(b => {
      const g = WEAPONS[b.w]; b.px = b.x; b.py = b.y; if (--b.life < 0) { if (g.boom || g.homing) this.smoke(b.x, b.y, 2, '#b0a8a8', 16, 30, 20); return false; }
      if (g.homing) RW.steer(b, g.homing, foes.filter(f => f[0] !== b.o && !this.ally(f[0], b.o)).map(f => f[1]));
      if (g.flame) { b.vx *= .965; b.vy = b.vy * .965 - 4; } if (g.bounce) b.vy += 420 * DT;
      const x2 = b.x + b.vx * DT, y2 = b.y + b.vy * DT, h = RW.ray(this.map, b.x, b.y, x2, y2);
      if (h) { if (b.bn > 0) { b.bn--; const d = b.vx * h.nx + b.vy * h.ny; b.vx = (b.vx - 2 * d * h.nx) * .92; b.vy = (b.vy - 2 * d * h.ny) * .92; b.x = h.x + h.nx * 2; b.y = h.y + h.ny * 2; this.sparks(b.x, b.y, 5, '#ffe6a0', 260); this.snd('bounce', b.x, b.y, .6); return true; } b.x = h.x; b.y = h.y; if (!g.flame && !g.boom) { this.sparks(h.x, h.y, 4, '#ffd890', 260, Math.atan2(h.ny, h.nx), 2); this.smoke(h.x, h.y, 1, this.theme.dust, 9, 20, 14); if (Math.random() < .4) this.snd('ping', h.x, h.y, .5); } return false; }
      b.x = x2; b.y = y2;
      if (g.boom) { this.smoke(b.x, b.y, 1, '#d8d0cc', 13, 14, 30); this.part({ k: 2, x: b.x, y: b.y, vx: 0, vy: 0, life: 9, c: '#ff9a3a', s: 20, gw: -1, gr: 0, dr: 1, a: 0 }); } if (g.homing && b.life % 2) this.part({ k: 2, x: b.x, y: b.y, vx: 0, vy: 0, life: 10, c: '#ff8a5a', s: 9, gw: -.4, gr: 0, dr: 1, a: 0 });
      if (!g.flame) for (const f of foes) if (f[0] !== b.o && !this.ally(f[0], b.o) && Math.abs(f[1].x - b.x) < 18 + Math.abs(b.vx) * DT * .5 && Math.abs(f[1].y - b.y) < 32) { this.sparks(b.x, b.y, 6, '#ffb070', 320); return false; }
      return true;
    });
  }
  ally(a, b) { if (this.mode !== 'team') return false; const p = this.names.get(a), q = this.names.get(b); return p && q && p.team === q.team; }
  boom(x, y, r, kind) {
    const k = r / 150; this.snd('boom', x, y, .6 + k * .4); const near = clamp(1 - Math.hypot(x - this.cam.x, y - this.cam.y) / 900, 0, 1); this.shake = Math.min(11, this.shake + 9 * near * k);
    this.rings.push({ x, y, r: 14, to: r * 1.15, life: 18, max: 18 }); this.part({ k: 2, x, y, vx: 0, vy: 0, life: 9, c: '#fff4d0', s: r * 1.5, gw: 4, gr: 0, dr: 1, a: 0 });
    this.smoke(x, y, Math.round(11 * k), '#ff9a3a', 58 * k, 170, 20, 1); this.smoke(x, y, Math.round(8 * k), '#ff5a2a', 50 * k, 120, 28, 1); this.smoke(x, y, Math.round(12 * k), '#5a4a50', 56 * k, 130, 62); this.sparks(x, y, Math.round(24 * k), '#ffd070', 760);
    for (let i = 0; i < 7 * k; i++) this.part({ k: 4, x, y, vx: (Math.random() - .5) * 720, vy: -Math.random() * 620, life: 70, c: kind === 1 ? '#8b8593' : this.theme.rock[1], a: 0, gr: 1100, dr: .99, big: 1 });
    for (const t of this.land.tiles) if (x + r > t.x && x - r < t.x + t.w && y + r > t.y && y - r < t.y + t.h) { const g = t.c.getContext('2d'), z = this.land.k; g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .6; g.drawImage(A.puff('#120810'), (x - r * .75 - t.x) * z, (y - r * .75 - t.y) * z, r * 1.5 * z, r * 1.5 * z); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
  event(e) {
    const mine = e[1] === this.id;
    switch (e[0]) {
      case 's': if (!mine) this.shoot(e[1], e[2], e[3], e[4], e[5], e[6]); break;
      case 'a': if (!mine) this.act(e[1], e[2]); break;
      case 'h': { const i = this.shots.findIndex(b => b.key === e[1]); if (i >= 0) this.shots.splice(i, 1); if (e[4]) this.sparks(e[2], e[3], 5, '#ff9a6a', 260); break; }
      case 'x': this.boom(e[1], e[2], e[3], e[4]); break;
      case 'b': this.snd('bounce', e[1], e[2]); break;
      case 'm': this.snd('mine', e[1], e[2], 1); break;
      case 'f': this.fires.push({ x: e[1], y: e[2], life: e[3] }); this.snd('fire', e[1], e[2], .7); break;
      case 'p': { const c = A.ICON[e[2]]; for (let i = 0; i < 10; i++) this.part({ k: 2, x: e[4] + (Math.random() - .5) * 30, y: e[5] + 10, vx: 0, vy: -50 - Math.random() * 90, life: 26, c, s: 7, gw: -.1, gr: 0, dr: .97, a: 0 }); if (mine) { S.play(e[2] === 'w' ? 'gun' : 'item', .8); if (this.hooks.got) this.hooks.got(e[2], e[3]); } break; }
      case 'r': { const a = this.an(e[1]); a.hurt = 0; this.rings.push({ x: e[2], y: e[3], r: 60, to: 8, life: 20, max: 20 }); for (let i = 0; i < 12; i++) this.part({ k: 2, x: e[2] + (Math.random() - .5) * 40, y: e[3] + 28, vx: 0, vy: -90 - Math.random() * 160, life: 30, c: '#8ff7e8', s: 9, gw: -.1, gr: 0, dr: .97, a: 0 }); break; }
      case 'd': {
        const a = this.an(e[1]); a.hurt = 1; const q = mine ? { x: this.me.x, y: this.me.y } : a; if (q.x !== undefined) this.sparks(q.x, q.y - 6, Math.min(9, 2 + e[3] / 9 | 0), '#ffb27a', 300);
        if (mine) { this.hurtT = Math.min(1, this.hurtT + e[3] / 45); this.shake = Math.min(7, this.shake + e[3] * .06); S.play('hurt', .3 + e[3] / 90); const s = this.last(e[2]); if (s && s.x !== undefined && e[2] !== this.id) this.from = [Math.atan2(s.y - this.me.y, s.x - this.me.x), 1]; }
        else if (e[2] === this.id && q.x !== undefined) { this.hitT = 1; this.hitH = e[4]; S.play(e[4] ? 'head' : 'hit', .7); const t = this.texts.find(t => t.id === e[1] && t.life > 34); if (t) { t.v += e[3]; t.life = 50; t.h = t.h || e[4]; } else this.texts.push({ id: e[1], x: q.x, y: q.y - 46, v: e[3], life: 50, h: e[4] }); } break;
      }
      case 'k': {
        const p = this.names.get(e[1]); this.wreck(e[5], e[6], e[7], e[8], p); if (e[1] !== this.id) this.snd('die', e[5], e[6], .8); else { S.play('die', .9); this.killer = e[2]; }
        if (e[2] === this.id && !mine) { S.play('kill', .9); this.flash = .25; } if (this.hooks.kill) this.hooks.kill(e); break;
      }
    }
  }
  col(p) { // team colours, or in a free-for-all a paint job that is never yours
    if (!p) return null; if (this.mode === 'team') return A.TEAM[p.team]; if (p.id === this.id) return null;
    const me = this.names.get(this.id), mine = me ? A.LOOK[me.ch].c : ''; const c = PAINT.filter(c => c !== mine); return c[p.id % c.length];
  }
  wreck(x, y, vx, vy, p) {
    const b = A.bird(p ? p.ch : 0, this.col(p)); [b.head, b.body, b.blade, b.blade, b.blade, b.leg, b.leg, b.pack].forEach(s => this.debris.push({ s, x: x + (Math.random() - .5) * 18, y: y + (Math.random() - .5) * 26, vx: vx * .5 + (Math.random() - .5) * 560, vy: vy * .4 - 120 - Math.random() * 420, a: Math.random() * 6, va: (Math.random() - .5) * 18, life: 90 + Math.random() * 40 })); if (this.debris.length > 72) this.debris.splice(0, this.debris.length - 72);
    this.smoke(x, y, 7, '#ffb050', 34, 150, 16, 1); this.smoke(x, y, 8, '#6a5a60', 36, 90, 46); this.sparks(x, y, 20, '#ffd070', 520); for (let i = 0; i < 9; i++) this.part({ k: 4, x, y, vx: (Math.random() - .5) * 520, vy: -Math.random() * 480, life: 80, c: i % 2 ? '#d99a3a' : '#8b8593', a: 0, gr: 1100, dr: .99, big: 1 });
  }
  physics() { // cosmetic motion, once per tick
    for (let i = this.parts.length - 1; i >= 0; i--) { const p = this.parts[i]; if (--p.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; } p.vx *= p.dr; p.vy = p.vy * p.dr + p.gr * DT; p.x += p.vx * DT; p.y += p.vy * DT; if (p.gw) p.s = Math.max(.5, p.s + p.gw); if (p.k === 4) { p.a += .3; if (p.vy > 0 && RW.solid(this.map, p.x, p.y)) { p.vy *= -.35; p.vx *= .5; p.y -= 4; } } }
    this.debris = this.debris.filter(d => { d.vy += 1100 * DT; const h = RW.ray(this.map, d.x, d.y, d.x + d.vx * DT, d.y + d.vy * DT); if (h) { const n = d.vx * h.nx + d.vy * h.ny; d.vx = (d.vx - 1.45 * n * h.nx) * .7; d.vy = (d.vy - 1.45 * n * h.ny) * .7; d.va *= .6; d.x = h.x + h.nx * 3; d.y = h.y + h.ny * 3; } else { d.x += d.vx * DT; d.y += d.vy * DT; } d.a += d.va * DT; return --d.life > 0; });
    this.fires = this.fires.filter(f => { if (this.time * 60 % 3 < 1.2) this.part({ k: 2, x: f.x + (Math.random() - .5) * 44, y: f.y - 5, vx: 0, vy: -60 - Math.random() * 110, life: 24, c: Math.random() < .5 ? '#ff8a2a' : '#ff5020', s: 20, gw: -.5, gr: -60, dr: .97, a: 0 }); return --f.life > 0; });
    this.beams = this.beams.filter(b => --b.life > 0); this.rings = this.rings.filter(b => --b.life > 0); this.texts = this.texts.filter(t => { t.y -= .8; return --t.life > 0; });
    this.shake *= .88; this.flash *= .9; this.hurtT *= .95; this.hitT *= .86; if (this.from) { this.from[1] *= .97; if (this.from[1] < .05) this.from = null; }
  }

  /* ----- a frame ----- */
  frame(dt) {
    this.time += dt; const n0 = Math.min(8, Math.floor((this.acc += dt * 60))); this.acc = Math.min(this.acc - n0, 1); if (this.net && this.net.pump) this.net.pump(n0);
    for (let i = 0; i < n0; i++) { this.tick(); if (this.map) this.physics(); }
    if (!this.map || this.off === null) return;
    this.vt = performance.now() * .06 + this.off - (this.net && this.net.local ? 3 : 6); while (this.evq.length && this.evq[0][0] <= this.vt) this.event(this.evq.shift()[1]);
    this.poses(dt); this.draw(dt); this.tune(dt);
  }
  tune(dt) { // drop resolution on slow machines, raise it again when there is room
    if (!this.auto || document.hidden) return; if (dt > .0215) this.slow++; else this.slow = Math.max(0, this.slow - .5); if (dt < .0172) this.fast++; else this.fast = 0;
    if (this.slow > 50 && this.quality > .55) { this.quality = Math.max(.55, this.quality - .15); this.slow = 0; this.fast = -900; this.resize(); } else if (this.fast > 1500 && this.quality < 1) { this.quality = Math.min(1, this.quality + .15); this.fast = 0; this.resize(); }
  }
  poses(dt) {
    this.seen = [];
    for (const [id, b] of this.buf) {
      const an = this.an(id); let s;
      if (id === this.id) { if (this.demo) continue; const p = this.me, m = this.mine; s = { x: p.x + this.ex, y: p.y + this.ey, vx: p.vx, vy: p.vy, aim: this.aim || 0, hp: m[6], ar: m[7], f: (m[8] & ~(F.OG | F.CR | F.JET | F.GLIDE | F.REL | F.SPIN)) | (p.og ? F.OG : 0) | (p.cr ? F.CR : 0) | (p.jd > 17 && !p.dash ? F.JET : 0) | (p.glide ? F.GLIDE : 0) | (p.rel ? F.REL : 0) | (p.spin > 4 ? F.SPIN : 0), w: p['s' + p.cur] }; if (!this.alive) s.f &= ~F.ALIVE; }
      else {
        let i = b.length - 1; while (i > 0 && b[i][0] > this.vt) i--; const p = b[i][1], n = b[i + 1], q = n ? n[1] : p; let t = n ? clamp((this.vt - b[i][0]) / (n[0] - b[i][0]), 0, 1) : 0; if (Math.hypot(q[1] - p[1], q[2] - p[2]) > 240) t = 0; const ex = n ? 0 : clamp((this.vt - b[i][0]) / 60, 0, .1);
        s = { x: lerp(p[1], q[1], t) + p[3] * ex, y: lerp(p[2], q[2], t) + p[4] * ex, vx: lerp(p[3], q[3], t), vy: p[4], aim: p[5] + wrap(q[5] - p[5]) * t, hp: q[6], ar: q[7], f: p[8], w: p[9] };
      }
      an.x = s.x; an.y = s.y; an.og = s.f & F.OG; an.live = s.f & F.ALIVE; if (!an.live) continue;
      an.run += s.vx * (Math.cos(s.aim) < 0 ? -1 : 1) * dt * .062; const open = s.f & F.GLIDE ? 1 : s.f & F.JET ? .62 : s.f & F.OG ? 0 : .25; an.wing += (open - an.wing) * Math.min(1, dt * 14); an.kick *= Math.pow(.0005, dt); an.hurt *= Math.pow(.003, dt); an.melee = Math.max(0, an.melee - dt * 4.2);
      if (s.f & F.JET && Math.random() < dt * 90) { const d = Math.cos(s.aim) < 0 ? 1 : -1; this.part({ k: 2, x: s.x + d * 12, y: s.y + 12, vx: d * 40 + s.vx * .2, vy: 260 + Math.random() * 120, life: 13, c: s.f & F.BOOST ? '#5cf0d0' : '#ff9a3a', s: 15, gw: -.5, gr: 0, dr: .95, a: 0 }); if (Math.random() < .35) this.smoke(s.x + d * 12, s.y + 26, 1, '#c8bcc0', 13, 30, 26); }
      if (s.f & F.BURN && Math.random() < dt * 40) this.part({ k: 2, x: s.x + (Math.random() - .5) * 24, y: s.y + (Math.random() - .5) * 40, vx: 0, vy: -110, life: 18, c: '#ff7a2a', s: 17, gw: -.5, gr: 0, dr: .97, a: 0 }); if (s.f & F.RAGE && Math.random() < dt * 24) this.part({ k: 2, x: s.x + (Math.random() - .5) * 34, y: s.y + 20, vx: 0, vy: -90, life: 24, c: '#ff4fa0', s: 9, gw: -.2, gr: 0, dr: .97, a: 0 });
      s.id = id; s.an = an; this.seen.push(s);
    }
    const j = this.alive && this.me.jd > 17 && !this.me.dash; S.thrust(j && !this.demo);
  }
  camera(dt) {
    const c = this.cam; let tx = c.x, ty = c.y, v = this.view, H = innerHeight, W = innerWidth;
    if (this.demo) { if (!this.star || this.time > this.starT || !this.seen.some(s => s.id === this.star)) { const s = this.seen[Math.random() * this.seen.length | 0]; if (s) { this.star = s.id; this.starT = this.time + 9; } } const s = this.seen.find(s => s.id === this.star); if (s) { tx = s.x - (W > 900 ? 190 : 0); ty = s.y; } }
    else if (this.alive) { const gun = WEAPONS[this.me['s' + this.me.cur]], look = gun.zoom ? .34 : .1; if (gun.zoom) v *= 1.22; let ox, oy; if (this.pad.aim !== null) { ox = Math.cos(this.aim) * 80; oy = Math.sin(this.aim) * 50; } else { ox = (this.pad.mx - W / 2) / (c.k || 1) * look * 1.6; oy = (this.pad.my - H / 2) / (c.k || 1) * look * 1.6; } tx = this.me.x + this.ex + ox; ty = this.me.y + this.ey + oy; }
    else { const s = this.seen.find(s => s.id === this.killer); if (s) { tx = s.x; ty = s.y; } }
    const f = 1 - Math.pow(this.demo ? .12 : .0006, dt); c.x += (tx - c.x) * f; c.y += (ty - c.y) * f; c.v = (c.v || v) + (v - (c.v || v)) * Math.min(1, dt * 5); c.k = Math.max(H / c.v, W / 1400);
    const hw = W / c.k / 2, hh = H / c.k / 2, m = this.map; c.x = m.W > hw * 2 ? clamp(c.x, hw, m.W - hw) : m.W / 2; c.y = m.H > hh * 2 ? clamp(c.y, hh - 60, m.H - hh) : m.H / 2; c.hw = hw; c.hh = hh;
  }
  draw(dt) {
    this.camera(dt); const g = this.g, c = this.cam, m = this.map, W = this.cv.width, H = this.cv.height, t = this.time, k = c.k * this.dpr;
    const sx = (Math.random() - .5) * this.shake, sy = (Math.random() - .5) * this.shake, x0 = c.x - c.hw + sx, y0 = c.y - c.hh + sy, vw = c.hw * 2, vh = c.hh * 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.imageSmoothingEnabled = true;
    // skies slide slower than the ground
    for (const l of this.back) { const u = m.W > vw ? (x0 / (m.W - vw)) : .5, w = m.H > vh ? clamp(y0 / (m.H - vh), 0, 1) : .5, z = Math.max(vw / 2100, vh / 1000, 1), rx = clamp(u, 0, 1) * (l.w - vw / z), ry = w * (l.h - vh / z), q = l.c.width / l.w; g.drawImage(l.c, rx * q, ry * q, vw / z * q, vh / z * q, 0, 0, W, H); }
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); const see = (x, y, r) => x + r > x0 && x - r < x0 + vw && y + r > y0 && y - r < y0 + vh;
    for (const z of m.hazards) if (z.t === 'melt' && see(z.x + z.w / 2, z.y, z.w)) { g.fillStyle = '#ff6a1a'; g.beginPath(); g.moveTo(z.x, z.y + z.h); for (let x = z.x; x <= z.x + z.w; x += 26) g.lineTo(x, z.y + Math.sin(x * .02 + t * 1.6) * 5 + Math.sin(x * .053 - t * 2.2) * 3); g.lineTo(z.x + z.w, z.y + z.h); g.fill(); g.strokeStyle = '#ffe08a'; g.lineWidth = 5; g.stroke(); g.fillStyle = 'rgba(140,20,10,.55)'; for (let i = 0; i < z.w / 110; i++) { g.beginPath(); g.ellipse(z.x + 60 + (i * 110 + t * 14) % (z.w - 120), z.y + 24 + (i % 3) * 15, 34, 6, 0, 0, T2); g.fill(); } if (Math.random() < .3) this.part({ k: 2, x: z.x + Math.random() * z.w, y: z.y, vx: (Math.random() - .5) * 40, vy: -90 - Math.random() * 160, life: 50, c: '#ff8a2a', s: 7, gw: -.05, gr: 40, dr: .99, a: 0 }); }
    g.setTransform(1, 0, 0, 1, 0, 0); // whole pixels, so tiles meet without a seam
    for (const q of this.land.tiles) if (q.x < x0 + vw && q.x + q.w > x0 && q.y < y0 + vh && q.y + q.h > y0) { const l = Math.round((q.x - x0) * k), u = Math.round((q.y - y0) * k); g.drawImage(q.c, l, u, Math.round((q.x + q.w - x0) * k) - l, Math.round((q.y + q.h - y0) * k) - u); }
    g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
    // lamps breathe a little
    g.globalCompositeOperation = 'lighter'; m.lamps.forEach((l, i) => { if (see(l[0], l[1], l[3])) { g.globalAlpha = .2 + Math.sin(t * 1.7 + i * 2) * .04; const r = l[3]; g.drawImage(A.glow(l[2]), l[0] - r, l[1] - r, r * 2, r * 2); g.globalAlpha = .55; g.drawImage(A.glow(l[2]), l[0] - 34, l[1] - 34, 68, 68); } }); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // pickups
    for (const q of this.picks) if (see(q[3], q[4], 60)) { const y = q[4] - 4 + Math.sin(t * 2.6 + q[0]) * 4; g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.drawImage(A.glow(A.ICON[q[1]]), q[3] - 42, y - 42, 84, 84); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; if (q[1] === 'w') { g.save(); g.translate(q[3], y); g.rotate(-.16); A.put(g, A.gun(q[2]), 0, 0); g.restore(); } else A.put(g, A.item(q[1]), q[3], y); }
    this.drawNades(g, see, t); for (const d of this.debris) if (see(d.x, d.y, 40)) { g.save(); g.globalAlpha = Math.min(1, d.life / 40); g.translate(d.x, d.y); g.rotate(d.a); A.put(g, d.s, 0, 0); g.restore(); }
    for (const p of this.parts) if (p.k === 0 && see(p.x, p.y, p.s)) { g.globalAlpha = Math.min(1, p.life / p.max * 1.3) * .62; g.drawImage(A.puff(p.c), p.x - p.s, p.y - p.s, p.s * 2, p.s * 2); } g.globalAlpha = 1;
    for (const s of this.seen) if (see(s.x, s.y, 80)) this.drawPilot(g, s, t);
    this.drawShots(g, see);
    for (const p of this.parts) if (p.k === 4 && see(p.x, p.y, 8)) { g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; const w = p.big ? 4 : 2.6; g.fillRect(-w, -w * .5, w * 2, w); g.restore(); }
    g.globalCompositeOperation = 'lighter';
    for (const p of this.parts) { if (p.k === 1) { if (!see(p.x, p.y, 20)) continue; g.globalAlpha = p.life / p.max; g.strokeStyle = p.c; g.lineWidth = p.w; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .022, p.y - p.vy * .022); g.stroke(); } else if (p.k === 2 && see(p.x, p.y, p.s)) { g.globalAlpha = Math.min(1, p.life / p.max * 1.2); g.drawImage(A.glow(p.c), p.x - p.s, p.y - p.s, p.s * 2, p.s * 2); } else if (p.k === 3) { g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.globalAlpha = p.life / p.max; g.drawImage(A.glow(p.c), -p.s * .5, -p.s * .55, p.s * 2.2, p.s * 1.1); g.drawImage(A.glow('#ffffff'), -p.s * .3, -p.s * .28, p.s * 1.1, p.s * .56); g.restore(); } }
    for (const r of this.rings) { const u = 1 - r.life / r.max, q = lerp(r.r, r.to, 1 - (1 - u) * (1 - u)); g.globalAlpha = (1 - u) * .8; g.strokeStyle = '#ffe9c0'; g.lineWidth = 9 * (1 - u) + 1; g.beginPath(); g.arc(r.x, r.y, q, 0, T2); g.stroke(); }
    for (const b of this.beams) { g.globalAlpha = b.life / 16; for (const [w, col] of [[13, 'rgba(60,170,255,.5)'], [5, '#8fefff'], [2, '#ffffff']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); b.z.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); } }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.drawRays(g, x0, y0, vw, vh, t); this.drawTags(g, see); this.drawAir(g, x0, y0, vw, vh, t);
    g.setTransform(W * .62, 0, 0, H * .72, W / 2, H / 2); g.fillStyle = this.vig; g.fillRect(-1, -1, 2, 2); g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.hurtT > .02) { const v = g.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, W * .62); v.addColorStop(0, 'rgba(220,20,20,0)'); v.addColorStop(1, `rgba(220,20,20,${this.hurtT * .6})`); g.fillStyle = v; g.fillRect(0, 0, W, H); }
    if (!this.demo) this.drawSight(g, k, x0, y0);
  }
  drawPilot(g, s, t) {
    const n = this.names.get(s.id) || { ch: 0, team: 0 }, b = A.bird(n.ch, this.col(n)), a = s.an, f = s.f;
    if (f & F.RAGE || f & F.BOOST) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(A.glow(f & F.RAGE ? '#ff4fa0' : '#5cf0d0'), s.x - 62, s.y - 62, 124, 124); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .16; g.drawImage(A.glow(b.a), s.x - 60, s.y - 60, 120, 120); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; // lifts pilots off dark walls
    const you = s.id === this.id && !this.demo, pal = !you && this.ally(s.id, this.id);
    if (you) { // a pool of light under and behind our own pilot
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34; g.drawImage(A.glow('#ffd23a'), s.x - 92, s.y - 92, 184, 184); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    const fl = RW.floorAt(this.map, s.x, s.y + 10, 170); if (fl !== null) { const u = 1 - (fl - s.y - 28) / 150; if (u > 0) { g.globalAlpha = .5 * Math.min(1, u); g.fillStyle = '#0a0410'; g.beginPath(); g.ellipse(s.x, fl + 2, 25 * (.6 + u * .4), 5, 0, 0, T2); g.fill(); g.globalAlpha = 1; } }
    this.outlined(g, s, you ? '#ffe14a' : pal ? '#7dff8a' : this.demo ? '#1a1019' : '#ff4a3a', you ? 3 : 2, g => A.drawBird(g, b, { x: 0, y: 0, vx: s.vx, aim: s.aim, run: a.run, og: f & F.OG, cr: f & F.CR, jet: f & F.JET, glide: f & F.GLIDE, wing: a.wing, wep: s.w, kick: a.kick, t: t + s.id, rel: f & F.REL, spin: f & F.SPIN, melee: a.melee }));
    if (a.hurt > .1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = a.hurt * .7; g.drawImage(A.glow('#ff8a7a'), s.x - 40, s.y - 44, 80, 84); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    if (f & F.SAFE) { g.strokeStyle = `rgba(143,247,232,${.5 + Math.sin(t * 9) * .25})`; g.lineWidth = 2.5; g.beginPath(); g.ellipse(s.x, s.y - 2, 32, 42, 0, 0, T2); g.stroke(); }
  }
  outlined(g, s, col, w, draw) { // the pilot, wrapped in a coloured line that stands out on any background
    const k = Math.min(3, this.cam.k * this.dpr), R = 84, n = Math.ceil(R * 2 * k); if (!this.bufA) { this.bufA = A.cv(n, n); this.bufB = A.cv(n, n); } const p = this.bufA, q = this.bufB; if (p.width !== n) { p.width = p.height = q.width = q.height = n; }
    const a = p.getContext('2d'), b = q.getContext('2d'); a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, n, n); a.setTransform(k, 0, 0, k, R * k, R * k); a.lineJoin = a.lineCap = 'round'; draw(a);
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, n, n); for (let i = 0; i < 8; i++) { const u = i * Math.PI / 4; b.drawImage(p, Math.cos(u) * w * k, Math.sin(u) * w * k); } b.globalCompositeOperation = 'source-in'; b.fillStyle = col; b.fillRect(0, 0, n, n);
    g.globalAlpha = .92; g.drawImage(q, s.x - R, s.y - R, n / k, n / k); g.globalAlpha = 1; g.drawImage(p, s.x - R, s.y - R, n / k, n / k);
  }
  drawNades(g, see, t) {
    if (!this.nq || !this.nq.length) return; let i = this.nq.length - 1; while (i > 0 && this.nq[i][0] > this.vt) i--; const a = this.nq[i], b = this.nq[i + 1], u = b ? clamp((this.vt - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    for (const n of a[1]) { const q = b && b[1].find(z => z[0] === n[0]) || n, x = lerp(n[2], q[2], u), y = lerp(n[3], q[3], u); if (!see(x, y, 30)) continue; const foe = n[5] !== this.id && !this.ally(n[5], this.id); g.save(); g.translate(x, y); g.rotate(n[4]); A.put(g, A.ammo(n[1]), 0, n[1] === 1 ? -4 : 0); g.restore(); const c = n[1] === 1 ? (foe ? '#ff3a2a' : '#5cf0a0') : '#ff8a3a'; if (n[1] !== 1 || n[6]) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = n[1] === 1 ? .4 + .4 * (Math.sin(t * 7) > 0) : .5; g.drawImage(A.glow(c), x - 17, y - 17, 34, 34); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }
  }
  drawShots(g, see) {
    for (const b of this.shots) {
      const d = WEAPONS[b.w], x = b.px + (b.x - b.px) * this.acc, y = b.py + (b.y - b.py) * this.acc; if (!see(x, y, 90)) continue; const s = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / s, uy = b.vy / s;
      if (d.flame) { const u = 1 - b.life / d.life, r = 9 + u * 34; g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - u) * .85; g.drawImage(A.glow(u < .3 ? '#ffd86a' : u < .65 ? '#ff8a2a' : '#e8401a'), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      else if (d.boom) { g.save(); g.translate(x, y); g.rotate(Math.atan2(uy, ux)); g.fillStyle = '#c65a34'; A.rr(g, -14, -5, 24, 10, 5); g.fill(); g.strokeStyle = '#1a1019'; g.lineWidth = 1.6; g.stroke(); g.fillStyle = '#ffe09a'; g.fillRect(-4, -5, 4, 10); g.restore(); }
      else if (d.bounce) { g.save(); g.translate(x, y); g.rotate(b.life * .9); g.fillStyle = '#e8ecf4'; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 11 : 7.5, a = i / 16 * T2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = '#1a1019'; g.lineWidth = 1.6; g.stroke(); A.dot(g, 0, 0, 3, '#c99a2e'); g.restore(); }
      else if (d.homing) { A.dot(g, x, y, 4.4, '#2b2028'); A.dot(g, x, y, 3, '#ffb03a'); }
      else { const l = Math.min(d.zoom ? 210 : 58, Math.hypot(x - b.ox, y - b.oy)); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const c = d.zoom ? '#bff4ff' : '#ffd070'; g.strokeStyle = A.rgba(c, .28); g.lineWidth = 8; g.beginPath(); g.moveTo(x - ux * l, y - uy * l); g.lineTo(x, y); g.stroke(); g.strokeStyle = c; g.lineWidth = 2.8; g.beginPath(); g.moveTo(x - ux * l * .7, y - uy * l * .7); g.lineTo(x, y); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - ux * l * .25, y - uy * l * .25); g.lineTo(x, y); g.stroke(); g.globalCompositeOperation = 'source-over'; }
    }
  }
  drawTags(g, see) {
    g.textAlign = 'center'; g.font = '600 13px "Saira Semi Condensed", sans-serif'; g.lineJoin = 'round';
    for (const s of this.seen) { if (s.id === this.id || !see(s.x, s.y, 80)) continue; const n = this.names.get(s.id); if (!n) continue; const al = this.mode === 'team' ? A.lite(A.TEAM[n.team], .45) : this.demo ? '#fff3d8' : '#ffc4b8', y = s.y - 62; g.strokeStyle = 'rgba(20,6,24,.75)'; g.lineWidth = 3.4; g.strokeText(n.name, s.x, y); g.fillStyle = al; g.fillText(n.name, s.x, y); g.fillStyle = 'rgba(20,6,24,.7)'; g.fillRect(s.x - 21, y + 5, 42, 6); g.fillStyle = s.hp > 50 ? '#8fe06a' : s.hp > 25 ? '#ffc23a' : '#ff5a4a'; g.fillRect(s.x - 20, y + 6, 40 * s.hp / 100, 4); if (s.ar) { g.fillStyle = '#58b7ff'; g.fillRect(s.x - 20, y + 11, 40 * s.ar / 100, 2.4); } }
    const me = !this.demo && this.alive && this.seen.find(s => s.id === this.id);
    if (me) {
      const y = me.y - 66 + Math.sin(this.time * 3.4) * 2.5; g.beginPath(); g.moveTo(me.x - 9, y - 9); g.lineTo(me.x + 9, y - 9); g.lineTo(me.x, y + 3); g.closePath(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,6,24,.9)'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ffe14a'; g.fill();
      if (this.me.fuel < 99) { const u = this.me.fuel / 100, r = 47; g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(20,6,24,.6)'; g.beginPath(); g.arc(me.x, me.y, r, 2.4, 3.9); g.stroke(); g.lineWidth = 4; g.strokeStyle = u < .25 ? '#ff5a3a' : '#ffb13a'; g.beginPath(); g.arc(me.x, me.y, r, 2.4, 2.4 + 1.5 * Math.max(.02, u)); g.stroke(); }
    }
    for (const t of this.texts) { g.globalAlpha = Math.min(1, t.life / 18); g.font = `700 ${t.h ? 25 : 19}px "Saira Semi Condensed", sans-serif`; g.strokeStyle = 'rgba(20,6,24,.85)'; g.lineWidth = 4; g.strokeText(t.v, t.x, t.y); g.fillStyle = t.h ? '#ffd23a' : '#fff'; g.fillText(t.v, t.x, t.y); } g.globalAlpha = 1;
  }
  drawRays(g, x0, y0, vw, vh, t) { // slanting shafts of light through dust or mist
    const R = { quarry: ['#ffbe78', .13, -.55], foundry: ['#ff9646', .1, .5], cloud: ['#fff8d7', .15, .5], glow: ['#5affdc', .06, .22], frost: ['#bee1ff', .07, -.35] }[this.map.theme]; g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const w = 90 + i * 37 % 120, span = vw + 700, x = x0 - 350 + (((i * 389 + 120 - x0 * .35) % span) + span) % span, a = R[1] * (.55 + .45 * Math.sin(t * .35 + i * 1.9)); g.save(); g.transform(1, 0, R[2], 1, x + w / 2, y0); g.globalAlpha = a * 2.2; g.drawImage(A.glow(R[0]), -w * 1.6, -vh * .9, w * 3.2, vh * 1.9); g.restore(); } g.globalCompositeOperation = 'source-over';
  }
  drawAir(g, x0, y0, vw, vh, t) { // drifting snow, embers, spores, leaves
    const k = this.theme.amb, c = this.theme.dust; const V = { snow: [-34, 70, 3], ember: [14, -46, 4], spore: [9, -13, 5], dust: [50, 5, 3], leaf: [-60, 24, 3] }[k];
    if (k !== 'snow') g.globalCompositeOperation = 'lighter'; for (const m of this.motes) { const w = vw * 1.1, h = vh * 1.1, x = x0 + (((m.x * w + t * V[0] * m.z + Math.sin(t + m.p) * 14 - x0 * m.z) % w) + w) % w - vw * .05, y = y0 + (((m.y * h + t * V[1] * m.z - y0 * m.z) % h) + h) % h - vh * .05, r = V[2] * m.z; g.globalAlpha = k === 'snow' ? .8 : .45 + .3 * Math.sin(t * 2 + m.p); if (k === 'snow') A.dot(g, x, y, r * .7, '#fff'); else g.drawImage(A.glow(c), x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  drawSight(g, k, x0, y0) {
    const d = this.dpr; let x, y; if (!this.alive) return; if (this.pad.aim !== null) { const r = 190; x = (this.me.x + Math.cos(this.aim) * r - x0) * k; y = (this.me.y - 8 + Math.sin(this.aim) * r - y0) * k; } else { x = this.pad.mx * d; y = this.pad.my * d; }
    g.save(); g.translate(x, y); g.scale(d, d); const kick = this.an(this.id).kick * 7, r = 9 + kick; for (const [c, w] of [['rgba(20,6,24,.8)', 4.6], ['#fff3d8', 2.2]]) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7)); } g.stroke(); } A.dot(g, 0, 0, 1.8, '#ff5c35');
    if (this.hitT > .08) { g.globalAlpha = Math.min(1, this.hitT * 1.6); g.strokeStyle = this.hitH ? '#ffd23a' : '#fff'; g.lineWidth = 2.6; g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .785; g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); g.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); } g.stroke(); g.globalAlpha = 1; }
    const p = this.me; if (p.rel) { const w = WEAPONS[p['s' + p.cur]]; g.strokeStyle = '#ffd23a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 24, -1.57, -1.57 + T2 * (1 - p.rel / w.rel)); g.stroke(); } g.restore();
    if (this.from) { g.save(); g.translate(this.cv.width / 2, this.cv.height / 2); g.scale(d, d); g.rotate(this.from[0]); g.globalAlpha = this.from[1] * .85; g.strokeStyle = '#ff4a3a'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 150, -.3, .3); g.stroke(); g.restore(); }
  }
}
Game.F = F; window.Game = Game;

/* A whole match running inside the page: solo play and the scene behind the menu */
class Local {
  constructor(game, name, ch, opt, demo) {
    this.local = this.solo = true; this.game = game; this.q = []; this.n = 0; this.paused = false; this.room = new RW.Room('SOLO', opt, (id, m) => { if (id === this.pid || this.pid === undefined) this.q.push(m); });
    const p = this.room.add(name, ch); this.pid = this.id = p.id; this.demo = demo; if (demo) { this.room.start(); this.hide(); }
  }
  hide() { const v = this.room.players.get(this.pid); v.alive = false; v.wait = 1e9; v.name = ''; }
  send(m) { this.room.recv(this.pid, m); this.flush(); }
  flush() { const q = this.q; this.q = []; for (const m of q) this.game.msg(m); }
  pump(n) { if (!this.paused) for (let i = 0; i < n; i++) { this.room.step(); if (++this.n % 2 === 0) this.room.snapshot(); } if (this.demo && this.room.phase !== 'play') { this.room.start(); this.hide(); } this.flush(); }
  close() { this.q = []; }
}
class Online {
  constructor(game, hello, cb) {
    this.game = game; this.cb = cb; const u = new URL('ws', location.href); u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'; u.search = u.hash = ''; const w = this.w = new WebSocket(u);
    w.onopen = () => w.send(JSON.stringify(hello)); w.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.t === 'hi') { this.id = m.id; this.code = m.code; cb.hi(m); } else if (m.t === 'err') cb.err(m.m); else if (m.t === 'pi') this.send({ t: 'po', v: m.v }); else game.msg(m); };
    w.onclose = () => { if (!this.done) cb.lost(); }; w.onerror = () => {};
  }
  send(m) { if (this.w.readyState === 1) this.w.send(JSON.stringify(m)); }
  close() { this.done = true; this.w.close(); }
}
window.Local = Local; window.Online = Online;
})();
