"""Cuts the 446k-triangle Poly Haven fir down to a game tree: a random subset of its own twig cards, enlarged to keep the crown full."""
import sys,json,struct,numpy as np
sys.path.insert(0,'/tmp/as');from tree import j,acc
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from PIL import Image
D='/tmp/as/fir_tree_01/textures/';O='/tmp/as/out/';import os;os.makedirs(O,exist_ok=True)
nor=np.asarray(Image.open(D+'fir_tree_01_twig_nor_gl_1k.jpg').convert('RGB')).astype(int);dif=np.asarray(Image.open(D+'fir_tree_01_twig_diff_1k.jpg').convert('RGB'))
d=np.abs(nor-np.array([115,115,232])).sum(2);a=np.clip((d-26)*6,0,255).astype(np.uint8)
Image.fromarray(np.dstack([dif,a])).save(O+'twig.png')
def prim(m,name):
    for p in m['primitives']:
        if j['materials'][p['material']]['name'].startswith('fir_tree_01_'+name):
            A=p['attributes']
            if 'TEXCOORD_0' not in A: return acc(A['POSITION']),acc(A['NORMAL']),None,acc(p['indices']).ravel().reshape(-1,3)
            return acc(A['POSITION']),acc(A['NORMAL']),acc(A['TEXCOORD_0']),acc(p['indices']).ravel().reshape(-1,3)
def comps(P,I):
    # weld by position so split cards stay whole
    _,w=np.unique(P.round(5),axis=0,return_inverse=True);w=w.ravel();J=w[I];n=w.max()+1
    c,l=connected_components(coo_matrix((np.ones(len(I)*2),(np.r_[J[:,0],J[:,1]],np.r_[J[:,1],J[:,2]])),shape=(n,n)),False);return c,l[w]
def ao(P,h0,h1):
    r=np.hypot(P[:,0],P[:,2]);t=np.clip((P[:,1]-h0)/(h1-h0),0,1);R=np.interp(t,[0,.15,.5,1],[2.6,2.9,1.9,.3]);return np.clip(.38+.62*(r/R)**1.1+.1*t,0,1)
def out(f,parts):
    js={'asset':{'version':'2.0'},'buffers':[],'bufferViews':[],'accessors':[],'meshes':[],'nodes':[],'scenes':[{'nodes':[]}],'scene':0,'materials':[]};b=b''
    def add(x,ty):
        nonlocal b
        x=np.ascontiguousarray(x);b+=b'\0'*(-len(b)%4);js['bufferViews'].append({'buffer':0,'byteOffset':len(b),'byteLength':x.nbytes});b+=x.tobytes()
        ac={'bufferView':len(js['bufferViews'])-1,'componentType':{'f':5126,'u':5125}[x.dtype.kind],'count':len(x),'type':ty}
        if ty=='VEC3':ac['min']=x.min(0).tolist();ac['max']=x.max(0).tolist()
        js['accessors'].append(ac);return len(js['accessors'])-1
    for n,(P,N,U,I,C) in parts.items():
        i=len(js['meshes']);js['materials'].append({'name':n});col=np.repeat(C[:,None],3,1).astype(np.float32)
        js['meshes'].append({'name':n,'primitives':[{'attributes':{'POSITION':add(P.astype(np.float32),'VEC3'),'NORMAL':add(N.astype(np.float32),'VEC3'),'TEXCOORD_0':add(U.astype(np.float32),'VEC2'),'COLOR_0':add(col,'VEC3')},'indices':add(I.ravel().astype(np.uint32),'SCALAR'),'material':i}]})
        js['nodes'].append({'mesh':i,'name':n});js['scenes'][0]['nodes'].append(i)
    js['buffers']=[{'byteLength':len(b)}];s=json.dumps(js).encode();s+=b' '*(-len(s)%4);b+=b'\0'*(-len(b)%4)
    open(f,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(b))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(b),b'BIN\0')+b)
def sub(P,N,U,I,keep):
    I=I[keep];u,i=np.unique(I,return_inverse=True);return P[u],N[u],U[u],i.reshape(-1,3),u
m=j['meshes'][1];P,N,U,I=prim(m,'twig')
# the source stores this crown as a triangle soup of small cards, so label cards by connected faces
c,l=connected_components(coo_matrix((np.ones(len(I)*2,np.int8),(np.r_[I[:,0],I[:,1]],np.r_[I[:,1],I[:,2]])),shape=(len(P),len(P))),False)
cnt=np.bincount(l,minlength=c);cen=np.stack([np.bincount(l,P[:,k],minlength=c)/cnt for k in range(3)],1);h0,h1=P[:,1].min(),P[:,1].max();sz=np.bincount(l[I[:,0]],minlength=c);print('cards',c,h0,h1,np.percentile(sz,[1,50,99]))
T,TN,TU,TI=prim(m,'trunk');v=T[TI];keep=(np.hypot(v[:,:,0],v[:,:,2]).max(1)<np.interp(v[:,:,1].min(1),[0,.6,14],[.42,.34,.3]));TI=TI[keep] # drop the scanned leaf litter around the base
def tr(P,N,U,I):return (P,N,U,I,np.full(len(P),.8,np.float32))
trunk=tr(T,TN,TU,TI);br=prim(m,'bark');bark=tr(*br);print('trunk',len(TI),'bark',len(br[3]))
rng=np.random.default_rng(4)
def lod(n,scale,f):
    small=np.where(sz<=np.percentile(sz,95))[0];r=np.hypot(cen[small,0],cen[small,2]);w=.3+r;pick=rng.choice(small,n,False,w/w.sum());ok=np.zeros(c,bool);ok[pick]=1
    p,nn,u,i,src=sub(P,N,U,I,ok[l[I[:,0]]]);C=cen[l[src]]
    q=C+(p-C)*scale;d=q-np.c_[np.zeros(len(q)),q[:,1]-.9,np.zeros(len(q))];d/=np.linalg.norm(d,axis=1)[:,None]
    nn=nn*.35+d*.65;nn/=np.linalg.norm(nn,axis=1)[:,None];out(f,{'trunk':trunk,'bark':bark,'twig':(q,nn,u,i,ao(q,h0,h1))});print(f,len(i))
lod(5600,4.5,O+'fir_lod0.glb');lod(45000,1.75,O+'fir_full.glb')
