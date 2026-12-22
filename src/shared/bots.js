// Computer soldiers: they walk a beat, notice you by sight and sound, call out, chase, shoot in bursts and go looking when they lose you.
import { B, WEAPONS, WID, WKEYS, eye } from './player.js';
const wrap = a => { while (a > Math.PI) a -= 6.28318; while (a < -Math.PI) a += 6.28318; return a; };
export const SKILL = [{ react: 46, err: .062, turn: .075, dmg: .34, range: 58 }, { react: 30, err: .042, turn: .1, dmg: .5, range: 70 }, { react: 17, err: .026, turn: .14, dmg: .75, range: 85 }];

export class Brain {
  constructor(room, p, job = {}) { this.r = room; this.p = p; this.job = job; this.mode = 'calm'; this.see = 0; this.tgt = 0; this.last = null; this.path = null; this.pi = 0; this.wait = 0; this.k = Math.floor(Math.random() * 60); this.lost = 999; this.fight = 0; this.burst = 0; this.gap = 0; this.sd = 1; this.st = 0; this.ey = 0; this.ep = 0; this.wp = 0; this.stuck = 0; this.nade = room.o.mode === 'mission' ? (Math.random() < .35 ? 1 : 0) : 1; this.look = p.yaw; this.duck = 0; this.want = 0; this.vis = false; }
  rnd(a, b) { return a + Math.random() * (b - a); }
  goto(x, z) { if (this.want && Math.hypot(this.want[0] - x, this.want[1] - z) < 2 && this.path) return; this.want = [x, z]; this.r.ask(this); }
  hear(x, y, z, loud) { if (this.mode === 'fight' && this.vis) return; const d = Math.hypot(x - this.p.x, z - this.p.z), e = Math.min(9, d * .12); const l = { x: x + this.rnd(-e, e), y, z: z + this.rnd(-e, e) }; if (this.mode === 'calm') { this.mode = 'alert'; this.alert = 0; this.wait = loud ? 12 : 45; } if (this.mode === 'alert') { this.last = l; this.alert = 0; if (!this.job.post || loud > 1) this.goto(l.x, l.z); this.look = Math.atan2(this.p.x - x, this.p.z - z); } }
  spot(t) { const p = this.p; if (this.mode !== 'fight') { this.fight = 0; this.r.ev({ e: 'spot', id: p.id }); this.gap = this.r.skill.react * this.rnd(.7, 1.4); this.ey = this.rnd(-1, 1) * 3; this.ep = this.rnd(-1, 1) * 2; } this.mode = 'fight'; this.tgt = t.id; this.last = { x: t.x, y: t.y, z: t.z }; this.lost = 0; for (const o of this.r.players.values()) if (o.brain && o !== p && o.alive && o.team === p.team && o.team && o.brain.mode !== 'fight' && Math.hypot(o.x - p.x, o.z - p.z) < 32) o.brain.hear(t.x, t.y, t.z, 2); }
  sense() {
    const p = this.p, r = this.r, R = r.skill.range * (this.mode === 'calm' ? .72 : 1), ex = p.x, ey = eye(p), ez = p.z; let best = null, bs = 0; this.vis = false;
    for (const t of r.players.values()) {
      if (!t.alive || t === p || (p.team && t.team === p.team) || t.safe > 0) continue; const dx = t.x - ex, dz = t.z - ez, d = Math.hypot(dx, dz, t.y - p.y); if (d > R) continue; const a = Math.abs(wrap(Math.atan2(-dx, -dz) - p.yaw)); if (a > (this.mode === 'calm' ? 1.05 : 1.6) && d > 2.2) continue;
      const te = eye(t); if (!r.world.sees(ex, ey, ez, t.x, te - .12, t.z) && !r.world.sees(ex, ey, ez, t.x, t.y + .7, t.z)) continue;
      const mv = Math.hypot(t.vx, t.vz), v = (1.25 - d / R) * (1 - .5 * t.cr) * (.65 + Math.min(1, mv / 5) * .6) * (a < .5 ? 1.3 : .8) * (this.mode === 'calm' ? 1 : 2.6) * (d < 8 ? 3 : 1); if (v > bs) { bs = v; best = t; }
    }
    if (best) { this.see += bs * .16; if (this.see >= 1 || this.mode === 'fight') { this.see = 1; this.spot(best); this.vis = true; } else if (this.see > .35 && this.mode === 'calm') this.look = Math.atan2(p.x - best.x, p.z - best.z), this.wait = 40; } else this.see = Math.max(0, this.see - .03);
  }
  follow(sprint) { // walk along the current path, returns buttons
    const p = this.p, P = this.path; if (!P || this.pi >= P.length) return 0; const [x, z] = P[this.pi], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < .55) { this.pi++; this.stuck = 0; return this.pi < P.length ? this.follow(sprint) : 0; }
    if (++this.stuck > 90 + d * 25) { this.stuck = 0; this.path = null; this.want = 0; return B.JUMP; } this.mx = Math.atan2(-dx, -dz); return this.toward(this.mx) | (sprint ? B.SPRINT : 0) | (this.stuck > 70 && this.stuck % 40 === 0 ? B.JUMP : 0);
  }
  toward(a) { const d = wrap(a - this.p.yaw); let b = 0; if (Math.abs(d) < 1.18) b |= B.F; if (Math.abs(d) > 1.96) b |= B.B; if (d > .39 && d < 2.75) b |= B.L; if (d < -.39 && d > -2.75) b |= B.R; return b; }
  think() {
    const p = this.p, r = this.r, S = r.skill, W = WEAPONS[p.wep], ws = p.ws[p.wep]; this.k++; if (this.k % 7 === 0) this.sense(); let b = 0, yaw = this.look, pit = 0, w = -1, turn = S.turn * .55; this.lost++;
    if (this.mode === 'fight') {
      const t = r.players.get(this.tgt); if (!t || !t.alive) { this.mode = 'alert'; this.alert = 0; this.last = null; this.tgt = 0; this.path = null; this.want = 0; return this.out(0, yaw, 0, -1, turn); }
      this.fight++; turn = S.turn; const T = this.lost < 45 ? t : this.last, dx = T.x - p.x, dz = T.z - p.z, d = Math.hypot(dx, dz); if (this.lost < 45) this.last = { x: t.x, y: t.y, z: t.z };
      if (this.lost > 45 && this.lost % 20 === 0 && Math.random() < .5 && this.nade && this.lost < 260 && d > 9 && d < 27 && r.time - (r.lastNade || 0) > 200) { this.nade--; r.lastNade = r.time; r.toss(p, this.last, 'grenade'); this.gap = 50; }
      if (this.lost > 420) { this.mode = 'alert'; this.alert = 0; this.path = null; this.want = 0; }
      this.ey *= .975; this.ep *= .975; if (this.k % 22 === 0) { const e = 1 + Math.hypot(t.vx, t.vz) * .16; this.ey += this.rnd(-1, 1) * e; this.ep += this.rnd(-1, 1) * .7 * e; }
      yaw = Math.atan2(-dx, -dz) + this.ey * S.err * (d < 6 ? 1.6 : 1); pit = Math.atan2(T.y + 1.12 - .45 * (t.cr || 0) - eye(p), d) + this.ep * S.err * .6; this.look = yaw;
      if (--this.st < 0) { this.st = this.rnd(35, 110); this.sd = Math.random() < .5 ? -1 : Math.random() < .3 ? 0 : 1; this.duck = Math.random() < (this.job.post ? .5 : .28) && d > 9 ? 1 : 0; }
      if (this.vis || this.lost < 20) { const far = W.pel ? 11 : W.cls === 3 ? 22 : W.scope ? 95 : 42; if (!this.job.post) { if (d > far) { if (this.k % 40 === 0) this.goto(t.x, t.z); b |= this.follow(d > far * 1.6 && !W.scope); } else { if (this.sd && !this.duck) b |= this.sd > 0 ? B.R : B.L; if (d < 5) b |= B.B; this.path = null; this.want = 0; } }
        if (this.duck) b |= B.CROUCH; else if (d > 14) b |= B.AIM; if (W.scope) b |= B.AIM;
        if (this.gap > 0) this.gap--; else if (Math.abs(wrap(yaw - p.yaw)) < .13 && this.vis && ws && ws.m > 0) { if (W.semi) { b |= this.k % 3 ? B.FIRE : 0; if (p.cd === W.rate - 1 || p.cd > W.rate - 3) this.gap = W.scope ? this.rnd(50, 110) : this.rnd(6, 22); } else { b |= B.FIRE; if (++this.burst > this.max) { this.burst = 0; this.max = W.rate * this.rnd(2.5, d < 12 ? 13 : 7); this.gap = this.rnd(14, 48) * (d > 30 ? 1.5 : 1); } } }
      } else if (!this.job.post || this.lost > 260) { if (this.k % 30 === 0) this.goto(this.last.x, this.last.z); const f = this.follow(d > 14); b |= f; if (f && d > 6) { yaw = this.mx; pit = 0; } if (d < 3 && this.lost > 60) { this.mode = 'alert'; this.alert = 0; } }
    } else if (this.mode === 'alert') {
      this.alert++; if (this.wait > 0) this.wait--; else { const f = this.follow(this.last && this.alert < 200 && Math.hypot(this.last.x - p.x, this.last.z - p.z) > 20); b |= f; if (f) this.look = yaw = this.mx; else if (this.job.post && !this.last) { b |= this.home(); } else { this.wait = this.rnd(50, 130); this.look = p.yaw + this.rnd(-2, 2); yaw = this.look; if (!this.job.post || this.alert > 500) { const c = this.last || p; this.goto(c.x + this.rnd(-14, 14), c.z + this.rnd(-14, 14)); } } }
      if (this.alert > (r.alarm ? 2600 : 1300)) { this.mode = 'calm'; this.path = null; this.want = 0; this.last = null; }
    } else if (r.o.mode !== 'mission') { b |= this.roam(); if (b) yaw = this.look = this.mx; }
    else if (this.job.post) { const h = this.home(); b |= h; if (!h && --this.wait < 0) { this.wait = this.rnd(120, 320); this.look = this.job.post[2] + this.rnd(-.85, .85); } if (h) this.look = this.mx; yaw = this.look; }
    else if (this.job.path) { if (this.wait > 0) { this.wait--; yaw = this.look; } else { const f = this.follow(false); if (f) { b |= f; yaw = this.look = this.mx; this.stroll = 1; } else if (!this.want || !this.path) { const c = this.job.path[this.wp % this.job.path.length]; this.goto(c[0] + this.rnd(-.8, .8), c[1] + this.rnd(-.8, .8)); } else { this.wp++; this.path = null; this.want = 0; this.wait = Math.random() < .4 ? this.rnd(80, 260) : 4; if (this.wait > 60) this.look = p.yaw + this.rnd(-1.4, 1.4); } } }
    if (ws && W.mag && ws.m === 0 || (this.mode !== 'fight' && ws && W.mag && ws.m < W.mag * .5)) { b |= B.RELOAD; if (ws && ws.r === 0) ws.r = W.mag; } if (this.mode === 'calm' && r.o.mode === 'mission') this.slow = 1; else this.slow = 0; if (!ws || (!ws.m && !ws.r)) w = WID.pistol;
    return this.out(b, yaw, pit, w, turn);
  }
  home() { const [x, z] = this.job.post, p = this.p; if (this.job.post[3] || Math.hypot(p.x - x, p.z - z) < 1.6) return 0; if (this.k % 60 === 0) this.goto(x, z); return this.follow(false); }
  roam() { const f = this.follow(true); if (f) return f; if (this.path === null || this.pi >= (this.path?.length || 0)) { if (this.k % 20) return 0; const r = this.r, p = this.p, L = []; for (const i of r.items) if (i.on && i.y - r.world.terrain(i.x, i.z) < 1.2) { const d = Math.hypot(i.x - p.x, i.z - p.z); if (d < 45 && (i.k === 'med' ? p.hp < 70 : i.k === 'armor' ? p.ar < 40 : Math.random() < .4)) L.push(i); } if (L.length) { const i = L[Math.floor(Math.random() * L.length)]; this.goto(i.x, i.z); } else { const E = [...r.players.values()].filter(o => o.alive && o !== p && (!p.team || o.team !== p.team)); const e = E[Math.floor(Math.random() * E.length)]; if (e && Math.random() < .65) this.goto(e.x + this.rnd(-22, 22), e.z + this.rnd(-22, 22)); else { const s = r.map.spawns[Math.floor(Math.random() * r.map.spawns.length)]; this.goto(s[0], s[1]); } } } return 0; }
  out(b, yaw, pit, w, turn) { const p = this.p, dy = wrap(yaw - p.yaw), dp = pit - p.pitch, lim = turn * (this.mode === 'fight' ? 1 : .5); return { s: ++p.seq, b: b | (this.slow ? B.WALK : 0), y: p.yaw + Math.max(-lim, Math.min(lim, dy * .22)), p: p.pitch + Math.max(-.06, Math.min(.06, dp * .22)), w }; }
}
Brain.prototype.max = 30;
export const botGun = (rnd = Math.random()) => rnd < .5 ? 'ak' : rnd < .72 ? 'smg' : rnd < .86 ? 'shotgun' : 'm4';
