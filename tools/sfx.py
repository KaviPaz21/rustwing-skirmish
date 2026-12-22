"""Cuts and layers the CC0 recordings into the game's sound set."""
import subprocess,numpy as np,os,glob
S='/tmp/snd/';O='public/assets/s/';os.makedirs(O,exist_ok=True);R=44100;rng=np.random.default_rng(1)
def rd(f,a=0,d=None):
    c=['ffmpeg','-nostdin','-v','error','-i',S+f,'-ac','1','-ar',str(R),'-f','f32le','-'];x=np.frombuffer(subprocess.run(c,capture_output=True).stdout,np.float32).copy();x=x[int(a*R):];return x[:int(d*R)] if d else x
def cut(x,n,d):
    # nth loud onset
    e=np.abs(x);th=e.max()*.45;i=0;k=0
    while True:
        j=i+np.argmax(e[i:]>th)
        if k==n:return x[max(0,j-60):j+int(d*R)].copy()
        k+=1;i=j+int(.28*R)
def pitch(x,r):n=int(len(x)/r);return np.interp(np.arange(n)*r,np.arange(len(x)),x)
def lp(x,f):
    X=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/R);return np.fft.irfft(X/(1+(q/f)**4)**.5,len(x))
def mix(d,*p):
    o=np.zeros(int(d*R))
    for x,g,t in p:i=int(t*R);n=min(len(x),len(o)-i);o[i:i+n]+=x[:n]*g
    return o
def tail(d,f,k):t=np.arange(int(d*R))/R;return lp(rng.normal(size=len(t)),f)*np.exp(-t*k)*np.minimum(1,t*60)*8
def boom(f0,f1,d):t=np.arange(int(d*R))/R;return np.sin(2*np.pi*(f1*t+(f0-f1)*(1-np.exp(-t*28))/28))*np.exp(-t*(5/d))
nm=lambda x,p=.95:x/np.abs(x).max()*p
def wr(n,x,p=.95,fade=.04,drive=0):
    x=nm(x,1);x=np.tanh(x*(1+drive))if drive else x;k=int(fade*R);x[-k:]*=np.linspace(1,0,k)
    subprocess.run(['ffmpeg','-nostdin','-y','-v','error','-f','f32le','-ar',str(R),'-ac','1','-i','-','-b:a','96k',O+n+'.mp3'],input=nm(x,p).astype(np.float32).tobytes())
u,m,p,b=[rd('gunshots/'+f+'.wav') for f in('Unkown','22 Magnum','22 Pistol','Black Powder')]
big=nm(cut(u,0,1.1));mag=nm(cut(m,0,.8));pis=nm(cut(p,0,.6));blk=nm(cut(b,1,.7))
# every shot is four layers: the crack, the body of the blast, a deep thump you feel, and the echo rolling away
def shot(n,d,body,thump,echo,drive,p=.97):
    f0,f1,td,tg=thump;ef,ek,eg=echo;t=np.arange(int(.012*R))/R;crack=rng.normal(size=len(t))*np.exp(-t*420)
    slap=lp(sum(np.concatenate([np.zeros(int(o*R)),nm(body[0][0])*g]+[np.zeros(1)])[:int(d*R)] if len(body[0][0])+int(o*R)>=int(d*R) else np.pad(np.concatenate([np.zeros(int(o*R)),nm(body[0][0])*g]),(0,int(d*R)-len(body[0][0])-int(o*R))) for o,g in((.09,.16),(.17,.1),(.29,.06))),1500)
    wr(n,mix(d,*[(x,g,0) for x,g in body],(crack,.5,0),(boom(f0,f1,td),tg,0),(slap,1,0),(tail(d*.95,ef,ek),eg,.012)),p,drive=drive,fade=.08)
shot('pistol',.9,[(pis,.8),(pitch(mag,.85),.6)],(170,58,.22,.75),(1400,7,.11),1.8)
shot('colt',1.,[(pitch(pis,.8),.8),(pitch(mag,.72),.8)],(150,48,.28,.95),(1200,6,.13),2.2)
shot('magnum',1.4,[(pitch(big,.95),.9),(pitch(mag,.62),.9)],(140,40,.36,1.1),(1000,4,.18),2.6)
shot('smg',.6,[(pitch(blk,1.12),.9),(pis,.5)],(190,75,.14,.6),(1800,10,.10),1.8)
shot('pdw',.6,[(pitch(pis,1.18),.9),(pitch(blk,1.3),.5)],(210,85,.12,.55),(2200,11,.10),1.6)
shot('ak',1.3,[(pitch(big,.84),1),(mag,.45)],(140,42,.32,1.),(1100,4.4,.18),2.4)
shot('m4',1.2,[(pitch(big,1.05),1),(blk,.45)],(165,52,.26,.8),(1700,5,.16),2.2)
shot('dmr',1.7,[(pitch(big,.9),1),(pitch(mag,.8),.5)],(140,40,.36,1.),(1300,3.4,.2),2.4)
shot('lever',1.8,[(pitch(big,.72),1),(pitch(blk,.7),.6)],(125,36,.42,1.15),(950,3,.22),2.6)
shot('sniper',2.6,[(pitch(big,.64),1),(mag,.5)],(118,32,.55,1.2),(800,2,.25),2.6)
shot('heavy',3.2,[(pitch(big,.5),1),(pitch(mag,.55),.6)],(105,26,.8,1.6),(620,1.6,.32),3.4)
shot('shotgun',1.7,[(pitch(big,.72),1),(pitch(blk,.68),.7)],(125,34,.45,1.3),(900,3.4,.22),2.8)
shot('sawn',1.8,[(pitch(big,.62),1),(pitch(blk,.58),.8)],(115,30,.5,1.5),(850,3.2,.24),3.2)
wr('rpg',mix(1.8,(pitch(blk,.5),.8,0),(tail(1.5,2600,2.6),.9,.01),(boom(110,30,.5),1.1,0)),drive=2.2)
wr('hiss',mix(3,(tail(2.9,5200,1.1),1,0)),.7);wr('bang',mix(2,(pitch(blk,1.3),1,0),(big,.8,0),(boom(220,60,.25),.9,0),(tail(1.8,3000,3),.2,.01)),drive=2.6)
t=np.arange(int(2.6*R))/R;wr('ring',np.sin(2*np.pi*3450*t)*np.exp(-t*1.5)*.6+np.sin(2*np.pi*3462*t)*np.exp(-t*1.2)*.4,.5)
t=np.arange(int(.75*R))/R;sl=rng.normal(size=len(t))*np.minimum(1,t*30)*np.exp(-t*4.2);wr('slide',lp(sl,1500)-lp(sl,260)+.5*lp(sl,500),.75)
t=np.arange(int(.34*R))/R;cl=rng.normal(size=len(t))*np.sin(np.pi*t/.34)**2*(1+.6*np.sin(t*90));wr('cloth',lp(cl,2300)-lp(cl,420),.6)
wr('plate',mix(.6,(nm(rd('metal-impact-sounds/thud2.wav')),.7,0),(nm(rd('metal-impact-sounds/clink3.wav',0,.5)),.35,.05),(lp(cl,2500),.6,.0)),.8)
wr('distant',lp(mix(1.8,(pitch(big,.6),.6,0),(tail(1.7,500,2.6),.5,.01)),900))
e1=nm(rd('explosions-4/explosion1_0.ogg'));wr('explosion',mix(3.6,(e1,1,0),(nm(rd('explosion-8/explosion_1.wav')),.5,0),(boom(90,24,1.2),1,0),(tail(3.4,420,1.5),.35,.02)),drive=2)
for i in range(6):wr(f'step{i}',rd(f'footsteps-0/0{i+1}-footstep'+('_0' if i==0 else '')+'.ogg',0,.5),.8)
for i,k in enumerate((2,5,8,11)):wr(f'metal{i}',rd(f'metal-footsteps-on-concrete/metal_steps_48k24b/metal_steps_{k:02d}.wav',0,.5),.8)
wr('reload_rifle',rd('gun-reload-sounds/assaultriflereload1_0.wav'));wr('reload_pistol',rd('handgun-reload-sound-effect/reload.wav'));wr('reload_smg',rd('gun-reload-sounds/gunreload1.wav'))
G='shotgun-reload-sound-effects/shotgunsounds/ShotgunSounds/';wr('rack',rd(G+'Rack.mp3'));wr('shell',rd(G+'Shell in Chamber.mp3',0,.7));wr('bolt',rd('gun-reload-sounds/shotguncock_0.wav'))
w=rd('mild-wind-background-noise/wind background noise 2.wav',4,22);k=2*R;w[:k]=w[:k]*np.linspace(0,1,k)+w[-k:]*np.linspace(1,0,k);wr('wind',w[:-k],.6,.001)
wr('alarm',rd('alarm-1/alarm_2.ogg'),.8,.01);wr('radio',rd('radio-noise-1/radio_noise_loop.wav',0,1.2),.5)
for i,f in enumerate(sorted(glob.glob(S+'pain-sounds-by-emopreben/painsounds/*.ogg'))):wr(f'pain{i}',rd(f[len(S):]),.85)
for i,f in enumerate(('clink1_0','clink3','bing1')):wr(f'hitmetal{i}',rd(f'metal-impact-sounds/{f}.wav',0,.6),.8)
for i,f in enumerate(('thud2','thud3')):wr(f'thud{i}',rd(f'metal-impact-sounds/{f}.wav'),.85)
c=sorted(glob.glob(S+'10-clicks-and-switches/**/*.*',recursive=True));wr('click',rd(c[0][len(S):],0,.4),.7);wr('switch',rd(c[4][len(S):],0,.6),.8)
