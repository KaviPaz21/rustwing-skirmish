"""Repaints the Rocketbox people used in the campaign: badges, flags and name tapes go, uniforms get their own colours. Input folders come from people.sh."""
from PIL import Image,ImageFilter
import numpy as np,glob,os,sys
S=sys.argv[1]
def patch(a,box,src):
    x0,y0,x1,y1=[int(v*len(a)/1000) for v in box];sx,sy=[int(v*len(a)/1000) for v in src];h,w=y1-y0,x1-x0
    p=a[sy:sy+h,sx:sx+w].copy();m=Image.new('L',(w,h),0);b=max(3,min(w,h)//6);m.paste(255,(b,b,w-b,h-b));m=np.asarray(m.filter(ImageFilter.GaussianBlur(b*.6)))[...,None]/255.
    a[y0:y1,x0:x1]=a[y0:y1,x0:x1]*(1-m)+p*m
def tone(a,lo,mid,hi,top=1.,keep=.42):
    f=a.astype(np.float32);l=np.clip(f.mean(2)/255/top,0,1);g=np.stack([np.interp(l,[0,.22,.42,.68,1],[0,lo[k],mid[k],hi[k],min(255,hi[k]*1.35)]) for k in range(3)],2)
    sat=(f.max(2)-f.min(2))/(f.max(2)+1);k=np.clip((keep-sat)*8,0,1)[...,None]
    return (f*(1-k)+g*k).astype(np.uint8)
P={'Military_Male_05':[((125,500,215,620),(100,650)),((785,500,875,620),(810,650)),((400,540,470,575),(400,640)),((470,570,530,630),(560,650))],
 'Police_Male_04':[((120,440,195,490),(120,520)),((825,440,890,490),(830,520)),((375,490,470,535),(375,330)),((530,540,640,630),(480,250)),((325,515,365,570),(330,610)),((620,515,670,570),(400,260))]}
T={'Military_Male_05':((30,30,18),(82,80,48),(146,136,92)),'Pilot_Male_01':((52,54,32),(104,102,66),(170,160,112),.42),'Male_Adult_10':None}
for d in sorted(os.listdir(S)):
    q=os.path.join(S,d)
    if not os.path.isdir(q):continue
    for f in glob.glob(q+'/*.tga'):
        k='_'.join(os.path.basename(f)[:-4].split('_')[1:]).replace('_acu','');i=Image.open(f);col=k.endswith('_color')
        a=np.asarray(i.convert('RGBA' if 'opacity' in k else 'RGB')).copy()
        if k=='body_color':
            for b,s in P.get(d,[]):patch(a,b,s)
            if T.get(d):a=tone(a,*T[d])
            if d=='Male_Adult_10':h=a.astype(np.float32);r=(h[...,0]>h[...,1]*1.8)[...,None]&(h.max(2)<200)[...,None];a=np.where(r,(h.max(2)[...,None]*np.array([.62,.55,.42])).astype(np.uint8),a)
        if k=='head_color' and d=='Military_Male_05':a=tone(a,(30,30,18),(82,80,48),(146,136,92),1.,.2)
        z={'body':1024,'head':512,'helmet':256,'opacity':256,'stetoskop':128}.get(k.split('_')[0],256);Image.fromarray(a).resize((z,z),1).save(f'{q}/{k}.png')
    print(d,[os.path.basename(x) for x in glob.glob(q+'/*.png')])
