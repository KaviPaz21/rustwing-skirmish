// One player's movement and weapon handling. The host and the player's own browser run this same code, so what you press shows at once.
import { STAND, CROUCH, RAD, STEP, hash2 } from './world.js';
export const TICK = 60, DT = 1 / TICK;
export const B = { F: 1, B: 2, L: 4, R: 8, JUMP: 16, CROUCH: 32, SPRINT: 64, FIRE: 128, AIM: 256, RELOAD: 512, USE: 1024, LEANL: 2048, LEANR: 4096, HEAL: 8192, WALK: 16384, PRONE: 32768, MELEE: 65536, LETHAL: 131072, TACT: 262144 };

// rate: ticks between shots, sp: hip spread, as: aimed spread, kick: view kick, far: distance where damage starts to drop
export const WEAPONS = {
  knife: { n: 'Combat knife', cls: 1, melee: 1, dmg: 60, rate: 32, range: 2.1, speed: 1.06 },
  pistol: { n: 'P9 pistol', cls: 2, dmg: 34, rate: 8, semi: 1, mag: 15, res: 60, rl: 84, sp: .014, as: .004, kick: .015, far: 32, zoom: 1.25 },
  colt: { n: '.45 service pistol', cls: 2, dmg: 48, rate: 10, semi: 1, mag: 8, res: 48, rl: 84, sp: .015, as: .004, kick: .024, far: 30, zoom: 1.25 },
  magnum: { n: '.357 magnum', cls: 2, dmg: 84, rate: 20, semi: 1, mag: 6, res: 36, rl: 142, sp: .018, as: .003, kick: .055, far: 48, zoom: 1.35 },
  smg: { n: 'KM-9 submachine gun', cls: 3, dmg: 27, rate: 4, mag: 32, res: 160, rl: 108, sp: .021, as: .008, kick: .0085, far: 45, zoom: 1.3 },
  pdw: { n: 'Viper bullpup', cls: 3, dmg: 25, rate: 4, mag: 45, res: 180, rl: 124, sp: .018, as: .0075, kick: .007, far: 38, zoom: 1.35 },
  shotgun: { n: 'Pump 12 shotgun', cls: 4, dmg: 19, pel: 9, rate: 50, semi: 1, mag: 7, res: 35, shell: 32, rl: 30, sp: .04, as: .029, kick: .06, far: 15, zoom: 1.2 },
  sawn: { n: 'Sawn-off double barrel', cls: 4, dmg: 20, pel: 12, rate: 13, semi: 1, mag: 2, res: 30, rl: 118, sp: .06, as: .048, kick: .085, far: 10, zoom: 1.15 },
  ak: { n: 'AK rifle', cls: 5, dmg: 42, rate: 6, mag: 30, res: 150, rl: 132, sp: .021, as: .0045, kick: .015, far: 75, zoom: 1.45 },
  m4: { n: 'C-15 carbine', cls: 5, dmg: 35, rate: 5, mag: 30, res: 150, rl: 118, sp: .018, as: .0034, kick: .0105, far: 80, zoom: 1.5 },
  lever: { n: 'Lever-action .45-70', cls: 5, dmg: 96, rate: 42, semi: 1, bolt: 1, mag: 8, res: 48, shell: 28, rl: 28, sp: .028, as: .0018, kick: .05, far: 110, zoom: 1.6 },
  dmr: { n: 'C-15 marksman rifle', cls: 6, dmg: 68, rate: 11, semi: 1, mag: 20, res: 100, rl: 124, sp: .035, as: .0008, kick: .027, far: 200, zoom: 4, scope: 1, speed: .97 },
  sniper: { n: 'Longbolt sniper rifle', cls: 6, dmg: 170, rate: 70, semi: 1, bolt: 1, mag: 5, res: 30, rl: 160, sp: .05, as: .0003, kick: .06, far: 400, zoom: 6, scope: 1, speed: .94 },
  heavy: { n: 'Anvil .50 rifle', cls: 6, dmg: 300, rate: 46, semi: 1, mag: 5, res: 20, rl: 190, sp: .075, as: .0003, kick: .1, far: 900, zoom: 6, scope: 1, speed: .86, pierce: 1 },
  rpg: { n: 'Rocket launcher', cls: 6, dmg: 0, rocket: 1, rate: 60, semi: 1, mag: 1, res: 4, rl: 170, sp: .02, as: .003, kick: .07, far: 900, zoom: 1.4, speed: .86 },
  grenade: { n: 'Frag grenade', cls: 7, throw: 1, rate: 44, max: 4 }, smoke: { n: 'Smoke grenade', cls: 7, throw: 1, rate: 44, max: 3 }, flash: { n: 'Flashbang', cls: 7, throw: 1, rate: 44, max: 3 }, mine: { n: 'Proximity mine', cls: 8, throw: 1, rate: 52, max: 3 },
};
// what a player may choose to start with
export const KIT = { a: ['m4', 'ak', 'smg', 'pdw', 'shotgun', 'lever', 'dmr', 'sniper', 'heavy'], b: ['pistol', 'colt', 'magnum', 'sawn', 'rpg', 'smg', 'shotgun', 'ak'], l: ['grenade', 'mine'], t: ['smoke', 'flash'] };
export const kitOf = k => { const o = {}; for (const s in KIT) o[s] = KIT[s].includes(k?.[s]) ? k[s] : KIT[s][0]; if (o.a === o.b) o.b = 'pistol'; return o; };
export const ARMOR = 150, PLATE = 50, PLATES = 5;
export const WKEYS = Object.keys(WEAPONS), WID = Object.fromEntries(WKEYS.map((k, i) => [k, i]));

export function newBody(id) { return { id, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, gr: 1, lad: 0, cr: 0, lean: 0, st: 1, aim: 0, bloom: 0, wep: 'pistol', prev: 'knife', ws: {}, cd: 0, rl: 0, sw: 0, trig: 0, heal: 0, seq: 0, jl: 0, ground: 'dirt', spr: 0, pn: 0, sl: 0, slx: 0, slz: 0, ck: 0, ml: 0, qt: 0, plates: 0, tk: 'smoke', lk: 'grenade', va: 0, vn: 1, v0: 0, v1: 0, v2: 0, v3: 0, v4: 0, v5: 0, v6: 0 }; }
export const SYNC = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'gr', 'lad', 'cr', 'lean', 'st', 'aim', 'bloom', 'wep', 'prev', 'cd', 'rl', 'sw', 'trig', 'heal', 'jl', 'pn', 'sl', 'slx', 'slz', 'ck', 'ml', 'qt', 'tk', 'lk', 'va', 'vn', 'v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6'];
export function give(p, k, mags = 2) { const w = WEAPONS[k]; if (w.melee) { p.ws[k] = { m: 1, r: 0 }; return true; } const s = p.ws[k]; if (w.throw) { if (s && s.m >= w.max) return false; p.ws[k] = { m: Math.min(w.max, (s ? s.m : 0) + mags), r: 0 }; return true; } if (!s) { p.ws[k] = { m: w.mag, r: w.mag * mags }; return true; } if (s.r >= w.res) return false; s.r = Math.min(w.res, s.r + w.mag * mags); return true; }
export const eye = p => p.y + 1.64 - .62 * p.cr - .64 * (p.pn || 0);
export const tall = p => STAND + (CROUCH - STAND) * p.cr - .5 * (p.pn || 0);
export function muzzle(p) { const s = p.lean * .42; return [p.x + Math.cos(p.yaw) * s, eye(p) - Math.abs(p.lean) * .06, p.z - Math.sin(p.yaw) * s]; }
export const dirOf = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
// every pellet's direction comes from the input number, so both sides agree
export function shotDir(p, i) { const w = WEAPONS[p.wep], mv = Math.min(1, Math.hypot(p.vx, p.vz) / 5), s = (w.sp + (w.as - w.sp) * p.aim) * (1 + mv * (p.aim > .8 ? .8 : 1) + (p.gr ? 0 : 1.6) - p.cr * .28 - (p.pn || 0) * .3) + p.bloom * (w.pel ? 0 : .02) * (1 - p.aim * .55), a = hash2(p.seq, i, p.id) * 6.2832, r = Math.sqrt(hash2(p.seq, i, p.id + 99)) * s, d = dirOf(p.yaw, p.pitch), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), u = Math.cos(a) * r, v = Math.sin(a) * r, sp = Math.sin(p.pitch), cp = Math.cos(p.pitch); const x = d[0] + cy * u + sy * sp * v, y = d[1] + cp * v, z = d[2] - sy * u + cy * sp * v, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }

const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// is there something in front of you to climb: where you end up, and whether you go over it or stay on top
function hurdle(w, p, dx, dz, reach) {
  for (const d of [.5, .72, .94]) { const x = p.x + dx * d, z = p.z + dz * d, top = w.ground(x, z, p.y + reach - STEP, .06); if (top - p.y < STEP + .12 || w.gc?.ramp || w.terrain(x, z) > top - .05) continue;
    const fits = (x, z, y, h) => { const q = { x, y: y + .02, z }; w.push(q, h, .24); return Math.hypot(q.x - x, q.z - z) < .02; };
    if (!fits(p.x, p.z, top, CROUCH)) return null;
    for (const e of [.45, .65, .85, 1.05]) { const X = x + dx * e, Z = z + dz * e; if (!fits(x + dx * e / 2, z + dz * e / 2, top, CROUCH) || !fits(X, Z, top, CROUCH)) break; if (w.ground(X, Z, top, .3) < top - .45) return [X, top + .04, Z, 1]; }
    const X = x + dx * .28, Z = z + dz * .28; return fits(X, Z, top, CROUCH) && Math.abs(w.ground(X, Z, top, .06) - top) < .1 ? [X, top + .01, Z, 0] : null; }
  return null;
}
const near0 = (v, t, k) => v + (t - v) * k;
export function step(w, p, inp, acts) {
  const b = inp.b; p.seq = inp.s; p.yaw = inp.y; p.pitch = inp.p; const W = WEAPONS[p.wep], can = p.cd <= 0 && p.sw <= 0 && !p.ml && !p.qt && !p.va;
  // ---- weapons
  if (p.cd > 0) p.cd--; p.bloom *= .93; if (p.bloom < .01) p.bloom = 0;
  if (inp.w >= 0 && inp.w < WKEYS.length) { const k = WKEYS[inp.w]; if (k !== p.wep && p.ws[k] && (!WEAPONS[k].throw || p.ws[k].m > 0)) { if (!WEAPONS[p.wep].throw) p.prev = p.wep; p.wep = k; p.sw = 22; p.rl = 0; p.aim = 0; p.heal = 0; p.ml = p.qt = 0; acts?.push({ k: 'switch' }); } }
  if (p.sw > 0) p.sw--; const s = p.ws[p.wep] || { m: 0, r: 0 }, fire = b & B.FIRE, press = fire && !p.trig; p.trig = fire ? 1 : 0;
  // a knife blow or a throw from the off hand, without putting the gun away
  if (p.ml > 0) p.ml--; if (p.qt > 0) p.qt--; const free = !p.ml && !p.qt && !p.lad && !p.va && p.sw <= 0; if (b & B.MELEE && free && !W.melee) { p.ml = 34; p.rl = 0; p.heal = 0; acts?.push({ k: 'melee', q: 1 }); } else for (const [bit, k] of [[B.LETHAL, p.lk], [B.TACT, p.tk]]) if (b & bit && !p.ml && !p.qt && !p.lad && p.ws[k]?.m > 0 && p.wep !== k) { p.ws[k].m--; p.qt = 44; p.rl = 0; p.heal = 0; acts?.push({ k: 'throw', w: k, q: 1 }); break; }
  if (b & B.HEAL && p.plates > 0 && p.ar < ARMOR && !p.heal && free) { p.heal = 66; p.rl = 0; acts?.push({ k: 'heal0' }); } if (p.heal > 0) { p.heal--; if (p.heal === 0) { p.plates--; acts?.push({ k: 'heal' }); } }
  if (p.rl > 0) { p.rl--; if (p.rl === 0 && s.r > 0) { if (W.shell) { s.m++; s.r--; if (s.m < W.mag && s.r > 0 && !fire) { p.rl = W.shell; acts?.push({ k: 'shell' }); } else acts?.push({ k: 'rack' }); } else { const n = Math.min(W.mag - s.m, s.r); s.m += n; s.r -= n; } } else if (W.shell && press && s.m > 0) p.rl = 0; }
  const wantR = b & B.RELOAD || (press && s.m === 0); if (W.mag && wantR && p.rl === 0 && s.m < W.mag && s.r > 0 && p.cd <= 0 && free && !p.heal) { p.rl = W.shell ? W.shell : W.rl; acts?.push({ k: 'reload' }); }
  if (can && !p.heal && p.rl === 0 && fire && !p.spr && !p.lad) {
    if (W.melee) { if (press) { p.cd = W.rate; acts?.push({ k: 'melee' }); } }
    else if (W.throw) { if (press && s.m > 0) { s.m--; p.cd = W.rate; acts?.push({ k: 'throw', w: p.wep }); if (!s.m) { p.wep = p.ws[p.prev] ? p.prev : 'knife'; p.sw = 40; } } }
    else if ((!W.semi || press) && s.m > 0) { s.m--; p.cd = W.rate; acts?.push({ k: 'fire', w: p.wep }); p.bloom = Math.min(1.6, p.bloom + (W.semi ? .5 : .24)); } else if (press) acts?.push({ k: 'dry' });
  }
  // ---- stance
  const wantAim = b & B.AIM && W.zoom && p.rl === 0 && free && !p.heal; p.aim = near0(p.aim, wantAim ? 1 : 0, wantAim ? (W.scope ? .15 : .22) : .26); if (p.aim < .01) p.aim = 0; if (p.aim > .99) p.aim = 1;
  const down = b & B.CROUCH ? 1 : 0, sp0 = Math.hypot(p.vx, p.vz); if (down && !p.ck && p.gr && !p.sl && sp0 > 5.1 && p.pn < .2) { p.sl = 42; p.slx = p.vx / sp0; p.slz = p.vz / sp0; acts?.push({ k: 'slide' }); } p.ck = down; if (p.sl > 0) { p.sl--; if (!p.gr && p.sl > 6 || b & B.JUMP) p.sl = 0; }
  const flat = b & B.PRONE && !p.lad && p.gr && !p.sl; if (flat && p.pn < .05 && p.gr) acts?.push({ k: 'prone' }); p.pn += Math.max(-.05, Math.min(.05, (flat || (p.pn > .05 && w.ceiling(p.x, p.z, p.y) < p.y + CROUCH + .05) ? 1 : 0) - p.pn)); if (p.pn < .001) p.pn = 0;
  let cr = (down || p.sl || p.pn > .02) && !p.lad ? 1 : 0; if (!cr && p.cr > .05 && w.ceiling(p.x, p.z, p.y) < p.y + STAND + .05) cr = 1; p.cr += Math.max(-.11, Math.min(.11, cr - p.cr)); if (p.cr < .001) p.cr = 0;
  let ln = (b & B.LEANR ? 1 : 0) - (b & B.LEANL ? 1 : 0); if (ln) { const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw), h = w.ray(p.x, eye(p), p.z, cy * ln, 0, -sy * ln, .7); if (h) ln *= Math.max(0, (h.t - .22) / .48); } p.lean += Math.max(-.08, Math.min(.08, ln - p.lean));
  // ---- climbing over
  if (p.va > 0) { const u = 1 - --p.va / p.vn, up = ease(u / .6), on = ease((u - .22) / .78); p.x = p.v0 + (p.v3 - p.v0) * on; p.z = p.v2 + (p.v5 - p.v2) * on; p.y = p.v1 + (p.v4 - p.v1) * up; p.vx = p.vz = p.vy = 0; p.gr = 0; p.spr = 0; p.jl = b & B.JUMP ? 1 : 0; if (!p.va) { const k = p.v6 ? 3.4 : 1.2, dx = p.v3 - p.v0, dz = p.v5 - p.v2, l = Math.hypot(dx, dz) || 1; p.vx = dx / l * k; p.vz = dz / l * k; } return; }
  // ---- walking
  let f = (b & B.F ? 1 : 0) - (b & B.B ? 1 : 0), r = (b & B.R ? 1 : 0) - (b & B.L ? 1 : 0); const l = Math.hypot(f, r) || 1, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); const spr = b & B.SPRINT && f > 0 && p.cr < .3 && !(b & B.AIM && W.zoom) && !(fire && !W.melee) && !p.heal && free; p.spr = spr && p.gr ? 1 : 0; p.st = spr && p.gr ? Math.max(0, p.st - DT / 4.5) : Math.min(1, p.st + DT / 5);
  const v = (spr ? p.st > .02 ? 6.9 : 5.9 : 4.4) * (1 - .5 * p.cr) * (1 - .62 * p.pn) * (1 - .42 * p.aim) * (W.speed || 1) * (p.heal ? .55 : 1) * (p.limp ? .55 : 1) * (f < 0 ? .8 : 1) * (b & B.WALK ? .4 : 1), tx = (-sy * f + cy * r) / l * v, tz = (-cy * f - sy * r) / l * v;
  let L = null; for (const q of w.ladders) if (Math.hypot(p.x - q.x, p.z - q.z) < .62 && p.y > q.y0 - .2 && p.y < q.y1 + .35) { L = q; break; }
  if (L) { const fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw), facing = -sy * fx - cy * fz; const climb = f * (Math.abs(facing) > .25 ? Math.sign(facing) : 0); const on = p.lad || (climb > 0 && p.y < L.y1 - .05) || (!p.gr && p.vy <= .1); if (on && !(p.lad && b & B.JUMP && !p.jl)) {
    if (p.y >= L.y1 - .02 && climb > 0) { p.vx = fx * 2.6; p.vz = fz * 2.6; p.vy = 1.2; p.lad = 0; } else if (climb < 0 && p.gr && p.y < L.y0 + 1) p.lad = 0; else { p.lad = 1; p.vy = climb * 2.7; p.vx = (L.x - p.x) * 6; p.vz = (L.z - p.z) * 6; p.x += p.vx * DT; p.z += p.vz * DT; p.y = Math.min(L.y1 + .02, p.y + p.vy * DT); const g = w.ground(p.x, p.z, p.y); p.gr = p.y <= g + .02 ? 1 : 0; if (p.gr) p.y = g; p.jl = b & B.JUMP ? 1 : 0; return; } } else p.lad = 0; } else p.lad = 0;
  if (p.sl) { const q = 7.6 * (.42 + .58 * p.sl / 42); p.vx = p.slx * q + (tx - p.slx * (tx * p.slx + tz * p.slz)) * .25; p.vz = p.slz * q + (tz - p.slz * (tx * p.slx + tz * p.slz)) * .25; } const fast = Math.hypot(p.vx, p.vz), k = p.sl ? 0 : p.gr ? (f || r ? (v > fast + .3 && (fast < .8 || p.vx * tx + p.vz * tz > .93 * fast * v) ? (fast > 3.6 ? .075 : .125) : .18) : .2) : .022; p.vx = near0(p.vx, tx, k); p.vz = near0(p.vz, tz, k);
  if (b & B.JUMP && f > 0 && !p.pn && !p.sl && (p.gr ? !p.jl : p.vy < 3.2)) { const h = hurdle(w, p, -sy, -cy, p.gr ? 1.5 : 1.15); if (h) { p.v0 = p.x; p.v1 = p.y; p.v2 = p.z; [p.v3, p.v4, p.v5, p.v6] = h; p.va = p.vn = Math.round(19 + 13 * Math.max(0, h[1] - p.y)); p.jl = 1; p.rl = 0; p.heal = 0; p.aim = 0; p.st = Math.max(0, p.st - .08); acts?.push({ k: 'vault', h: h[1] - p.y }); return; } }
  if (b & B.JUMP && !p.jl && p.gr && p.cr < .5 && !p.pn) { p.vy = 5; p.gr = 0; p.st = Math.max(0, p.st - .06); acts?.push({ k: 'jump' }); } p.jl = b & B.JUMP ? 1 : 0; if (!p.gr) p.vy -= 14.5 * DT; const was = p.vy;
  p.x += p.vx * DT; p.z += p.vz * DT; const ox = p.x, oz = p.z; if (w.push(p, tall(p), RAD)) { const nx = p.x - ox, nz = p.z - oz, n = Math.hypot(nx, nz); if (n > 1e-5) { const d = (p.vx * nx + p.vz * nz) / n; if (d < 0) { p.vx -= d * nx / n; p.vz -= d * nz / n; } } }
  const E = w.o - 8, bx = Math.max(-E, Math.min(E, p.x)), bz = Math.max(-E, Math.min(E, p.z)); p.x = bx; p.z = bz;
  p.y += p.vy * DT; const g = w.ground(p.x, p.z, p.y); p.ground = w.gm;
  if (p.y <= g + (p.gr && p.vy <= 0 ? .36 : 0) && p.vy <= .01) { if (!p.gr && was < -3) acts?.push({ k: 'land', v: -was }); p.y = p.gr && g < p.y ? Math.max(g, p.y - .09) : p.gr ? Math.min(g, p.y + .11) : g; if (p.y < g - .5) p.y = g; p.vy = 0; p.gr = 1; } else p.gr = 0;
  if (w.gc === null && p.gr) { const [gx, gz, m] = w.slope(p.x, p.z); if (m > 1.05) { const q = Math.min(1, (m - 1.05) * 3) * .9; p.vx -= gx / m * q; p.vz -= gz / m * q; } }
  if (p.vy > 0) { const c = w.ceiling(p.x, p.z, p.y); if (p.y + tall(p) > c - .02) { p.y = c - tall(p) - .02; p.vy = 0; } }
}
