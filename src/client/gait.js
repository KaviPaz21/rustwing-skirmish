// How your own body carries your eyes: the rise and fall of each step, the lean into a start or a turn, a landing taken by the knees, climbing over things, and breath.
const near = (a, b, k) => a + (b - a) * Math.min(1, k), ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
export class Gait {
  constructor() { Object.assign(this, { u: 0, foot: 1, amp: 0, run: 0, x: 0, y: 0, rx: 0, ry: 0, rz: 0, ly: 0, lv: 0, side: 0, push: 0, pvf: 0, pvr: 0, tired: 0, hold: 0, bx: 0, by: 0, t: Math.random() * 99, vr: 0, vf: 0, climb: 0 }); }
  // a foot comes down (the same moment you hear it)
  step() { this.foot = -this.foot; }
  land(v) { this.lv -= Math.min(2.6, v * .24); }
  // p: your body, d: how far into the step you are, 0 to 1. Leaves the offsets for the eyes in x, y, rx, ry, rz
  update(p, d, dt, k) {
    const v = Math.hypot(p.vx, p.vz), s = Math.sin(p.yaw), c = Math.cos(p.yaw), vf = -s * p.vx - c * p.vz, vr = c * p.vx - s * p.vz, calm = 1 - .78 * p.aim; this.t += dt; this.vf = near(this.vf, vf, dt * 12); this.vr = near(this.vr, vr, dt * 12);
    const on = p.gr && !p.sl && !p.va ? Math.min(1, v / 4) : 0; this.amp = near(this.amp, on * (1 - .45 * p.cr) * (1 - .5 * p.pn), dt * 7); this.run = near(this.run, p.spr ? 1 : 0, dt * 5); this.u = d;
    const w = Math.PI * 2 * (d - .12), A = this.amp * (.0105 + .019 * this.run) * calm * k, sw = Math.sin(Math.PI * d) * this.foot * this.amp; const q = Math.min(1, dt * 22);
    this.x = near(this.x, sw * (.008 + .014 * this.run) * calm * k, q); this.sy = near(this.sy || 0, -Math.cos(w) * A, q); this.wr = near(this.wr || 0, sw * (.0018 + .0062 * this.run) * calm * k, q); this.wp = near(this.wp || 0, Math.sin(w) * A * .17, q);
    // the knees
    for (let i = 0, h = dt / 4; i < 4; i++) { this.lv += (-190 * this.ly - 17 * this.lv) * h; this.ly = Math.max(-.34, this.ly + this.lv * h); }
    // leaning with the change of speed
    const af = (vf - this.pvf) / dt, ar = (vr - this.pvr) / dt; this.pvf = vf; this.pvr = vr; this.push = near(this.push, Math.max(-1, Math.min(1, af / 26)), dt * 7); this.side = near(this.side, Math.max(-1, Math.min(1, vr / 5 + ar / 60)), dt * 6);
    // over a wall: the head goes down and to one side while the arm takes the weight
    const cl = p.va > 0 ? Math.sin((1 - p.va / p.vn) * Math.PI) : 0; this.climb = near(this.climb, cl, dt * 14);
    const br = Math.sin(this.t * (1.35 + this.tired)) * (.0018 + .005 * this.tired) * calm;
    this.y = this.sy + this.ly + br; this.rx = this.wp + this.ly * .42 - this.push * .011 * k - this.climb * .11; this.ry = this.climb * .03; this.rz = -this.wr - this.side * .0115 * calm * k + this.climb * .075; return this;
  }
  // the aim is never quite still. Returns how far it wandered since the last frame; holding sprint holds the breath
  breath(p, dt, scope, held) {
    this.tired = near(this.tired, Math.min(1, (1 - p.st) * .9 + (p.hp < 40 ? .35 : 0)), dt * 1.2); const can = held && p.aim > .7 && this.hold < 4 && v2(p) < 1; this.hold = can ? this.hold + dt : Math.max(0, this.hold - dt * (p.aim > .5 ? .6 : 1.5)); this.still = near(this.still || 0, can ? 1 : 0, dt * 5);
    const a = p.aim * (scope ? .00085 : .0013) * (1 - .4 * p.cr) * (1 - .55 * p.pn) * (1 + 1.7 * this.tired) * (1 - .92 * this.still), t = this.t, x = (Math.sin(t * .83) + .5 * Math.sin(t * 1.71 + 1)) * a, y = (Math.sin(t * 1.27 + 2) + .4 * Math.sin(t * 2.3)) * a, o = [x - this.bx, y - this.by]; this.bx = x; this.by = y; return o;
  }
}
const v2 = p => Math.hypot(p.vx, p.vz); export { ease };
