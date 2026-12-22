// Soldiers: drops facial bones, applies the repainted textures, and retargets the CC0 animation library onto the skeleton.
import * as THREE from 'three';import {Document} from '@gltf-transform/core';import {io,pack} from './pack.mjs';import fs from 'fs';
const O='public/assets/',V=THREE.Vector3,Q=THREE.Quaternion,M=THREE.Matrix4;
const fk=(doc,pose)=>{const w=new Map();const go=(n,pm)=>{const o=pose?.get(n.getName());const m=new M().compose(new V(...(o?.p??n.getTranslation())),new Q(...(o?.q??n.getRotation())),new V(...n.getScale()));const wm=new M().multiplyMatrices(pm,m);w.set(n.getName(),wm);n.listChildren().forEach(c=>go(c,wm))};doc.getRoot().listScenes()[0].listChildren().forEach(n=>go(n,new M()));return w};
const pos=(w,n)=>new V().setFromMatrixPosition(w.get(n)),rot=(w,n)=>{const q=new Q(),p=new V(),s=new V();w.get(n).decompose(p,q,s);return q};
const src=await io.read('/tmp/as/glTF/AnimationLibrary_Godot_Standard.gltf');
const map={'Bip01 Pelvis':'DEF-hips','Bip01 Spine':'DEF-spine.001','Bip01 Spine1':'DEF-spine.002','Bip01 Spine2':'DEF-spine.003','Bip01 Neck':'DEF-neck','Bip01 Head':'DEF-head'},dir={};
for(const s of ['L','R']){for(const [a,b] of [['Clavicle','shoulder'],['UpperArm','upper_arm'],['Forearm','forearm'],['Hand','hand'],['Thigh','thigh'],['Calf','shin'],['Foot','foot'],['Toe0','toe']])map[`Bip01 ${s} ${a}`]=`DEF-${b}.${s}`;
 ['thumb','f_index','f_middle','f_ring','f_pinky'].forEach((f,i)=>['','1','2'].forEach((k,j)=>map[`Bip01 ${s} Finger${i}${k}`]=`DEF-${f}.0${j+1}.${s}`));
 for(const [a,b] of [['UpperArm','Forearm'],['Forearm','Hand'],['Thigh','Calf'],['Calf','Foot'],['Foot','Toe0'],['Hand','Finger2'],['Clavicle','UpperArm']])dir[`Bip01 ${s} ${a}`]=`Bip01 ${s} ${b}`;
 for(let i=0;i<5;i++){dir[`Bip01 ${s} Finger${i}`]=`Bip01 ${s} Finger${i}1`;dir[`Bip01 ${s} Finger${i}1`]=`Bip01 ${s} Finger${i}2`}}
dir['Bip01 Neck']='Bip01 Head';
const key=n=>n.replace(/[ ]/g,'_');
const sample=(ch,t)=>{const s=ch.getSampler(),T=s.getInput().getArray(),A=s.getOutput(),n=T.length;let i=0;while(i<n-2&&T[i+1]<t)i++;const a=A.getElement(i,[]),b=A.getElement(Math.min(i+1,n-1),[]),k=n<2?0:Math.min(1,Math.max(0,(t-T[i])/(T[i+1]-T[i]||1)));
 return ch.getTargetPath()==='rotation'?new Q(...a).slerp(new Q(...b),k).toArray():a.map((x,j)=>x+(b[j]-x)*k)};
const poseAt=(an,t)=>{const p=new Map();for(const c of an.listChannels()){const n=c.getTargetNode().getName();if(!p.has(n))p.set(n,{});const path=c.getTargetPath();if(path==='rotation')p.get(n).q=sample(c,t);else if(path==='translation')p.get(n).p=sample(c,t)}return p};
const clip=n=>src.getRoot().listAnimations().find(a=>a.getName()===n);
const tgt=await io.read('/tmp/rb/m1.glb');const S0=fk(src,poseAt(clip('A_TPose'),0)),T0=fk(tgt);
const face=(w,f,t)=>{const d=pos(w,t).sub(pos(w,f));return Math.atan2(d.x,d.z)};
const ys=face(S0,'DEF-foot.L','DEF-toe.L'),yt=face(T0,'Bip01 L Foot','Bip01 L Toe0');console.log('facing',ys,yt,'hips',pos(S0,'DEF-hips'),pos(T0,'Bip01 Pelvis'));
const turn=new Q().setFromAxisAngle(new V(0,1,0),Math.round((yt-ys)/Math.PI)*Math.PI);
const rest={};for(const b in map){let q=rot(T0,b);if(dir[b]){const sd=pos(S0,map[dir[b]]).sub(pos(S0,map[b])).normalize().applyQuaternion(turn),td=pos(T0,dir[b]).sub(pos(T0,b)).normalize();q=new Q().setFromUnitVectors(td,sd).multiply(q)}rest[b]=q}
const S0q=Object.fromEntries(Object.values(map).map(b=>[b,rot(S0,b).invert()]));const parent={},all=[];(function go(n,p){parent[n.getName()]=p;all.push(n.getName());n.listChildren().forEach(c=>go(c,n.getName()))})(tgt.getRoot().listNodes().find(n=>n.getName()==='Bip01'),null);
const hs=pos(T0,'Bip01 Pelvis').y/pos(S0,'DEF-hips').y;
const FACE=n=>!map[n]&&n!=='Bip01';
const ad=new Document(),buf=ad.createBuffer(),scene=ad.createScene();const an={};
for(const n of all)if(!FACE(n)){const s=tgt.getRoot().listNodes().find(x=>x.getName()===n);an[n]=ad.createNode(key(n)).setTranslation(s.getTranslation()).setRotation(s.getRotation());}
for(const n in an){let p=parent[n];if(p)an[p].addChild(an[n]);else scene.addChild(an[n])}
const bipQ=rot(T0,'Bip01');
for(const [name,out,fps] of [['Idle_Loop','idle',12],['Walk_Loop','walk',24],['Jog_Fwd_Loop','jog',24],['Sprint_Loop','sprint',24],['Crouch_Idle_Loop','crouch',12],['Crouch_Fwd_Loop','crouchwalk',24],['Death01','death',24],['Hit_Chest','hit',24],['Jump_Loop','air',12],['Fixing_Kneeling','kneel',15],['Punch_Jab','stab',24],['Interact','use',20],['Idle_Talking_Loop','talk',12]]){
 const a=clip(name);let dur=0;for(const s of a.listSamplers())dur=Math.max(dur,s.getInput().getMax([])[0]);const n=Math.max(2,Math.round(dur*fps)+1),T=new Float32Array(n),R={},H=new Float32Array(n*3);for(const b in map)R[b]=new Float32Array(n*4);
 for(let i=0;i<n;i++){const t=dur*i/(n-1);T[i]=t;const w=fk(src,poseAt(a,t)),W={'Bip01':bipQ};const h=pos(w,'DEF-hips').multiplyScalar(hs).applyQuaternion(turn);if(!/death/.test(out)){h.x*=.5;h.z*=.5}h.toArray(H,i*3);
  for(const b of all)if(map[b]){const q=turn.clone().multiply(rot(w,map[b])).multiply(S0q[map[b]]).multiply(turn.clone().invert()).multiply(rest[b]);W[b]=q;const l=W[parent[b]].clone().invert().multiply(q);if(i){const p=new Q().fromArray(R[b],i*4-4);if(p.dot(l)<0)l.set(-l.x,-l.y,-l.z,-l.w)}l.toArray(R[b],i*4)}}
 const A=ad.createAnimation(out),ti=ad.createAccessor().setType('SCALAR').setArray(T).setBuffer(buf);const add=(node,path,arr,ty)=>{const s=ad.createAnimationSampler().setInput(ti).setOutput(ad.createAccessor().setType(ty).setArray(arr).setBuffer(buf)).setInterpolation('LINEAR');A.addSampler(s).addChannel(ad.createAnimationChannel().setTargetNode(an[node]).setTargetPath(path).setSampler(s))};
 // pelvis is a zero-offset child, so moving Bip01 moves the body
 add('Bip01','translation',H,'VEC3');for(const b in map){let still=true;for(let i=4;i<R[b].length&&still;i++)if(Math.abs(R[b][i]-R[b][i%4])>1e-4)still=false;add(b,'rotation',R[b],'VEC4')}console.log(out,dur.toFixed(2),n)}
await pack(ad,O+'anims.glb');
for(const [f,s,o] of [['m1','sm002','soldier_a'],['m3','sm004','soldier_b']]){const d=await io.read(`/tmp/rb/${f}.glb`),r=d.getRoot(),b=r.listBuffers()[0];const skin=r.listSkins()[0],js=skin.listJoints(),head=js.findIndex(x=>x.getName()==='Bip01 Head');const re=js.map((x,i)=>FACE(x.getName())&&/Eye|Jaw|Lip|Tongue|Mouth|Mass|Canin|Cheek|brow|Nose/i.test(x.getName())?head:i);
 for(const m of r.listMeshes())for(const p of m.listPrimitives()){const mt=p.getMaterial().getName().replace(s+'_','');if(!/^(body|head|helmet|equipment)$/.test(mt)){p.dispose();continue}p.setAttribute('COLOR_0',null);const J=p.getAttribute('JOINTS_0'),e=[];for(let i=0;i<J.getCount();i++){J.getElement(i,e);J.setElement(i,e.map(x=>re[x]))}
  const M=p.getMaterial();M.setName(mt).setBaseColorFactor([1,1,1,1]).setMetallicFactor(0).setRoughnessFactor(mt==='head'?.55:.85).setBaseColorTexture(d.createTexture(mt).setImage(fs.readFileSync(`/tmp/rb/o/${s}_${mt}.png`)).setMimeType('image/png')).setNormalTexture(d.createTexture(mt+'n').setImage(fs.readFileSync(`/tmp/rb/o/${s}_${mt}_n.png`)).setMimeType('image/png'));M.setMetallicRoughnessTexture(null).setEmissiveTexture(null).setOcclusionTexture(null).setEmissiveFactor([0,0,0]);M.listExtensions().forEach(x=>M.setExtension(x.extensionName,null))}
 r.listAnimations().forEach(a=>a.dispose());r.listNodes().forEach(n=>n.setName(key(n.getName())));await pack(d,O+o+'.glb',{ratio:.62,error:.004,size:1024})}
