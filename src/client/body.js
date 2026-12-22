// Posing a soldier's skeleton: arms reach for the weapon, fingers close around it.
import * as THREE from 'three'; const V = THREE.Vector3, Q = THREE.Quaternion, M = THREE.Matrix4; const a = new V(), b = new V(), c = new V(), d = new V(), e = new V(), n = new V(), q1 = new Q(), q2 = new Q(), q3 = new Q(), m1 = new M(), s1 = new V();
export function bones(root) { const B = {}; root.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) B[o.name.replace('Bip01_', '')] = o; }); return B; }
const wq = (o, q) => { o.matrixWorld.decompose(e, q, s1); return q; };
export function setWorldQuat(o, q) { wq(o.parent, q3).invert(); o.quaternion.copy(q3.multiply(q)); o.updateWorldMatrix(false, false); }
// only the bones on the way are worked out here; the rest of the body follows once, when it is drawn
export function turnWorld(o, q) { o.updateWorldMatrix(true, false); wq(o, q1); q2.copy(q).multiply(q1); setWorldQuat(o, q2); }
// two-bone reach: bones point along their own +X
export function reach(up, fore, hand, target, pole, hq) {
  up.updateWorldMatrix(true, false); a.setFromMatrixPosition(up.matrixWorld); const L1 = fore.position.length(), L2 = hand.position.length(); d.copy(target).sub(a); let D = d.length(); const mx = (L1 + L2) * .999; if (D > mx) D = mx; d.normalize(); const x = (L1 * L1 - L2 * L2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L1 * L1 - x * x)); n.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); b.copy(a).addScaledVector(d, x).addScaledVector(n, h); c.copy(a).addScaledVector(d, D);
  aim(up, b, n); fore.updateWorldMatrix(false, false); aim(fore, c, n); hand.updateWorldMatrix(false, false); if (hq) setWorldQuat(hand, hq);
}
function aim(o, to, pole) { wq(o, q1); const p = new V().setFromMatrixPosition(o.matrixWorld), cur = new V(1, 0, 0).applyQuaternion(q1), want = to.clone().sub(p).normalize(); q2.setFromUnitVectors(cur, want).multiply(q1); setWorldQuat(o, q2.clone()); }
export function basis(x, y) { const X = x.clone().normalize(), Z = new V().crossVectors(X, y).normalize(), Y = new V().crossVectors(Z, X); return new Q().setFromRotationMatrix(new M().makeBasis(X, Y, Z)); }
// how each hand sits on a weapon, in the weapon's axes (fingers along +X of the hand, palm facing +Y)
export const HR = basis(new V(.12, -.42, -1), new V(-1, .05, 0)), HRS = basis(new V(.1, -.62, -.9), new V(-1, .1, 0)), HL = basis(new V(.62, .3, -.85), new V(.25, 1, .35)), HLP = basis(new V(.35, -.35, -1), new V(1, .15, .1));
export function curl(B, s, k, trig = k) { for (let f = 1; f < 5; f++) { const u = f === 1 ? trig : k; for (const [j, w] of [['', .95], ['1', 1.35], ['2', .8]]) { const o = B[`${s}_Finger${f}${j}`]; if (o) { o.quaternion.copy(o.userData.q0 ??= o.quaternion.clone()).multiply(q1.setFromAxisAngle(new V(0, 0, 1), u * w)); } } } const T = s === 'R' ? 1 : -1; for (const [j, w] of [['', .3], ['1', .45], ['2', .4]]) { const o = B[`${s}_Finger0${j}`]; if (o) o.quaternion.copy(o.userData.q0 ??= o.quaternion.clone()).multiply(q1.setFromAxisAngle(new V(0, T * .25, 1).normalize(), k * w)); } }
