"""Repaints the Rocketbox soldier textures: no real flags, names or unit badges, and one uniform colour per side."""
from PIL import Image,ImageFilter
import numpy as np
T='/tmp/rb/t/';O='/tmp/rb/o/';import os;os.makedirs(O,exist_ok=True)
def patch(a,box,src):
    x0,y0,x1,y1=[int(v*len(a)/1000) for v in box];sx,sy=[int(v*len(a)/1000) for v in src];h,w=y1-y0,x1-x0
    p=a[sy:sy+h,sx:sx+w].copy();m=Image.new('L',(w,h),0);b=max(4,w//14);m.paste(255,(b,b,w-b,h-b));m=np.asarray(m.filter(ImageFilter.GaussianBlur(b*.6)))[...,None]/255.
    a[y0:y1,x0:x1]=a[y0:y1,x0:x1]*(1-m)+p*m
def tone(a,lo,mid,hi,mask=None):
    f=a.astype(np.float32);l=f.mean(2)/255;g=np.stack([np.interp(l,[0,.22,.42,.68,1],[0,lo[k],mid[k],hi[k],min(255,hi[k]*1.35)]) for k in range(3)],2)
    sat=(f.max(2)-f.min(2))/(f.max(2)+1);k=np.clip((.42-sat)*8,0,1)[...,None]  # leave skin, leather and rubber alone
    return (f*(1-k)+g*k).astype(np.uint8)
C={'sm002':((22,26,16),(62,70,38),(118,112,74)),'sm004':((52,42,28),(128,106,74),(196,172,130))}
B={'sm002':[((138,525,208,635),(150,700)),((790,530,875,635),(800,680)),((465,350,535,378),(465,300)),((548,920,590,960),(500,790))],
   'sm004':[((125,490,215,600),(80,60)),((785,500,875,600),(800,40)),((468,350,535,378),(468,300)),((548,928,590,968),(500,790))]}
for s in C:
    a=np.asarray(Image.open(T+s+'_body_color_acu.tga').convert('RGB')).copy()
    for b,src in B[s]:patch(a,b,src)
    Image.fromarray(tone(a,*C[s])).resize((1024,1024),1).save(O+s+'_body.png')
    for k in('equipment','helmet'):
        i=Image.open(T+f'{s}_{k}_color_acu.tga').convert('RGB');print(i.size);Image.fromarray(tone(np.asarray(i),*C[s])).resize((512,512),1).save(O+f'{s}_{k}.png')
    Image.open(T+s+'_head_color.tga').convert('RGB').resize((512,512),1).save(O+s+'_head.png')
    for k,z in(('body',1024),('equipment',512),('helmet',512),('head',512)):Image.open(T+f'{s}_{k}_normal.tga').convert('RGB').resize((z,z),1).save(O+f'{s}_{k}_n.png')
s=Image.new('RGB',(2000,1000))
for i,n in enumerate(C):
    s.paste(Image.open(O+n+'_body.png').resize((660,660)),(i*1000,0));s.paste(Image.open(O+n+'_equipment.png').resize((330,330)),(i*1000+665,0));s.paste(Image.open(O+n+'_helmet.png').resize((330,330)),(i*1000+665,335));s.paste(Image.open(O+n+'_head.png').resize((330,330)),(i*1000,665))
s.save('/tmp/rb/b.jpg')
