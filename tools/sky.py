import subprocess,numpy as np,json
from PIL import Image
def rd(b):
    i=b.index(b'\n\n')+2;e=b.index(b'\n',i);h,w=int(b[i:e].split()[1]),int(b[i:e].split()[3]);d=np.frombuffer(b,np.uint8)[e+1:];o=np.zeros((h,w,4),np.uint8);p=0;d=d.tobytes()
    for y in range(h):
        p+=4
        for c in range(4):
            x=0;row=bytearray()
            while len(row)<w:
                n=d[p];p+=1
                if n>128: row+=d[p:p+1]*(n-128);p+=1
                else: row+=d[p:p+n];p+=n
            o[y,:,c]=np.frombuffer(row,np.uint8)
    f=np.ldexp(1.,o[...,3].astype(int)-136);return (o[...,:3]*f[...,None]).astype(np.float32)
def wr(f,a):
    h,w=a.shape[:2];m=a.max(2);e=np.zeros_like(m,int);fr,ex=np.frexp(np.maximum(m,1e-9));s=fr*256/np.maximum(m,1e-9);o=np.dstack([np.clip(a*s[...,None],0,255),ex+128]).astype(np.uint8);o[m<1e-8]=0
    open(f,'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n'%(h,w)+o.tobytes())
J={}
for n,k in (('kloofendal_48d_partly_cloudy_puresky','day'),('qwantani_late_afternoon_puresky','dusk'),('kloofendal_misty_morning_puresky','mist')):
    a=rd(subprocess.run(['git','-C','/root/ext/polyhaven-hdris-pure-skies','show',f'HEAD:{n}/{n}_2k.hdr'],capture_output=True).stdout);h,w=a.shape[:2];l=a.sum(2)
    y,x=np.unravel_index(l.argmax(),l.shape);th=(y+.5)/h*np.pi;ph=(x+.5)/w*2*np.pi
    sky=np.median(a[:h//2],axis=(0,1));J[k]={'sun':[float(-np.cos(ph)*np.sin(th)),float(np.cos(th)),float(-np.sin(ph)*np.sin(th))],'peak':float(l.max()),'median':sky.tolist(),'horizon':a[int(h*.47):h//2].mean((0,1)).tolist()}
    e=np.minimum(a,12*np.median(l)/3).reshape(128,h//128,256,w//256,3).mean((1,3));g=e[56:64].mean((0,1))*.5+e[:64].mean((0,1))*.5;y=np.arange(64)[:,None,None]/63;e[64:]=e[63:64]*(1-np.minimum(1,y*6))+g*np.array({'day':[.3,.29,.2],'dusk':[.5,.36,.24],'mist':[.27,.28,.2]}[k])*np.minimum(1,y*6);wr(f'public/assets/sky_{k}.hdr',e)
    s=1/np.percentile(a[:h//2],97);J[k]['bg']=float(1/s);u=np.clip(a[:h//2+16]*s,0,1);Image.fromarray((np.where(u<.0031308,u*12.92,1.055*u**(1/2.4)-.055)*255).astype(np.uint8)).save(f'public/assets/sky_{k}.webp',quality=90);Image.fromarray((u**.45*255).astype(np.uint8)).resize((900,232)).save(f'/tmp/shots/s_{k}.png')
json.dump(J,open('public/assets/sky.json','w'));print(json.dumps(J,indent=0))
s=Image.new('RGB',(900,700));[s.paste(Image.open(f'/tmp/shots/s_{k}.png'),(0,i*233)) for i,k in enumerate(J)];s.save('/tmp/shots/sky.jpg')
# the day picture is a little too purple for this scene
p='public/assets/sky_day.webp';a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32);l=a@np.array([.3,.59,.11],np.float32);b=l[...,None]*.26+a*.74;b[...,1]+=(a[...,2]-a[...,0]).clip(0)*.07;Image.fromarray((b*.94+11.5).clip(0,255).astype(np.uint8)).save(p,quality=90)
