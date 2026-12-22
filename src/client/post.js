// The finishing work on every frame: soft shade in corners, reflections on polished and wet floors, glow around lamps, sharpening and the final tone.
// The scene is drawn once into a compact target. Shade and reflections share one pass at half size, so built-in graphics can afford them.
import * as THREE from 'three'; import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { VOL } from './light.js';
const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mat = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...o }), val = v => ({ value: v });
const VIEW = 'uniform highp sampler2D dt;uniform mat4 ip;uniform vec2 nf;float lin(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}vec3 pos(vec2 q){float d=texture2D(dt,q).r;vec4 p=ip*vec4(q*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}\n';
const SHADE = (ao, ssr) => `precision highp sampler3D;uniform sampler2D t,g;uniform sampler3D vA,vD;uniform vec3 vO,vSz;uniform float vWet,vOn;uniform mat4 pm,cw;uniform vec2 px;${VIEW}
void main(){vec2 u=(floor(gl_FragCoord.xy)*2.+.5)*px;float d0=texture2D(dt,u).r;if(d0>=.99999){gl_FragColor=vec4(0.,0.,0.,1.);return;}
vec3 P=pos(u),a=pos(u+vec2(px.x,0.))-P,b=P-pos(u-vec2(px.x,0.)),c=pos(u+vec2(0.,px.y))-P,d=P-pos(u-vec2(0.,px.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
vec2 f=floor(gl_FragCoord.xy);float n=(mod(f.x+2.*mod(f.y,2.),4.)*4.+mod(f.y+2.*floor(mod(f.x,4.)*.5),4.))/16.+.03;float z=-P.z,ao=0.,fade=1.-smoothstep(28.,55.,z);
if(fade>0.){float R=.95,s=min(.24,R*pm[1][1]*.5/z);for(int i=0;i<${ao};i++){float k=(float(i)+n)/${ao}.,w=(float(i)+n)*2.39996+n*6.283;vec2 o=vec2(cos(w)*pm[0][0]/pm[1][1],sin(w))*s*(k*.92+.08),q=u+o;if(q.x<.004||q.y<.004||q.x>.996||q.y>.996)continue;vec3 v=pos(q)-P;float l=dot(v,v);ao+=max(0.,dot(v,N)-.012*z*.12-.012)/(l+.02)*max(0.,1.-l/(R*R*1.4))*k;}ao=clamp(1.-ao*${(2.9 / ao).toFixed(3)}*fade,0.,1.);}else ao=1.;
vec3 r=vec3(0.);vec3 up=(cw*vec4(N,0.)).xyz;if(up.y>.96){vec3 W=(cw*vec4(P,1.)).xyz,q=(W+vec3(0.,.4,0.)-vO)*vSz;float gl=vWet*.8;if(vOn>.5&&all(greaterThan(q,vec3(0.)))&&all(lessThan(q,vec3(1.))))gl=mix(gl,texture(vD,q).a,smoothstep(.3,.7,texture(vA,q).a));
if(gl>.04){vec2 m2=W.xz*.9;gl*=.62+.5*(sin(m2.x*1.7+sin(m2.y*2.3))*sin(m2.y*1.9+sin(m2.x*1.3))*.5+.5);vec3 V=normalize(P),D=reflect(V,N);float F=gl*(.16+.84*pow(1.-max(0.,-dot(V,N)),2.4)),st=.22+z*.03,m=st*(n+.35);vec3 H=P;vec2 h=vec2(-1.);
for(int i=0;i<${ssr};i++){vec3 S=P+D*m;if(S.z>-.1)break;vec4 c4=pm*vec4(S,1.);vec2 s=c4.xy/c4.w*.5+.5;if(s.x<0.||s.y<0.||s.x>1.||s.y>1.)break;float dz=lin(texture2D(dt,s).r)+S.z;if(dz<-.02&&dz>-(.35+m*.22+st)){float lo=m-st,hi=m;for(int j=0;j<4;j++){float md=(lo+hi)*.5;vec3 T=P+D*md;vec4 e=pm*vec4(T,1.);vec2 y=e.xy/e.w*.5+.5;if(lin(texture2D(dt,y).r)+T.z<0.)hi=md;else lo=md;}vec4 e=pm*vec4(P+D*hi,1.);h=e.xy/e.w*.5+.5;break;}st*=${ssr > 16 ? '1.16' : '1.3'};m+=st;}
if(h.x>=0.){vec2 e=smoothstep(vec2(0.),vec2(.12),h)*smoothstep(vec2(0.),vec2(.12),1.-h);float ro=clamp((1.-gl)*1.6+m*.03,0.,1.);r=min(mix(texture2D(t,h).rgb,texture2D(g,h).rgb,ro),vec3(6.))*F*e.x*e.y;ao*=1.-F*e.x*e.y*.85;}}}
gl_FragColor=vec4(r,ao);}`;
const DOWN = first => `uniform sampler2D t;uniform vec2 px;varying vec2 u;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i-(i/2)*2)*2.-1.,float(i/2)*2.-1.)*px;c+=min(texture2D(t,u+o).rgb,vec3(24.));}gl_FragColor=vec4(c*.25,1.);}`;
const BRIGHT = 'uniform sampler2D t;varying vec2 u;void main(){vec3 c=texture2D(t,u).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,2.6,l),1.);}';
const UP = 'uniform sampler2D t;uniform vec2 px;varying vec2 u;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*2.;c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.,1.);}';
const LAST = `uniform sampler2D t,e,b;uniform vec2 px,hx;uniform float hurt,low,time,fx,gain;varying vec2 u;${VIEW}
void main(){vec3 c=texture2D(t,u).rgb;vec3 n1=texture2D(t,u+vec2(0.,px.y)).rgb,n2=texture2D(t,u-vec2(0.,px.y)).rgb,n3=texture2D(t,u+vec2(px.x,0.)).rgb,n4=texture2D(t,u-vec2(px.x,0.)).rgb;c=clamp(c+(c*4.-n1-n2-n3-n4)*.16,min(c,min(min(n1,n2),min(n3,n4))),max(c,max(max(n1,n2),max(n3,n4))));
if(fx>.5){float z=lin(texture2D(dt,u).r),w=1e-4;vec4 s=vec4(0.,0.,0.,1e-4);vec2 b0=(floor(u/hx-.5)+1.)*hx;for(int i=0;i<4;i++){vec2 q=b0+vec2(float(i-(i/2)*2)*2.-1.,float(i/2)*2.-1.)*hx;float k=1./(.004+abs(lin(texture2D(dt,q).r)-z)/z);s+=texture2D(e,q)*k;w+=k;}s/=w;float l=dot(c,vec3(.3,.6,.1));c=c*mix(s.a*s.a*.35+s.a*.65,1.,smoothstep(1.2,3.5,l))+s.rgb;}
c+=texture2D(b,u).rgb*gain;vec2 d=u-.5;float r=dot(d,d);c*=1.-r*.5;gl_FragColor=vec4(max(c,0.),1.);
#include <tonemapping_fragment>
vec3 g=gl_FragColor.rgb;float l=dot(g,vec3(.3,.6,.1));g=mix(vec3(l),g,1.05-low*.75);g=mix(g,vec3(.35,.01,.0),smoothstep(.1,.5,r)*hurt*.75);gl_FragColor=vec4(g,1.);
#include <colorspace_fragment>
gl_FragColor.rgb+=(fract(sin(dot(u*vec2(917.,613.)+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;}`;
export class Post {
  constructor(r, { ao, ssr }) {
    this.r = r; this.fx = true; const small = r.extensions.has('EXT_color_buffer_float'), T = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: small ? THREE.UnsignedInt101111Type : THREE.HalfFloatType, format: small ? THREE.RGBFormat : THREE.RGBAFormat, depthBuffer: false, ...o });
    this.main = T({ depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.soft = [T(), T()]; this.glow = [T(), T(), T(), T()];
    const V = this.V = { dt: val(this.main.depthTexture), ip: val(new THREE.Matrix4()), nf: val(new THREE.Vector2()) };
    this.shade = mat(SHADE(ao, ssr), { ...V, t: val(this.main.texture), g: val(this.soft[1].texture), pm: val(new THREE.Matrix4()), cw: val(new THREE.Matrix4()), px: val(new THREE.Vector2()), vOn: val(0), vA: VOL.u.vA, vD: VOL.u.vD, vO: VOL.u.vO, vSz: VOL.u.vSz, vWet: VOL.u.vWet });
    this.down = mat(DOWN(), { t: val(null), px: val(new THREE.Vector2()) }); this.bright = mat(BRIGHT, { t: val(null) }); this.up = mat(UP, { t: val(null), px: val(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true });
    this.last = mat(LAST, { ...V, t: val(this.main.texture), e: val(this.half.texture), b: val(this.glow[0].texture), px: val(new THREE.Vector2()), hx: val(new THREE.Vector2()), hurt: val(0), low: val(0), time: val(0), fx: val(1), gain: val(.3) }); this.last.toneMapped = true; this.q = new FullScreenQuad();
  }
  size(w, h) { const s = (t, k) => t.setSize(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k))); this.main.setSize(w, h); s(this.half, 2); s(this.soft[0], 2); s(this.soft[1], 4); this.glow.forEach((t, i) => s(t, 4 << i)); this.shade.uniforms.px.value.set(1 / w, 1 / h); this.last.uniforms.px.value.set(1 / w, 1 / h); this.last.uniforms.hx.value.set(2 / w, 2 / h); }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.q.render(this.r); }
  render(S, cam) {
    const r = this.r, V = this.V, px = t => [.5 / t.width, .5 / t.height], D = this.down.uniforms, U = this.up.uniforms; r.setRenderTarget(this.main); r.render(S, cam); const auto = r.autoClear; V.ip.value.copy(cam.projectionMatrixInverse); V.nf.value.set(cam.near, cam.far);
    let from = this.main; for (const t of this.soft) { D.t.value = from.texture; D.px.value.set(...px(from)).multiplyScalar(from === this.main ? 1 : 1.5); this.pass(this.down, t); from = t; }
    if (this.fx) { const u = this.shade.uniforms; u.pm.value.copy(cam.projectionMatrix); u.cw.value.copy(cam.matrixWorld); u.vOn.value = VOL.on ? 1 : 0; this.pass(this.shade, this.half); }
    this.bright.uniforms.t.value = this.soft[1].texture; this.pass(this.bright, this.glow[0]); const G = this.glow; for (let i = 1; i < G.length; i++) { D.t.value = G[i - 1].texture; D.px.value.set(1 / G[i - 1].width, 1 / G[i - 1].height); this.pass(this.down, G[i]); }
    r.autoClear = false; for (let i = G.length - 1; i > 0; i--) { U.t.value = G[i].texture; U.px.value.set(1 / G[i].width, 1 / G[i].height); this.pass(this.up, G[i - 1]); }
    this.last.uniforms.fx.value = this.fx ? 1 : 0; this.pass(this.last, null); r.autoClear = auto;
  }
  dispose() { this.main.depthTexture.dispose(); for (const t of [this.main, this.half, ...this.soft, ...this.glow]) t.dispose(); for (const m of [this.shade, this.down, this.bright, this.up, this.last]) m.dispose(); this.q.dispose(); }
}
