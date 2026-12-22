// Packs a model for the web: resizes textures to webp, simplifies, welds, quantizes and applies meshopt compression.
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,simplify,textureCompress,prune,dedup,meshopt,flatten,join,joinPrimitives} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder,MeshoptSimplifier} from 'meshoptimizer';import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
export const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
export const tris=d=>d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((s,p)=>s+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0)|0;
export async function pack(d,out,{ratio=1,error=.01,size=1024,quality=82,mesh=true}={}){
  await d.transform(dedup(),prune(),weld());if(ratio<1)await d.transform(simplify({simplifier:MeshoptSimplifier,ratio,error}));
  await d.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[size,size],quality}));if(mesh)await d.transform(meshopt({encoder:MeshoptEncoder,level:'medium'}));
  await io.write(out,d);console.log(out.split('/').pop(),tris(d),'tris',((await import('fs')).statSync(out).size/1024|0)+'K')}
