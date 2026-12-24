// Loading: models, textures, skies and sounds, each fetched once and shared.
import * as THREE from 'three'; import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'; import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
const G = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), T = new THREE.TextureLoader(), H = new HDRLoader(), cache = new Map(), base = 'assets/', V = '?v=' + __VERSION__; export const load = { n: 0, of: 0, cb: null };
export const once = (k, f) => { if (!cache.has(k)) { load.of++; const p = f().then(v => { load.n++; load.cb?.(load.n / load.of); return v; }); cache.set(k, p); p.catch(() => cache.delete(k)); } return cache.get(k); };
let aniso = 4; export const setAniso = n => { aniso = n; };
export const model = n => once('m' + n, () => G.loadAsync(base + n + '.glb' + V));
export const tex = (n, srgb = false) => once('t' + n + srgb, async () => { const t = await T.loadAsync(base + 't/' + n + '.webp' + V); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
export const image = n => once('i' + n, async () => { const t = await T.loadAsync(base + n + V); t.colorSpace = THREE.SRGBColorSpace; return t; });
export const hdr = n => once('h' + n, () => H.loadAsync(base + n + V)); export const json = n => once('j' + n, () => fetch(base + n + V).then(r => r.json()));
export const pbr = async n => { const [map, normalMap, arm] = await Promise.all([tex(n + '_diff', true), tex(n + '_nor_gl'), tex(n + '_arm')]); return { map, normalMap, roughnessMap: arm, metalnessMap: arm, aoMap: null, roughness: 1, metalness: 1 }; };
export const bytes = u => once('b' + u, () => fetch(base + u + V).then(r => { if (!r.ok) throw new Error(u); return r.arrayBuffer(); }));
