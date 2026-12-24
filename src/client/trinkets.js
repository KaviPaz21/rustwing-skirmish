// The little things people have in their hands while nothing is wrong. Sizes in metres, along the hand's own axes: fingers +x, palm +y.
import * as THREE from 'three';
const M = {}, mat = (c, r = .6, m = 0) => M[c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), box = (x, y, z, m) => new THREE.Mesh(new THREE.BoxGeometry(x, y, z), m);
export function trinket(k) {
  const g = new THREE.Group(); if (k === 'phone') { const a = box(.14, .012, .068, mat(0x15171a, .3)); g.add(a); g.position.set(.07, .035, .01); g.rotation.set(.1, 0, 0); }
  else if (k === 'papers') { const a = box(.22, .006, .3, mat(0x5a3f26, .8)), b = box(.2, .004, .27, mat(0xe9e4d6, .9)); b.position.y = .006; const c = box(.02, .012, .08, mat(0x9aa0a4, .3, .9)); c.position.set(.1, .01, 0); g.add(a, b, c); g.position.set(.1, .04, .02); }
  else if (k === 'mug') { const a = new THREE.Mesh(new THREE.CylinderGeometry(.04, .036, .095, 14, 1, true), Object.assign(mat(0xd8d2c4, .5), { side: 2 })), b = new THREE.Mesh(new THREE.CircleGeometry(.037, 14).rotateX(-Math.PI / 2), mat(0x2a1a10, .2)); b.position.y = .03; const h = new THREE.Mesh(new THREE.TorusGeometry(.026, .006, 6, 12), mat(0xd8d2c4, .5)); h.position.x = .045; g.add(a, b, h); g.position.set(.085, .045, 0); g.rotation.set(Math.PI / 2, 0, 0); }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; }); return g;
}
