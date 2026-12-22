"""Repaints the orange wood in the rifle's colour picture as worn, oiled walnut with grain. Run once on public/assets/g_ak.glb. Needs numpy and Pillow."""
import json,struct,io,sys
import numpy as np
from PIL import Image,ImageFilter
p=sys.argv[1];d=open(p,'rb').read();n=struct.unpack('<I',d[12:16])[0];j=json.loads(d[20:20+n]);b=bytearray(d[28+n:])
k=next(i for i in j['images'] if 'Albedo' in i['name'] and 'AK' in i['name']);v=j['bufferViews'][k['bufferView']];o=v.get('byteOffset',0);im=Image.open(io.BytesIO(bytes(b[o:o+v['byteLength']]))).convert('RGB');a=np.asarray(im).astype(np.float32)/255;S=a.shape[0]
wood=((a[...,0]-a[...,2])>.2).astype(np.float32);wood=np.asarray(Image.fromarray((wood*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)))/255.
r=np.random.default_rng(4)
def grain(w,h):
    t=sum(np.asarray(Image.fromarray((r.random((max(2,h//l),max(2,w//c)))*255).astype('uint8')).resize((S,S),3)).astype(np.float32)/255*q for w,h,l,c,q in [(w,h,260,5,.5),(w,h,170,2,.3),(w,h,500,26,.35)]);return (t-t.min())/(t.max()-t.min())
g=grain(S,S);x=np.where((np.arange(S)[None,:]>300)&(np.arange(S)[None,:]<600),g.T,g);lum=a@np.array([.3,.6,.1],np.float32);lum=lum/(lum[wood>.9].mean())
c=np.array([.17,.075,.035])[None,None]*(1-x[...,None])+np.array([.46,.245,.12])[None,None]*x[...,None];c=c*np.clip(lum,.45,1.35)[...,None]
out=a*(1-wood[...,None])+c*wood[...,None];q=io.BytesIO();Image.fromarray((np.clip(out,0,1)*255).astype('uint8')).save(q,'WEBP',quality=88,method=5);w=q.getvalue()
if len(w)>v['byteLength']:
    while len(b)%4:b.append(0)
    v['byteOffset']=len(b);b+=w
else:b[o:o+len(w)]=w
v['byteLength']=len(w);k['mimeType']='image/webp'
while len(b)%4:b.append(0)
j['buffers'][0]['byteLength']=len(b);t=json.dumps(j,separators=(',',':')).encode();t+=b' '*(-len(t)%4)
open(p,'wb').write(b'glTF'+struct.pack('<II',2,20+len(t)+8+len(b))+struct.pack('<I',len(t))+b'JSON'+t+struct.pack('<I',len(b))+b'BIN\0'+bytes(b));Image.fromarray((np.clip(out,0,1)*255).astype('uint8')).resize((500,500)).save('/tmp/ak.jpg')
