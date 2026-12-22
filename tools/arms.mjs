// Packs the weapons that arms.py turned and split: webp textures, compressed geometry, one file each.
import {io,pack} from './pack.mjs';const S=process.argv[2]||'/tmp/w/out/',O='public/assets/';
const L={ak:'g_ak',colt:'g_colt',magnum:'g_magnum',lever:'g_lever',sawn:'g_sawn',heavy:'g_heavy',rpg:'g_rpg',pdw:'g_pdw',scope:'g_scope',mk2:'g_frag',smoke:'g_smoke',flash:'g_flash'};
for(const k in L){const d=await io.read(S+k+'.glb');for(const m of d.getRoot().listMaterials()){m.setDoubleSided(k==='colt'||k==='magnum').setAlphaMode('OPAQUE');m.listExtensions().forEach(x=>m.setExtension(x.extensionName,null))}await pack(d,O+L[k]+'.glb',{size:/scope|mk2/.test(k)?512:1024})}
