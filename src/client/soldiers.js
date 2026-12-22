// The other people on the field: walking, crouching, aiming and falling, blended from recorded motion with the arms fitted to the weapon they hold.
import * as THREE from 'three'; import { clone } from 'three/addons/utils/SkeletonUtils.js'; import { model } from './assets.js'; import { gun, FIT } from './guns.js'; import { dim } from './scene.js'; import { bones, reach, turnWorld, curl, HR, HRS, HL, HLP } from './body.js'; import { WKEYS } from '../shared/player.js';
const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), LOOP = ['idle', 'walk', 'jog', 'sprint', 'crouch', 'crouchwalk', 'air', 'kneel']; const SPINE = [['Spine', .3], ['Spine1', .35], ['Spine2', .35]], wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Soldier {
  static async make(kind, env) { const [g, an] = await Promise.all([model(kind), model('anims')]); return new Soldier(g, an, env); }
  constructor(g, an, env) {
    this.env = env; this.cast = true; this.root = new THREE.Group(); this.body = clone(g.scene); this.root.add(this.body); this.dims = []; this.body.traverse(m => { if (m.isMesh) { m.material = dim(m.material.clone(), 1); m.material.envMap = env; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.dims.push(m.material); } });
    this.B = bones(this.body); this.mix = new THREE.AnimationMixer(this.body); this.act = {}; for (const c of an.animations) { const a = this.act[c.name] = this.mix.clipAction(c); if (LOOP.includes(c.name)) { a.play(); a.setEffectiveWeight(c.name === 'idle' ? 1 : 0); a.time = Math.random() * c.duration; } else { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    this.w = { idle: 1 }; this.legs = 0; this.guns = {}; this.wep = null; this.kick = 0; this.low = 1; this.dead = 0; this.x = this.y = this.z = 0; this.rl = 0; this.hold = new THREE.Group(); this.root.add(this.hold); this.hit = 0; this.cr = 0; curl(this.B, 'R', 0); curl(this.B, 'L', 0);
  }
  async weapon(k) { if (this.wep === k) return; this.wep = k; const g = this.guns[k] ??= await gun(k, this.env, true); if (this.wep !== k) return; this.hold.clear(); this.hold.add(g); this.gun = g; g.traverse(m => { if (m.isMesh) m.castShadow = this.cast; }); }
  // bodies far from you do not need a live shadow
  shade(v) { if (v === this.cast) return; this.cast = v; this.root.traverse(m => { if (m.isMesh) m.castShadow = v; }); }
  die(dx, dz) { this.dead = 1e-3; for (const k of LOOP) this.act[k].stop(); const a = this.act.death; a.reset().setEffectiveWeight(1).play(); a.timeScale = 1.25; this.low = 1; if (this.gun) { this.drop = { v: new V(dx * .1, 1.2, dz * .1), t: 0 }; } }
  live() { this.dead = 0; this.act.death.stop(); for (const k of LOOP) this.act[k].reset().play().setEffectiveWeight(k === 'idle' ? 1 : 0); this.w = { idle: 1 }; this.drop = null; this.hold.visible = true; }
  // s: {x,y,z,yaw,pitch,vx,vz,cr,gr,spr,lad,aim,rl,calm,use,lean}
  update(s, dt) {
    const R = this.root; if (this.dead) { this.dead += dt; this.mix.update(dt); if (this.drop && this.gun) { this.hold.visible = this.dead < .35; } return; }
    const sp = Math.hypot(s.vx, s.vz), fw = -Math.sin(s.yaw) * s.vx - Math.cos(s.yaw) * s.vz; let off = 0, back = 1; if (sp > .4) { off = wrap(Math.atan2(-s.vx, -s.vz) - s.yaw); if (Math.abs(off) > 1.75) { off = wrap(off + Math.PI); back = -1; } } off = Math.max(-1.2, Math.min(1.2, off)); this.legs += (off - this.legs) * Math.min(1, dt * 9);
    R.position.set(s.x, s.y, s.z); R.rotation.y = s.yaw + this.legs + Math.PI; const T = {}; if (s.use) T.kneel = 1; else if (!s.gr && !s.lad) T.air = 1; else if (s.cr) { const k = Math.min(1, sp / 1.4); T.crouchwalk = k; T.crouch = 1 - k; } else if (sp < 2.4) { const k = Math.min(1, sp / 1.5); T.walk = k; T.idle = 1 - k; } else if (sp < 5.2) { const k = Math.min(1, (sp - 2.4) / 1.4); T.jog = k; T.walk = 1 - k; } else { const k = Math.min(1, (sp - 5.2) / .8); T.sprint = k; T.jog = 1 - k; }
    for (const k of LOOP) { const c = this.w[k] || 0, t = T[k] || 0, v = this.w[k] = Math.abs(t - c) < .01 ? t : c + (t - c) * Math.min(1, dt * 10); this.act[k].setEffectiveWeight(v); } this.act.walk.timeScale = back * Math.max(.7, sp / 1.45); this.act.jog.timeScale = back * Math.max(.75, sp / 3.7); this.act.sprint.timeScale = back * sp / 5.9; this.act.crouchwalk.timeScale = back * Math.max(.6, sp / 1.15); this.mix.update(dt);
    this.pose(s, dt);
  }
  pose(s, dt) {
    const B = this.B, g = this.gun; this.kick *= Math.pow(.0005, dt); this.hit *= Math.pow(.002, dt); const low = s.use ? 1 : s.spr ? .8 : s.calm ? 1 : 0; this.low += (low - this.low) * Math.min(1, dt * 7); const L = this.low, yaw = s.yaw, right = new V(Math.cos(yaw), 0, -Math.sin(yaw)), q = new Q();
    // body follows the aim: undo the hips' turn, bend with the pitch, lean
    const tw = -this.legs - .32 * (1 - L), q2 = new Q(), side = new V(Math.sin(yaw), 0, Math.cos(yaw)); for (const [b, k] of SPINE) { q.setFromAxisAngle(right, s.pitch * .22 * (1 - L * .7) + (this.hit > .02 ? this.hit * .12 : 0)); if (s.lean) q.premultiply(q2.setFromAxisAngle(side, -s.lean * .12)); q.multiply(q2.setFromAxisAngle(UP, tw * k)); turnWorld(B[b], q); }
    q.setFromAxisAngle(UP, .32 * (1 - L)); turnWorld(B.Neck, q); q.setFromAxisAngle(right, s.pitch * .3); turnWorld(B.Head, q); if (!g || s.lad) { if (g) this.hold.visible = false; return; } this.hold.visible = true;
    const F = g.userData.fit, C = new V().setFromMatrixPosition(B.Neck.matrixWorld), aq = new Q().setFromEuler(new THREE.Euler(s.pitch, yaw, 0, 'YXZ')), pistol = F.two, one = F.one; if (L > .01) aq.multiply(new Q().setFromEuler(new THREE.Euler(-.62 * L, (one || pistol ? .15 : .62) * L, .1 * L, 'YXZ')));
    const p = pistol ? new V(.05, -.08, -.5) : one ? new V(.22, -.28, -.32) : F.slim ? new V(.125, -.14, -.2) : new V(.12, -.15, -.3); const lowP = pistol ? new V(.1, -.36, -.27) : one ? new V(.24, -.45, -.12) : new V(.17, -.3, -.24); p.lerp(lowP, L); p.z += this.kick * .05; const yq = new Q().setFromEuler(new THREE.Euler(s.pitch * (1 - L), yaw, 0, 'YXZ')); p.applyQuaternion(yq).add(C);
    // the gun lives under the soldier, so take the soldier's own turn out again
    const inv = new Q().copy(this.root.quaternion).invert(); this.hold.position.copy(p).sub(this.root.position).applyQuaternion(inv); this.hold.quaternion.copy(inv).multiply(aq); if (one && F.file === 'stick_grenade') this.hold.quaternion.multiply(new Q().setFromAxisAngle(new V(1, 0, 0), .3));
    const hq = aq.clone().multiply(F.slim ? HRS : HR), tr = new V(.018, -.008, .085).applyQuaternion(aq).add(p); reach(B.R_UpperArm, B.R_Forearm, B.R_Hand, tr, new V().copy(right).multiplyScalar(.75).addScaledVector(UP, -1), hq); curl(B, 'R', .95, one ? .95 : .55);
    if (g.userData.fore) { let lt; if (this.rl > 0) this.rl -= dt; const m = Math.max(0, Math.min(1, this.rl)), wob = this.rl > 0 ? Math.sin(this.rl * 5) * .5 + .5 : 0; if (pistol) lt = new V(-.035, -.045, .07); else lt = g.userData.fore.clone().add(new V(-.045, -.052, .075)); if (this.rl > 0) lt.lerp(new V(-.06, -.24, .08), wob); lt.applyQuaternion(aq).add(p); reach(B.L_UpperArm, B.L_Forearm, B.L_Hand, lt, new V().copy(right).multiplyScalar(-.45).addScaledVector(UP, -1), aq.clone().multiply(pistol ? HLP : HL)); curl(B, 'L', pistol ? .8 : .62); }
  }
  muzzle(out) { if (!this.gun || !this.root.parent) return out.set(this.root.position.x, this.root.position.y + 1.4, this.root.position.z); this.hold.updateWorldMatrix(true, true); return this.gun.localToWorld(out.copy(this.gun.userData.muzzle)); }
  setDim(v) { for (const m of this.dims) if (m.userData.dim) m.userData.dim.value = v; }
  dispose() { this.mix.stopAllAction(); this.mix.uncacheRoot(this.body); this.root.removeFromParent(); this.body.traverse(m => { if (m.isMesh) { m.material.dispose(); m.skeleton?.dispose(); } }); }
}
