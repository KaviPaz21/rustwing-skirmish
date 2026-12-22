/* One match: the authoritative simulation, its bots and its lobby.
   The server runs one per join code; solo play runs one inside the page. */
(function (root) {
'use strict';
const RW = root.RW || require('./core.js');
const { TICK, DT, B, WEAPONS, THROWS, PF, HR, HO, NAV, clamp, wrap } = RW;

const BOT_NAMES = ['Sprocket', 'Rivet', 'Bramble', 'Kestrel', 'Tinder', 'Gizzard', 'Mothwing', 'Clank', 'Pepper', 'Soot', 'Dabble', 'Fennick', 'Quill', 'Juniper', 'Wick', 'Thimble'];
const SKILL = [
  { err: .26, turn: .035, react: 70, nade: .001, lead: .2, burst: .35 },
  { err: .15, turn: .06, react: 44, nade: .002, lead: .6, burst: .55 },
  { err: .07, turn: .12, react: 22, nade: .005, lead: 1, burst: .85 },
];
const RESPAWN = { hp: 15, ar: 22, w: 14, nade: 18, mine: 22, flask: 22, fuel: 30, rage: 45 };
const FIND = [1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 1, 9]; // weapon crates, commoner guns listed twice
const MAX = 12;
const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;

class Room {
  // send(playerId, message) delivers one message; it must not throw
  constructor(code, opt, send) {
    this.code = code; this.send = send; this.players = new Map(); this.nextId = 1; this.host = 0;
    this.opt = { map: 'quarry', mode: 'ffa', bots: 4, skill: 0, mins: 5, goal: 25, ff: 0, open: 0 };
    this.setOpt(opt || {});
    this.phase = 'lobby'; this.tick = 0; this.ev = []; this.seq = 1; this.clock = 0; this.score = [0, 0];
    this.clear();
  }
  clear() { this.map = RW.getMap(this.opt.map); this.bullets = []; this.nades = []; this.fires = []; this.picks = []; this.later = []; this.picksDirty = true; }
  setOpt(o) {
    const q = this.opt, num = (k, a, b) => { if (Number.isFinite(o[k])) q[k] = clamp(Math.round(o[k]), a, b); };
    if (RW.MAPS.some(m => m.id === o.map)) q.map = o.map;
    if (o.mode === 'ffa' || o.mode === 'team') q.mode = o.mode;
    num('bots', 0, 11); num('skill', 0, 2); num('mins', 1, 20); num('goal', 5, 100); num('ff', 0, 1); num('open', 0, 1);
  }
  all(msg) { for (const p of this.players.values()) if (!p.bot) this.send(p.id, msg); }
  humans() { let n = 0; for (const p of this.players.values()) if (!p.bot) n++; return n; }

  /* ----- people ----- */
  add(name, ch, bot) {
    if (this.players.size >= MAX) { // a person takes a bot's seat
      const spare = !bot && [...this.players.values()].reverse().find(p => p.bot); if (!spare) return null; this.remove(spare.id);
    }
    const id = this.nextId++;
    const p = RW.resetPilot({ id, name: String(name || 'Pilot').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14) || 'Pilot', ch: clamp(ch | 0, 0, 5), bot: !!bot, team: this.smallTeam(), k: 0, d: 0, streak: 0, best: 0, hp: 0, ar: 0, alive: false, wait: 0, q: [], ack: 0, view: 0, bud: 6, idle: 0, aim: 0, hist: [], burn: 0, burnBy: 0, rage: 0, safe: 0, ping: 0 }, 0, 0);
    if (bot) p.ai = { path: null, i: 0, next: 0, tgt: 0, seen: 0, err: 0, stuck: 0, lx: 0, ly: 0, rest: 0, goal: null, str: 1 };
    this.players.set(id, p);
    if (!bot && !this.host) this.host = id;
    if (this.phase === 'play') { p.wait = 1; if (!bot) { this.fillBots(); this.sendStart(p.id); } }
    this.roster(); return p;
  }
  remove(id) {
    const p = this.players.get(id); if (!p) return;
    this.players.delete(id);
    this.bullets = this.bullets.filter(b => b.o !== id); this.nades = this.nades.filter(n => n.o !== id);
    if (this.host === id) { const h = [...this.players.values()].find(q => !q.bot); this.host = h ? h.id : 0; }
    if (!p.bot && this.phase === 'play') this.fillBots();
    this.roster();
  }
  smallTeam() { let a = 0, b = 0; for (const p of this.players.values()) p.team ? b++ : a++; return a <= b ? 0 : 1; }
  fillBots() { // "bots" is how many computer pilots to keep, as long as seats allow
    const bots = [...this.players.values()].filter(p => p.bot), want = Math.min(this.opt.bots, MAX - this.humans());
    while (bots.length > want) this.players.delete(bots.pop().id);
    for (let n = bots.length; n < want; n++) {
      const used = new Set([...this.players.values()].map(p => p.name)), free = BOT_NAMES.filter(x => !used.has(x));
      this.add(free[Math.floor(Math.random() * free.length)], Math.floor(Math.random() * 6), true);
    }
  }
  roster() {
    this.all({ t: 'room', code: this.code, host: this.host, phase: this.phase, opt: this.opt, ps: [...this.players.values()].map(p => [p.id, p.name, p.team, p.ch, p.bot ? 1 : 0, p.k, p.d, p.ping, p.best]) });
  }
  recv(id, msg) { // anything from a client, already parsed; treat every field as hostile
    const p = this.players.get(id); if (!p || !msg || typeof msg !== 'object') return;
    if (msg.t === 'i' && Array.isArray(msg.a)) {
      for (const e of msg.a.slice(0, 12)) {
        if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || !Number.isFinite(e[2])) continue;
        if (e[0] <= (p.q.length ? p.q[p.q.length - 1][0] : p.ack) || p.q.length > 40) continue;
        p.q.push([e[0], e[1] & 4095, wrap(clamp(e[2], -7, 7)), Number.isFinite(e[3]) ? e[3] : this.tick]);
      }
    } else if (msg.t === 'opt' && id === this.host && this.phase !== 'play' && msg.o && typeof msg.o === 'object') { this.setOpt(msg.o); this.roster(); }
    else if (msg.t === 'start' && id === this.host && this.phase !== 'play') this.start();
    else if (msg.t === 'lobby' && id === this.host) { this.phase = 'lobby'; this.dropBots(); this.roster(); }
    else if (msg.t === 'team' && this.phase !== 'play') { p.team = msg.v ? 1 : 0; this.roster(); }
    else if (msg.t === 'ch') { p.ch = clamp(msg.v | 0, 0, 5); this.roster(); }
    else if (msg.t === 'chat' && typeof msg.v === 'string') { const v = msg.v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 90); if (v && this.tick - (p.said || -99) > 40) { p.said = this.tick; this.all({ t: 'chat', id, n: p.name, v }); } }
  }
  dropBots() { for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id); }

  /* ----- match flow ----- */
  start() {
    this.clear(); this.dropBots(); this.phase = 'play'; this.score = [0, 0]; this.clock = this.opt.mins * 60 * TICK; this.count = 3 * TICK;
    if (this.opt.mode === 'team') { // people keep the side they chose unless it is lopsided beyond what bots can even out
      const h = [...this.players.values()]; let a = h.filter(p => !p.team), b = h.filter(p => p.team);
      while (Math.abs(a.length - b.length) > Math.max(1, this.opt.bots)) { const from = a.length > b.length ? a : b, to = from === a ? b : a, q = from.pop(); q.team ^= 1; to.push(q); }
    }
    for (const p of this.players.values()) { p.k = p.d = p.streak = p.best = 0; }
    this.fillBots();
    this.map.items.forEach((it, i) => this.spawnItem(i));
    for (const p of this.players.values()) this.spawn(p);
    for (const p of this.players.values()) if (!p.bot) this.sendStart(p.id);
    this.roster();
  }
  sendStart(id) { this.send(id, { t: 'start', you: id, map: this.opt.map, mode: this.opt.mode, tick: this.tick }); this.picksDirty = true; }
  end() {
    this.phase = 'end'; this.endT = 12 * TICK;
    const ps = [...this.players.values()].sort((a, b) => b.k - a.k || a.d - b.d);
    this.all({ t: 'end', mode: this.opt.mode, score: this.score, win: this.opt.mode === 'team' ? (this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1) : (ps[0] ? ps[0].id : 0) });
    this.roster();
  }
  spawnItem(i) {
    const it = this.map.items[i], q = { id: this.seq++, k: it.k, s: 0, x: it.x, y: it.y, i };
    if (it.k === 'w') q.s = FIND[Math.floor(Math.random() * FIND.length)];
    this.picks.push(q); this.picksDirty = true;
  }
  enemy(a, b) { return a.id !== b.id && (this.opt.mode !== 'team' || a.team !== b.team); }
  spawn(p) {
    let best = null, bs = -1e9;
    for (const s of this.map.spawns) {
      let near = 1500, crowd = 0;
      for (const q of this.players.values()) if (q.alive && q !== p) { const d = Math.hypot(q.x - s[0], q.y - s[1]); if (this.enemy(p, q)) near = Math.min(near, d); else if (d < 80) crowd = 400; }
      for (const n of this.nades) if (Math.hypot(n.x - s[0], n.y - s[1]) < 160) crowd += 600;
      let v = near - crowd + Math.random() * 260;
      if (this.opt.mode === 'team') v += ((s[0] < this.map.W / 2) === (p.team === 0) ? 350 : 0);
      if (v > bs) { bs = v; best = s; }
    }
    const keep = p.prev; RW.resetPilot(p, best[0], best[1]); p.prev = keep;
    p.hp = 100; p.ar = 0; p.alive = true; p.burn = 0; p.rage = 0; p.safe = 150; p.hist = []; p.streak = 0; p.by = 0;
    if (p.ai) { p.ai.path = null; p.ai.next = 0; p.ai.tgt = 0; }
    this.ev.push(['r', p.id, r1(p.x), r1(p.y)]);
  }

  /* ----- harm ----- */
  hurt(v, amt, by, how, head) {
    if (!v.alive || v.safe > 0) return;
    const a = this.players.get(by);
    if (a && a !== v && !this.enemy(a, v) && !this.opt.ff) return;
    if (a && a.rage > 0) amt *= 1.6;
    if (a === v) amt *= .55;
    const soak = Math.min(v.ar, amt * .65); v.ar -= soak; v.hp -= amt - soak;
    if (a && a !== v) { v.by = by; v.byT = this.tick; if (v.ai && !v.ai.tgt) { v.ai.tgt = by; v.ai.seen = this.tick; } }
    this.ev.push(['d', v.id, by, Math.round(amt), head ? 1 : 0]);
    if (v.hp <= 0) this.kill(v, by, how, head);
  }
  kill(v, by, how, head) {
    v.alive = false; v.hp = 0; v.d++; v.wait = 4 * TICK; v.burn = 0;
    if ((by === v.id || !by) && v.by && this.tick - v.byT < 6 * TICK) by = v.by; // knocked into the drop still counts
    const a = this.players.get(by); let streak = 0;
    if (a && a !== v) { if (this.enemy(a, v)) { a.k++; a.streak++; a.best = Math.max(a.best, a.streak); streak = a.streak; if (this.opt.mode === 'team') this.score[a.team]++; } else a.k--; }
    else { v.k = Math.max(0, v.k - 1); if (this.opt.mode === 'team') this.score[v.team] = Math.max(0, this.score[v.team] - 1); }
    this.ev.push(['k', v.id, a ? a.id : 0, how, head ? 1 : 0, r1(v.x), r1(v.y), Math.round(v.vx), Math.round(v.vy), streak]);
    const w = v['s' + v.cur];
    if (w > 0) this.drop('w', w, v.x, v.y, v['m' + v.cur], v['r' + v.cur]);
    if (Math.random() < .3) this.drop(Math.random() < .5 ? 'hp' : 'nade', 0, v.x + 24, v.y);
    this.boardDirty = true;
    const g = this.opt.goal;
    if (this.opt.mode === 'team' ? Math.max(...this.score) >= g : a && a.k >= g) this.end();
  }
  drop(k, s, x, y, m, r) {
    const f = RW.floorAt(this.map, x, y, 2500); if (f === null || this.map.hazards.some(z => x > z.x && x < z.x + z.w && f >= z.y - 5)) return;
    this.picks.push({ id: this.seq++, k, s, x: Math.round(x), y: Math.round(f - 20), i: -1, m, r, die: this.tick + 15 * TICK }); this.picksDirty = true;
  }
  boom(x, y, rad, dmg, by, how, kind) {
    this.ev.push(['x', r1(x), r1(y), rad, kind]);
    for (const p of this.players.values()) {
      if (!p.alive) continue;
      const dx = p.x - x, dy = p.y - y, d = Math.max(0, Math.hypot(dx, dy) - 18);
      if (d > rad || !RW.sees(this.map, x, y - 3, p.x, p.y - 8) && !RW.sees(this.map, x, y - 3, p.x, p.y + 12)) continue;
      const f = 1 - d / rad * .8, l = Math.hypot(dx, dy) || 1;
      if (!p.safe) { p.vx += dx / l * f * 430; p.vy += dy / l * f * 360 - 110 * f; }
      this.hurt(p, dmg * f, by, how, 0);
      if (this.phase !== 'play') return;
    }
    for (const n of this.nades) if (n.k === 1 && !n.dead && Math.hypot(n.x - x, n.y - y) < rad * .8) n.fuse = Math.min(n.fuse, 6);
  }

  /* ----- one tick ----- */
  acts(p) {
    if (p.cbs) return p.cbs;
    return p.cbs = {
      fire: w => this.fire(p, w), toss: k => this.toss(p, k), melee: () => this.melee(p),
      sfx: k => { if (k === 'jump' || k === 'dash' || k === 'reload') this.ev.push(['a', p.id, k]); },
    };
  }
  fire(p, w) {
    p.safe = 0;
    const g = WEAPONS[w], sq = p.ack, [x, y] = RW.muzzle(this.map, p, p.aim, w), lag = p.bot ? 0 : clamp(this.tick - Math.round(p.view), 0, 18);
    this.ev.push(['s', p.id, w, r1(x), r1(y), r3(p.aim), sq]);
    if (g.beam) {
      const ex = x + Math.cos(p.aim) * g.beam, ey = y + Math.sin(p.aim) * g.beam, h = RW.ray(this.map, x, y, ex, ey), t = h ? h.t : 1;
      for (const v of this.players.values()) if (v.alive && v !== p) {
        const c = this.touch(v, x, y, x + (ex - x) * t, y + (ey - y) * t, 6, lag); if (c) this.hurt(v, g.dmg * (c.head ? 1.5 : 1), p.id, w, c.head);
      }
      return;
    }
    for (const b of RW.shots(w, x, y, p.aim, p.id, sq)) { b.lag = lag; this.bullets.push(b); }
  }
  toss(p, k) {
    p.safe = 0;
    const t = THROWS[k], c = Math.cos(p.aim), s = Math.sin(p.aim);
    this.nades.push({ id: this.seq++, k, o: p.id, x: p.x + c * 10, y: p.y - 10, vx: c * t.spd + p.vx * .5, vy: s * t.spd - 120 + p.vy * .3, a: 0, fuse: k === 1 ? 1e9 : k === 2 ? 240 : t.fuse, arm: t.arm || 0, stuck: 0 });
    this.ev.push(['a', p.id, 'toss']);
  }
  melee(p) {
    p.safe = 0; this.ev.push(['a', p.id, 'melee']);
    for (const v of this.players.values()) {
      if (!v.alive || v === p) continue;
      const dx = v.x - p.x, dy = v.y - p.y, d = Math.hypot(dx, dy);
      if (d < 78 && (d < 34 || Math.abs(wrap(Math.atan2(dy, dx) - p.aim)) < 1.1) && RW.sees(this.map, p.x, p.y, v.x, v.y)) { v.vx += dx / (d || 1) * 380; v.vy -= 180; this.hurt(v, 48, p.id, 'melee', 0); }
    }
  }
  touch(v, x1, y1, x2, y2, r, lag) { // segment against a pilot, where the shooter saw them
    let vx = v.x, vy = v.y; if (lag && v.hist.length) { const h = v.hist[Math.max(0, v.hist.length - 1 - lag)]; vx = h[0]; vy = h[1]; }
    if (Math.min(x1, x2) - 50 > vx || Math.max(x1, x2) + 50 < vx || Math.min(y1, y2) - 60 > vy || Math.max(y1, y2) + 60 < vy) return null;
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1, low = v.cr ? 14 : 0; let best = null;
    for (const [oy, rad, head] of [[-24 + low, 14, 1], [-4 + low * .5, 16, 0], [15, 15, 0]]) {
      const t = clamp(((vx - x1) * dx + (vy + oy - y1) * dy) / l, 0, 1), qx = x1 + dx * t - vx, qy = y1 + dy * t - vy - oy;
      const rr = rad + r; if (qx * qx + qy * qy < rr * rr && (!best || t < best.t - .02)) best = { t, head };
    }
    return best;
  }
  step() {
    this.tick++;
    if (this.phase === 'end' && --this.endT <= 0) { this.phase = 'lobby'; this.dropBots(); this.roster(); }
    if (this.phase !== 'play') { for (const p of this.players.values()) { if (p.q.length) { p.ack = p.q[p.q.length - 1][0]; p.q.length = 0; } } return; }
    if (this.count > 0) this.count--; else this.clock--;
    for (const p of this.players.values()) {
      if (!p.alive) { if (p.q.length) { const e = p.q[p.q.length - 1]; p.ack = e[0]; p.prev = e[1]; p.q.length = 0; } if (--p.wait <= 0) this.spawn(p); continue; }
      const cb = this.acts(p);
      if (p.bot) { const b = this.count > 0 ? 0 : this.think(p); p.ack = this.tick; RW.stepPilot(p, b, p.aim, this.map, cb); this.use(p, b); }
      else {
        p.bud = Math.min(8, p.bud + 1);
        let n = p.q.length > 2 ? 2 : 1;
        if (!p.q.length) { if (++p.idle > 20) RW.stepPilot(p, 0, p.aim, this.map, cb); }
        while (n-- && p.q.length && p.bud >= 1 && p.alive) {
          const e = p.q.shift(); p.bud--; p.idle = 0; p.ack = e[0]; p.aim = e[2]; p.view = e[3];
          const b = this.count > 0 ? 0 : e[1]; RW.stepPilot(p, b, p.aim, this.map, cb); this.use(p, b);
        }
      }
      if (this.phase !== 'play') return;
      if (p.safe > 0) p.safe--; if (p.rage > 0) p.rage--;
      if (p.burn > 0) { p.burn--; if (p.burn % 15 === 0) this.hurt(p, 3, p.burnBy, 6, 0); }
      p.hist.push([p.x, p.y]); if (p.hist.length > 24) p.hist.shift();
      if (p.alive) for (const z of this.map.hazards) if (p.x > z.x && p.x < z.x + z.w && p.y + 24 > z.y) { p.safe = 0; if (z.t === 'void') { p.ar = 0; this.hurt(p, 9999, p.id, 'fall', 0); } else { p.vy = -420; this.hurt(p, 60, p.id, 'melt', 0); } }
      if (this.phase !== 'play') return;
    }
    this.stepBullets(); if (this.phase !== 'play') return;
    this.stepNades(); if (this.phase !== 'play') return;
    this.stepItems();
    if (this.clock <= 0) this.end();
  }
  stepBullets() {
    const keep = [];
    for (const b of this.bullets) {
      const g = WEAPONS[b.w];
      if (g.homing) RW.steer(b, g.homing, this.aimable(b));
      if (g.flame) { b.vx *= .965; b.vy = b.vy * .965 - 4; }
      if (g.bounce) b.vy += 420 * DT;
      const x2 = b.x + b.vx * DT, y2 = b.y + b.vy * DT, h = RW.ray(this.map, b.x, b.y, x2, y2);
      let t = h ? h.t : 1, who = null, head = 0;
      for (const v of this.players.values()) {
        if (!v.alive || (v.id === b.o && !(b.bn < (g.bounce || 0)))) continue;
        const o = this.players.get(b.o); if (o && o !== v && !this.enemy(o, v) && !this.opt.ff) continue;
        const c = this.touch(v, b.x, b.y, b.x + (x2 - b.x) * t, b.y + (y2 - b.y) * t, g.r || 2, b.lag);
        if (c) { t *= c.t; who = v; head = c.head; }
      }
      const px = b.x + (x2 - b.x) * t, py = b.y + (y2 - b.y) * t;
      let mine = null; for (const n of this.nades) if (n.k === 1 && n.o !== b.o && Math.hypot(n.x - px, n.y - py) < 18) mine = n;
      if (mine) { mine.fuse = 0; this.ev.push(['h', b.key, r1(px), r1(py), 0]); continue; }
      if (who) {
        this.ev.push(['h', b.key, r1(px), r1(py), who.id]);
        if (g.boom) this.boom(px, py, g.boom, g.dmg, b.o, b.w, 1);
        else { if (g.flame) { who.burn = 120; who.burnBy = b.o; } const sp = Math.hypot(b.vx, b.vy) || 1; if (!g.flame && !who.safe) { who.vx += b.vx / sp * g.dmg * 1.6; who.vy += b.vy / sp * g.dmg; } this.hurt(who, g.dmg * (head && !g.flame ? 1.5 : 1), b.o, b.w, head && !g.flame); }
        if (this.phase !== 'play') return; continue;
      }
      if (h) {
        if (b.bn > 0) { b.bn--; const d = b.vx * h.nx + b.vy * h.ny; b.vx = (b.vx - 2 * d * h.nx) * .92; b.vy = (b.vy - 2 * d * h.ny) * .92; b.x = h.x + h.nx * 2; b.y = h.y + h.ny * 2; if (--b.life > 0) keep.push(b); continue; }
        if (g.boom) { this.ev.push(['h', b.key, r1(px), r1(py), 0]); this.boom(h.x + h.nx * 4, h.y + h.ny * 4, g.boom, g.dmg, b.o, b.w, 1); if (this.phase !== 'play') return; }
        continue;
      }
      b.x = x2; b.y = y2; if (--b.life > 0) keep.push(b);
    }
    this.bullets = keep;
  }
  aimable(b) { const o = this.players.get(b.o), out = []; for (const v of this.players.values()) if (v.alive && v.id !== b.o && (!o || this.enemy(o, v))) out.push(v); return out; }
  stepNades() {
    const keep = [];
    for (const n of this.nades) {
      if (!n.stuck) {
        n.vy += 900 * DT; const x2 = n.x + n.vx * DT, y2 = n.y + n.vy * DT; let h = RW.ray(this.map, n.x, n.y, x2, y2);
        if (!h && n.vy > 0) for (const p of this.map.plats) if (x2 > p[0] && x2 < p[1] && n.y <= p[2] && y2 > p[2]) h = { x: x2, y: p[2], nx: 0, ny: -1 };
        if (h) {
          n.x = h.x + h.nx * 5; n.y = h.y + h.ny * 5;
          if (n.k === 1) { n.stuck = 1; n.a = Math.atan2(h.nx, -h.ny); }
          else if (n.k === 2) n.fuse = 0;
          else { const d = n.vx * h.nx + n.vy * h.ny; n.vx = (n.vx - 1.5 * d * h.nx) * .72; n.vy = (n.vy - 1.5 * d * h.ny) * .72; if (Math.abs(d) > 90) this.ev.push(['b', r1(n.x), r1(n.y)]); }
        } else { n.x = x2; n.y = y2; }
        if (n.k !== 1) n.a += n.vx * DT * .03;
        if (this.map.hazards.some(z => n.y > z.y && n.x > z.x && n.x < z.x + z.w)) continue;
      } else if (n.arm > 0) { if (--n.arm === 0) this.ev.push(['m', r1(n.x), r1(n.y)]); }
      const o = this.players.get(n.o);
      if (n.k === 1 && n.stuck && !n.arm && n.fuse > 100) for (const v of this.players.values()) if (v.alive && o && this.enemy(o, v) && Math.hypot(v.x - n.x, v.y - n.y) < THROWS[1].sense) { n.fuse = 14; this.ev.push(['m', r1(n.x), r1(n.y)]); }
      if (n.k === 2) for (const v of this.players.values()) if (v.alive && v.id !== n.o && Math.hypot(v.x - n.x, v.y - n.y) < 32) n.fuse = 0;
      if (--n.fuse <= 0) {
        n.dead = true;
        if (n.k === 2) this.ignite(n); 
        this.boom(n.x, n.y, THROWS[n.k].boom, THROWS[n.k].dmg, n.o, 't' + n.k, n.k === 2 ? 2 : 0);
        if (this.phase !== 'play') return; continue;
      }
      keep.push(n);
    }
    // a pilot may own three mines at once; the oldest goes first
    const own = {}; for (let i = keep.length - 1; i >= 0; i--) if (keep[i].k === 1 && (own[keep[i].o] = (own[keep[i].o] || 0) + 1) > 3) keep.splice(i, 1);
    this.nades = keep;
    this.fires = this.fires.filter(f => --f.life > 0);
    if (this.tick % 12 === 0) for (const f of this.fires) for (const v of this.players.values()) if (v.alive && Math.abs(v.x - f.x) < 34 && v.y + 30 > f.y - 46 && v.y - 30 < f.y + 6) { v.burn = Math.max(v.burn, 60); v.burnBy = f.o; this.hurt(v, 5, f.o, 't2', 0); if (this.phase !== 'play') return; }
  }
  ignite(n) {
    for (let i = -2; i <= 2; i++) {
      const x = n.x + i * 44; if (!RW.sees(this.map, n.x, n.y - 14, x, n.y - 14)) continue;
      const f = RW.floorAt(this.map, x, n.y - 14, 260); if (f !== null) { const q = { id: this.seq++, x: Math.round(x), y: Math.round(f), o: n.o, life: 260 - Math.abs(i) * 25 }; this.fires.push(q); this.ev.push(['f', q.x, q.y, q.life]); }
    }
  }
  stepItems() {
    this.later = this.later.filter(l => { if (l[1] > this.tick) return true; this.spawnItem(l[0]); return false; });
    for (let i = this.picks.length - 1; i >= 0; i--) {
      const q = this.picks[i]; if (q.die && q.die < this.tick) { this.picks.splice(i, 1); this.picksDirty = true; continue; }
      for (const p of this.players.values()) if (p.alive && Math.abs(p.x - q.x) < 34 && Math.abs(p.y - q.y) < 46 && this.take(p, q, false)) { this.taken(p, q, i); break; }
    }
  }
  taken(p, q, i) { this.picks.splice(i, 1); this.picksDirty = true; this.ev.push(['p', p.id, q.k, q.s, r1(q.x), r1(q.y)]); if (q.i >= 0) this.later.push([q.i, this.tick + RESPAWN[q.k] * TICK]); }
  take(p, q, force) {
    switch (q.k) {
      case 'hp': if (p.hp >= 100) return false; p.hp = Math.min(100, p.hp + 50); p.burn = 0; return true;
      case 'ar': if (p.ar >= 100) return false; p.ar = Math.min(100, p.ar + 60); return true;
      case 'nade': if (p.t0 >= 5) return false; p.t0 = Math.min(5, p.t0 + 2); return true;
      case 'mine': if (p.t1 >= 4) return false; p.t1 = Math.min(4, p.t1 + 2); return true;
      case 'flask': if (p.t2 >= 4) return false; p.t2 = Math.min(4, p.t2 + 2); return true;
      case 'fuel': p.boost = 10 * TICK; return true;
      case 'rage': p.rage = 10 * TICK; return true;
      case 'w': {
        const g = WEAPONS[q.s];
        for (const s of [0, 1]) if (p['s' + s] === q.s) { if (p['r' + s] < 0 || p['r' + s] >= g.res * 1.5) return false; p['r' + s] = Math.min(Math.round(g.res * 1.5), p['r' + s] + (q.r === undefined ? g.mag * 2 : q.m + q.r)); return true; }
        if (p.s1 < 0) { RW.giveWeapon(p, 1, q.s, q.m, q.r); p.cur = 1; p.rel = 0; p.spin = 0; return true; }
        if (!force) return false;
        const c = p.cur, old = p['s' + c], m = p['m' + c], r = p['r' + c];
        RW.giveWeapon(p, c, q.s, q.m, q.r); p.rel = 0; p.spin = 0; p.cd = 12;
        if (old > 0) this.drop('w', old, p.x, p.y, m, r);
        return true;
      }
    }
    return false;
  }
  use(p, b) {
    const e = b & B.USE && !(p.usedPrev & B.USE); p.usedPrev = b; if (!e || !p.alive) return;
    for (let i = 0; i < this.picks.length; i++) { const q = this.picks[i]; if (q.k === 'w' && Math.abs(p.x - q.x) < 52 && Math.abs(p.y - q.y) < 56 && this.take(p, q, true)) { this.taken(p, q, i); return; } }
  }

  /* ----- bots ----- */
  think(p) {
    const ai = p.ai, m = this.map, sk = SKILL[this.opt.skill]; let b = 0;
    if (this.tick >= ai.next) {
      ai.next = this.tick + 10 + (p.id % 5);
      let best = null, bd = 1e9;
      for (const v of this.players.values()) if (v.alive && this.enemy(p, v)) {
        const d = Math.hypot(v.x - p.x, v.y - p.y), s = d < 820 && RW.sees(m, p.x, p.y - 8, v.x, v.y - 8), k = d + (s ? 0 : 900) + (v.id === ai.tgt ? -120 : 0); if (k < bd) { bd = k; best = v; ai.los = s; }
      }
      if (best && best.id !== ai.tgt) { ai.tgt = best.id; ai.seen = 0; }
      if (!best) ai.los = false;
      if (ai.los && !ai.seen) ai.seen = this.tick; if (!ai.los) ai.seen = 0;
      ai.err = (Math.random() + Math.random() - 1) * sk.err;
      if (Math.random() < .12) ai.str = -ai.str;
      if (Math.hypot(p.x - ai.lx, p.y - ai.ly) < 14) ai.stuck++; else ai.stuck = 0; ai.lx = p.x; ai.ly = p.y;
      if (!ai.path || ai.i >= ai.path.length || this.tick > ai.re || ai.stuck > 7) this.plan(p, best);
    }
    const t = this.players.get(ai.tgt), gun = WEAPONS[p['s' + p.cur]];
    let fight = false;
    if (t && t.alive && ai.los) {
      const dx = t.x - p.x, dy = t.y - 6 - (p.y - 8), d = Math.hypot(dx, dy), fly = gun.spd ? d / gun.spd * sk.lead : 0;
      let want = Math.atan2(dy + t.vy * fly - (gun.bounce ? d * .12 : 0), dx + t.vx * fly) + ai.err; if (gun.boom && !t.og) want += .02;
      const df = wrap(want - p.aim); p.aim = wrap(p.aim + clamp(df, -sk.turn, sk.turn));
      const reach = gun.flame ? 260 : gun.pel > 1 ? 420 : gun.beam || 1050; fight = d < reach + 80;
      if ((this.tick + p.id * 41) % 120 < 120 * sk.burst && this.tick - ai.seen > sk.react && Math.abs(df) < .16 && d < reach && !(gun.boom && d < 170)) b |= B.FIRE;
      if (d < 70 && !p.mcd) b |= B.MELEE;
      if (d > 190 && d < 620 && Math.random() < sk.nade && p.t0 + p.t2 > 0) { if (p.tt === 1) b |= B.NEXT; else { p.aim = wrap(Math.atan2(dy - d * .28, dx)); b |= B.THROW; } }
      if (p.s1 >= 0) { const o = WEAPONS[p['s' + (p.cur ^ 1)]], far = d > 480; if ((gun.pel > 1 || gun.flame) === far && (o.pel > 1 || o.flame) !== far && Math.random() < .03) b |= B.SWAP; }
    } else {
      const n = ai.path && ai.path[Math.min(ai.i + 2, ai.path.length - 1)];
      if (n) p.aim = wrap(p.aim + clamp(wrap(Math.atan2((n[1] - p.y) * .5, n[0] - p.x) - p.aim), -.08, .08));
      if (p['m' + p.cur] < gun.mag * .4 && !p.rel) b |= B.RELOAD;
      if (p.t1 > 0 && p.og && Math.random() < .0012) { if (p.tt !== 1) b |= B.NEXT; else b |= B.THROW; }
      if (p.s1 >= 0 && p.cur === 0 && p.s0 === 0 && Math.random() < .05) b |= B.SWAP;
    }
    if (p.s1 >= 0 && p.s0 === 0) for (const q of this.picks) if (q.k === 'w' && Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 50 && p.cur === 0) { b |= B.USE; break; }
    // follow the path; when fighting with a clear view, weave instead
    let w = ai.path && ai.path[ai.i];
    while (w && Math.hypot(w[0] - p.x, w[1] - p.y) < 34) w = ai.path[++ai.i];
    if (p.og && p.fuel < 12) ai.rest = 1; if (p.fuel > 70 || (fight && p.fuel > 45)) ai.rest = 0;
    if (w && !(fight && ai.keep)) {
      const dx = w[0] - p.x, dy = w[1] - p.y;
      if (dx > 9) b |= B.R; else if (dx < -9) b |= B.L;
      if (dy < -16 && !(ai.rest && p.og) && (p.vy > -200 || dy < -80)) b |= B.UP;
      if (!p.og && p.vy > 120 && dy < 50) b |= B.UP;
      if (dy > 26 && p.og) b |= B.DOWN;
      if (ai.stuck > 4) b |= Math.random() < .5 ? B.UP : B.DOWN;
    } else if (fight) {
      b |= ai.str > 0 ? B.R : B.L;
      if (!ai.rest && ((this.tick + p.id * 37) % 150 < 55 || (!p.og && p.vy > 140))) b |= B.UP;
      const ex = p.x + ai.str * 90; if (RW.floorAt(m, clamp(ex, 30, m.W - 30), p.y, 500) === null) ai.str = -ai.str;
      if (this.opt.skill && Math.random() < .004 * this.opt.skill) b |= B.DASH;
    }
    // never sink into a hazard
    for (const z of m.hazards) if (p.x > z.x - 40 && p.x < z.x + z.w + 40 && z.y - p.y < 230 && p.vy > -60) { const f = RW.floorAt(m, p.x, p.y, 400); if (f === null || f > z.y - 4) b = (b | B.UP) & ~B.DOWN; }
    return b;
  }
  plan(p, foe) {
    const ai = p.ai, val = q => {
      const d = Math.hypot(q.x - p.x, q.y - p.y); let v = 0;
      if (q.k === 'hp') v = p.hp < 100 ? (100 - p.hp) * 22 : 0; else if (q.k === 'ar') v = p.ar < 60 ? 900 : 0;
      else if (q.k === 'w') v = p.s1 < 0 ? 1900 : p.s0 === 0 ? 700 : 0; else if (q.k === 'rage') v = 1300; else if (q.k === 'nade') v = p.t0 < 2 ? 500 : 0; else v = 300;
      return v - d;
    };
    let goal = null, bv = foe ? -100 : -1e9; ai.keep = false;
    for (const q of this.picks) { const v = val(q); if (v > bv) { bv = v; goal = q; } }
    if (!goal && foe) { goal = foe; const d = Math.hypot(foe.x - p.x, foe.y - p.y); ai.keep = ai.los && d < 620; }
    if (!goal || ai.stuck > 7) { const s = this.map.spawns; goal = { x: s[Math.floor(Math.random() * s.length)][0], y: s[Math.floor(Math.random() * s.length)][1] }; ai.stuck = 0; }
    ai.path = RW.findPath(this.map, p.x, p.y, goal.x, goal.y); ai.i = 0; ai.re = this.tick + 70 + Math.floor(Math.random() * 40);
  }

  /* ----- what the browsers are told ----- */
  snapshot() {
    if (this.phase === 'lobby') { this.ev.length = 0; return; }
    const ps = [];
    for (const p of this.players.values()) ps.push([p.id, r1(p.x), r1(p.y), Math.round(p.vx), Math.round(p.vy), r3(p.aim), Math.max(0, Math.ceil(p.hp)), Math.ceil(p.ar),
      (p.alive ? 1 : 0) | (p.og ? 2 : 0) | (p.cr ? 4 : 0) | (p.jd > 17 && !p.dash ? 8 : 0) | (p.glide ? 16 : 0) | (p.dash ? 32 : 0) | (p.burn ? 64 : 0) | (p.rage ? 128 : 0) | (p.safe ? 256 : 0) | (p.rel ? 512 : 0) | (p.spin > 4 ? 1024 : 0) | (p.boost ? 2048 : 0), p['s' + p.cur]]);
    const msg = { t: 's', k: this.tick, p: ps, n: this.nades.map(n => [n.id, n.k, r1(n.x), r1(n.y), r3(n.a), n.o, n.k === 1 && n.stuck && !n.arm ? 1 : 0]), e: this.ev, c: [this.clock, this.count, this.score[0], this.score[1]] };
    if (this.picksDirty) { msg.i = this.picks.map(q => [q.id, q.k, q.s, q.x, q.y]); this.picksDirty = false; }
    for (const p of this.players.values()) if (!p.bot) this.send(p.id, { ...msg, a: p.ack, w: p.alive ? 0 : p.wait, me: PF.map(k => Math.round(p[k] * 1000) / 1000) });
    this.ev = [];
    if (this.boardDirty) { this.boardDirty = false; this.roster(); }
  }
}
// Homing shots turn towards the nearest target ahead of them
RW.steer = function (b, rate, targets) {
  let best = null, bd = 520; const a = Math.atan2(b.vy, b.vx);
  for (const v of targets) { const dx = v.x - b.x, dy = v.y - 6 - b.y, d = Math.hypot(dx, dy); if (d < bd && Math.abs(wrap(Math.atan2(dy, dx) - a)) < 1.3) { bd = d; best = Math.atan2(dy, dx); } }
  if (best !== null) { const s = Math.hypot(b.vx, b.vy), n = a + clamp(wrap(best - a), -rate * DT, rate * DT); b.vx = Math.cos(n) * s; b.vy = Math.sin(n) * s; }
};
RW.Room = Room;
if (typeof module !== 'undefined' && module.exports) module.exports = RW;
})(typeof globalThis !== 'undefined' ? globalThis : this);
