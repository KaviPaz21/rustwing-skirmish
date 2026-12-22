// One player's movement and weapon handling. The host and the player's own browser run this same code, so what you press shows at once.
import { STAND, CROUCH, RAD, hash2 } from './world.js';
export const TICK = 60, DT = 1 / TICK;
export const B = { F: 1, B: 2, L: 4, R: 8, JUMP: 16, CROUCH: 32, SPRINT: 64, FIRE: 128, AIM: 256, RELOAD: 512, USE: 1024, LEANL: 2048, LEANR: 4096, HEAL: 8192, WALK: 16384 };

// rate: ticks between shots, sp: hip spread, as: aimed spread, kick: view kick, far: distance where damage starts to drop
export const WEAPONS = {
  knife: { n: 'Combat knife', cls: 1, melee: 1, dmg: 60, rate: 32, range: 2.1, speed: 1.06 },
  pistol: { n: 'P9 pistol', cls: 2, dmg: 27, rate: 9, semi: 1, mag: 12, res: 48, rl: 92, sp: .016, as: .005, kick: .016, far: 28, zoom: 1.25, model: 'service_pistol', snd: 'pistol', rs: 'reload_pistol' },
  smg: { n: 'KM-9 submachine gun', cls: 3, dmg: 19, rate: 5, mag: 30, res: 120, rl: 115, sp: .026, as: .011, kick: .009, far: 26, zoom: 1.3, model: 'g_smg', snd: 'smg', rs: 'reload_smg' },
  shotgun: { n: 'Pump 12 shotgun', cls: 4, dmg: 13, pel: 9, rate: 54, semi: 1, mag: 7, res: 28, shell: 34, rl: 30, sp: .045, as: .034, kick: .05, far: 13, zoom: 1.2, model: 'g_shotgun', snd: 'shotgun', rs: 'shell' },
  ak: { n: 'AR-74 rifle', cls: 5, dmg: 34, rate: 6, mag: 30, res: 120, rl: 138, sp: .024, as: .0052, kick: .014, far: 60, zoom: 1.45, model: 'g_ak', snd: 'ak', rs: 'reload_rifle' },
  m4: { n: 'C-15 carbine', cls: 5, dmg: 28, rate: 5, mag: 30, res: 120, rl: 126, sp: .02, as: .0042, kick: .0105, far: 65, zoom: 1.5, model: 'g_m4', snd: 'm4', rs: 'reload_rifle' },
  sniper: { n: 'Longbolt sniper rifle', cls: 6, dmg: 98, rate: 78, semi: 1, bolt: 1, mag: 5, res: 25, rl: 168, sp: .055, as: .0004, kick: .055, far: 400, zoom: 6, scope: 1, model: 'bolt_action_rifle_7_62', snd: 'sniper', rs: 'bolt', speed: .92 },
  grenade: { n: 'Grenade', cls: 7, throw: 1, rate: 48, max: 4 }, mine: { n: 'Proximity mine', cls: 8, throw: 1, rate: 52, max: 3 },
};
export const WKEYS = Object.keys(WEAPONS), WID = Object.fromEntries(WKEYS.map((k, i) => [k, i]));

export function newBody(id) { return { id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, gr: 1, lad: 0, cr: 0, lean: 0, st: 1, aim: 0, bloom: 0, wep: 'pistol', prev: 'knife', ws: {}, cd: 0, rl: 0, sw: 0, trig: 0, heal: 0, seq: 0, jl: 0, walk: 0, ground: 'dirt', spr: 0 }; }
export const SYNC = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'gr', 'lad', 'cr', 'lean', 'st', 'aim', 'bloom', 'wep', 'prev', 'cd', 'rl', 'sw', 'trig', 'heal', 'jl'];
export function give(p, k, mags = 2) { const w = WEAPONS[k]; if (w.melee) { p.ws[k] = { m: 1, r: 0 }; return true; } const s = p.ws[k]; if (w.throw) { if (s && s.m >= w.max) return false; p.ws[k] = { m: Math.min(w.max, (s ? s.m : 0) + mags), r: 0 }; return true; } if (!s) { p.ws[k] = { m: w.mag, r: w.mag * mags }; return true; } if (s.r >= w.res) return false; s.r = Math.min(w.res, s.r + w.mag * mags); return true; }
export const eye = p => p.y + 1.64 - .62 * p.cr;
export const tall = p => STAND + (CROUCH - STAND) * p.cr;
export function muzzle(p) { const s = p.lean * .42; return [p.x + Math.cos(p.yaw) * s, eye(p) - Math.abs(p.lean) * .06, p.z - Math.sin(p.yaw) * s]; }
export const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
// every pellet's direction comes from the input number, so both sides agree
export function shotDir(p, i) { const w = WEAPONS[p.wep], mv = Math.min(1, Math.hypot(p.vx, p.vz) / 5), s = (w.sp + (w.as - w.sp) * p.aim) * (1 + mv * (p.aim > .8 ? .8 : 1) + (p.gr ? 0 : 1.6) - p.cr * .28) + p.bloom * (w.pel ? 0 : .02) * (1 - p.aim * .55), a = hash2(p.seq, i, p.id) * 6.2832, r = Math.sqrt(hash2(p.seq, i, p.id + 99)) * s, d = dirOf(p.yaw, p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), u = Math.cos(a) * r, v = Math.sin(a) * r, sp = Math.sin(p.pitch), cp = Math.cos(p.pitch); const x = d[0] + cy * u + sy * sp * v, y = d[1] + cp * v, z = d[2] - sy * u + cy * sp * v, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }

const near0 = (v, t, k) => v + (t - v) * k;
export function step(w, p, inp, acts) {
  const b = inp.b; p.seq = inp.s; p.yaw = inp.y; p.pitch = inp.p; const W = WEAPONS[p.wep], can = p.cd <= 0 && p.sw <= 0;
  // ---- weapons
  if (p.cd > 0) p.cd--; p.bloom *= .93; if (p.bloom < .01) p.bloom = 0;
  if (inp.w >= 0 && inp.w < WKEYS.length) { const k = WKEYS[inp.w]; if (k !== p.wep && p.ws[k] && (!WEAPONS[k].throw || p.ws[k].m > 0)) { if (!WEAPONS[p.wep].throw) p.prev = p.wep; p.wep = k; p.sw = 26; p.rl = 0; p.aim = 0; p.heal = 0; acts?.push({ k: 'switch' }); } }
  if (p.sw > 0) p.sw--; const s = p.ws[p.wep] || { m: 0, r: 0 }, fire = b & B.FIRE, press = fire && !p.trig; p.trig = fire ? 1 : 0;
  if (b & B.HEAL && p.meds > 0 && p.hp < 100 && !p.heal && p.sw <= 0) { p.heal = 95; p.rl = 0; acts?.push({ k: 'heal0' }); } if (p.heal > 0) { p.heal--; if (p.heal === 0) acts?.push({ k: 'heal' }); }
  if (p.rl > 0) { p.rl--; if (p.rl === 0 && s.r > 0) { if (W.shell) { s.m++; s.r--; if (s.m < W.mag && s.r > 0 && !fire) { p.rl = W.shell; acts?.push({ k: 'shell' }); } else acts?.push({ k: 'rack' }); } else { const n = Math.min(W.mag - s.m, s.r); s.m += n; s.r -= n; } } else if (W.shell && press && s.m > 0) p.rl = 0; }
  const wantR = b & B.RELOAD || (press && s.m === 0); if (W.mag && wantR && p.rl === 0 && s.m < W.mag && s.r > 0 && p.cd <= 0 && p.sw <= 0 && !p.heal) { p.rl = W.shell ? W.shell : W.rl; acts?.push({ k: 'reload' }); }
  if (can && !p.heal && p.rl === 0 && fire && !p.spr && !p.lad) {
    if (W.melee) { if (press) { p.cd = W.rate; acts?.push({ k: 'melee' }); } }
    else if (W.throw) { if (press && s.m > 0) { s.m--; p.cd = W.rate; acts?.push({ k: 'throw', w: p.wep }); if (!s.m) { p.wep = p.ws[p.prev] ? p.prev : 'knife'; p.sw = 40; } } }
    else if ((!W.semi || press) && s.m > 0) { s.m--; p.cd = W.rate; acts?.push({ k: 'fire', w: p.wep }); p.bloom = Math.min(1.6, p.bloom + (W.semi ? .5 : .24)); } else if (press) acts?.push({ k: 'dry' });
  }
  // ---- stance
  const wantAim = b & B.AIM && W.zoom && p.rl === 0 && p.sw <= 0 && !p.heal && !(b & B.SPRINT && b & B.F); p.aim = near0(p.aim, wantAim ? 1 : 0, wantAim ? .16 : .24); if (p.aim < .01) p.aim = 0; if (p.aim > .99) p.aim = 1;
  let cr = b & B.CROUCH && !p.lad ? 1 : 0; if (!cr && p.cr > .05 && w.ceiling(p.x, p.z, p.y) < p.y + STAND + .05) cr = 1; p.cr += Math.max(-.09, Math.min(.09, cr - p.cr));
  let ln = (b & B.LEANR ? 1 : 0) - (b & B.LEANL ? 1 : 0); if (ln) { const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), h = w.ray(p.x, eye(p), p.z, cy * ln, 0, -sy * ln, .7); if (h) ln *= Math.max(0, (h.t - .22) / .48); } p.lean += Math.max(-.08, Math.min(.08, ln - p.lean));
  // ---- walking
  let f = (b & B.F ? 1 : 0) - (b & B.B ? 1 : 0), r = (b & B.R ? 1 : 0) - (b & B.L ? 1 : 0); const l = Math.hypot(f, r) || 1, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); const spr = b & B.SPRINT && f > 0 && p.cr < .3 && p.st > .02 && !p.aim && !p.heal && p.rl === 0; p.spr = spr && p.gr ? 1 : 0; p.st = spr && p.gr ? Math.max(0, p.st - DT / 9) : Math.min(1, p.st + DT / (b & B.SPRINT ? 1e9 : 6));
  const v = (spr ? 6.4 : 4.3) * (1 - .52 * p.cr) * (1 - .42 * p.aim) * (W.speed || 1) * (p.heal ? .55 : 1) * (f < 0 ? .8 : 1) * (b & B.WALK ? .4 : 1), tx = (-sy * f + cy * r) / l * v, tz = (-cy * f - sy * r) / l * v;
  let L = null; for (const q of w.ladders) if (Math.hypot(p.x - q.x, p.z - q.z) < .62 && p.y > q.y0 - .2 && p.y < q.y1 + .35) { L = q; break; }
  if (L) { const fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw), facing = -sy * fx - cy * fz; const climb = f * (Math.abs(facing) > .25 ? Math.sign(facing) : 0); const on = p.lad || (climb > 0 && p.y < L.y1 - .05) || (!p.gr && p.vy <= .1); if (on && !(p.lad && b & B.JUMP && !p.jl)) {
    if (p.y >= L.y1 - .02 && climb > 0) { p.vx = fx * 2.6; p.vz = fz * 2.6; p.vy = 1.2; p.lad = 0; } else if (climb < 0 && p.gr && p.y < L.y0 + 1) p.lad = 0; else { p.lad = 1; p.vy = climb * 2.7; p.vx = (L.x - p.x) * 6; p.vz = (L.z - p.z) * 6; p.x += p.vx * DT; p.z += p.vz * DT; p.y = Math.min(L.y1 + .02, p.y + p.vy * DT); const g = w.ground(p.x, p.z, p.y); p.gr = p.y <= g + .02 ? 1 : 0; if (p.gr) p.y = g; p.jl = b & B.JUMP ? 1 : 0; return; } } else p.lad = 0; } else p.lad = 0;
  const k = p.gr ? (l > 0 && (f || r) ? .17 : .22) : .022; p.vx = near0(p.vx, tx, k); p.vz = near0(p.vz, tz, k);
  if (b & B.JUMP && !p.jl && p.gr && p.cr < .5) { p.vy = 5; p.gr = 0; p.st = Math.max(0, p.st - .06); acts?.push({ k: 'jump' }); } p.jl = b & B.JUMP ? 1 : 0; if (!p.gr) p.vy -= 14.5 * DT; const was = p.vy;
  p.x += p.vx * DT; p.z += p.vz * DT; const ox = p.x, oz = p.z; if (w.push(p, tall(p), RAD)) { const nx = p.x - ox, nz = p.z - oz, n = Math.hypot(nx, nz); if (n > 1e-5) { const d = (p.vx * nx + p.vz * nz) / n; if (d < 0) { p.vx -= d * nx / n; p.vz -= d * nz / n; } } }
  const E = w.o - 8, bx = Math.max(-E, Math.min(E, p.x)), bz = Math.max(-E, Math.min(E, p.z)); p.x = bx; p.z = bz;
  p.y += p.vy * DT; const g = w.ground(p.x, p.z, p.y); p.ground = w.gm;
  if (p.y <= g + (p.gr && p.vy <= 0 ? .36 : 0) && p.vy <= .01) { if (!p.gr && was < -3) acts?.push({ k: 'land', v: -was }); p.y = p.gr && g < p.y ? Math.max(g, p.y - .09) : p.gr ? Math.min(g, p.y + .11) : g; if (p.y < g - .5) p.y = g; p.vy = 0; p.gr = 1; } else p.gr = 0;
  if (w.gc === null && p.gr) { const [gx, gz, m] = w.slope(p.x, p.z); if (m > 1.05) { const q = Math.min(1, (m - 1.05) * 3) * .9; p.vx -= gx / m * q; p.vz -= gz / m * q; } }
  if (p.vy > 0) { const c = w.ceiling(p.x, p.z, p.y); if (p.y + tall(p) > c - .02) { p.y = c - tall(p) - .02; p.vy = 0; } }
}
