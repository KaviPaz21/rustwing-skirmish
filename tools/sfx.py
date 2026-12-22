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
wr('pistol',mix(.7,(pis,.8,0),(pitch(mag,.85),.6,0),(boom(160,60,.18),.5,0),(tail(.6,1400,9),.10,.01)),drive=1.2)
wr('smg',mix(.5,(pitch(blk,1.12),.9,0),(pis,.5,0),(boom(190,80,.12),.4,0),(tail(.45,1800,12),.10,.01)),drive=1.4)
wr('ak',mix(1.1,(pitch(big,.86),1,0),(mag,.4,0),(boom(140,46,.28),.7,0),(tail(1.,1100,5),.16,.015)),drive=1.8)
wr('m4',mix(1.,(pitch(big,1.08),1,0),(blk,.4,0),(boom(170,60,.2),.5,0),(tail(.9,1700,6),.14,.012)),drive=1.6)
wr('sniper',mix(2.4,(pitch(big,.68),1,0),(mag,.5,0),(boom(120,34,.5),.9,0),(tail(2.2,800,2.1),.22,.03)),drive=2)
wr('shotgun',mix(1.5,(pitch(big,.74),1,0),(pitch(blk,.7),.6,0),(boom(130,38,.4),1,0),(tail(1.3,900,4),.2,.015)),drive=2.2)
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
