"""What soldiers shout to each other, spoken by the Kokoro model and roughened as if shouted across a yard. One file per voice, with the times of every line in src/client/barks.js.
usage: python3 tools/barks.py <folder with kokoro-v1.0.int8.onnx and voices-v1.0.bin>"""
import sys, json, subprocess, numpy as np
from kokoro_onnx import Kokoro
D = sys.argv[1]; K = Kokoro(D + '/kokoro-v1.0.int8.onnx', D + '/voices-v1.0.bin'); R = 24000
SHOUT = {'contact': ['Contact! Contact!', 'There he is! Open fire!', 'Enemy in sight!', 'Over there! Shoot him!'], 'cover': ['Taking cover!', 'Get to cover!', 'Get down! Get down!'], 'flank': ["I'm going around him!", 'Cover me! Moving!', 'Go left! Go left!', 'Take the right side!'], 'push': ['Push forward! Go, go!', "He's hurt! Move in!"], 'reload': ['Reloading! Cover me!', 'Changing magazine!', "I'm empty!"], 'nade': ['Throwing grenade!', 'Grenade out!'], 'run': ['Grenade! Get back!', 'Grenade! Run!'], 'hit': ["I'm hit! I'm hit!", 'He got me!', 'My leg! My leg!'], 'down': ['Man down! Man down!', 'We lost one!', 'He killed him!'], 'pin': ['Keep him pinned!', "Don't let him move!"], 'back': ['Fall back! Fall back!', 'I need help here!'], 'body': ['Body here! Sound the alarm!', "He's dead! Somebody is in here!"], 'lost': ['Where did he go?', 'I lost him! Spread out!', "I can't see him!"]}
TALK = {'what': ['What was that?', 'Did you hear that?', "Who's there?", 'Hm? Something moved.'], 'clear': ['It was nothing.', 'All clear. Back to your post.', 'Must have been the wind.'], 'search': ["He's close. Stay together.", 'Check that corner.', 'Watch the doors.', 'Slowly. Eyes open.'], 'chat': ['Long shift today.', 'Is there any coffee left?', 'They changed the guard list again.', 'My brother is getting married next week.', 'Did you hear the convoy last night?', 'I have not slept since Tuesday.', 'Keep your voice down. The officer is near.', 'Yes. I heard the same.', 'You are not serious.', 'Tell me about it.']}
def lp(x, f, hi=False):
    X = np.fft.rfft(x); q = np.fft.rfftfreq(len(x), 1 / R); H = 1 / np.sqrt(1 + (q / f) ** 4); return np.fft.irfft(X * ((1 - H) if hi else H), len(x))
def say(v, t, shout, r):
    x, sr = K.create(t, voice=v, speed=1.16 if shout else 1.0, lang='en-us'); x = np.asarray(x, float); e = np.abs(x) > .012; i = np.flatnonzero(e); x = x[max(0, i[0] - 400):i[-1] + 1600]; k = r * (1.07 if shout else 1); x = np.interp(np.arange(int(len(x) / k)) * k, np.arange(len(x)), x); x /= np.abs(x).max()
    if shout: x = lp(x, 260, True); x = np.tanh(x * 4.2) * .8 + lp(np.tanh(x * 9), 1500, True) * .22; n = np.random.default_rng(3).normal(size=len(x)); w = np.sqrt(np.convolve(x * x, np.ones(480) / 480, 'same')); x += lp(n, 1800, True) * w * .05
    x = lp(x, 7500); x[-900:] *= np.linspace(1, 0, 900); return x / np.abs(x).max() * (.95 if shout else .8)
out = {}
for n, (v, r) in enumerate([('am_fenrir', 1), ('am_onyx', .97), ('bm_george', 1.0), ('am_michael', 1.02)]):
    P = []; t = 0; M = {}
    for S, sh in ((SHOUT, 1), (TALK, 0)):
        for k, L in S.items():
            for line in L: x = say(v, line, sh, r); M.setdefault(k, []).append([round(t / R, 3), round(len(x) / R, 3)]); P += [x, np.zeros(int(.12 * R))]; t += len(x) + int(.12 * R)
    y = np.concatenate(P).astype(np.float32); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-b:a', '56k', f'public/assets/s/bark{n}.mp3'], input=y.tobytes(), check=True); out[n] = M; print(v, round(len(y) / R, 1), 's')
open('src/client/barks.js', 'w').write('// Where each shouted line sits in its file: seconds from the start and how long it lasts. Written by tools/barks.py.\nexport const BARKS = ' + json.dumps([out[i] for i in range(len(out))], separators=(',', ':')) + ';\n')
