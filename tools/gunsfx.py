"""Cuts the Free Firearm Sound Library (Ben Jaszczak, CC0) into the game's shots, reloads and actions, and makes the small sounds around them.
usage: python3 -I tools/gunsfx.py <library folder> <folder with the older CC0 sounds> <output folder>"""
import subprocess, sys, os, glob, numpy as np
LIB, OLD, OUT = sys.argv[1:4]; R = 44100; rng = np.random.default_rng(7); FILES = {os.path.basename(f): f for f in glob.glob(LIB + '/*/*/*.wav')}; memo = {}
def rd(n, ch=2):
    k = (n, ch)
    if k not in memo:
        f = FILES.get(n) or OLD + '/' + n
        memo[k] = np.frombuffer(subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', f, '-ac', str(ch), '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).astype(np.float64)
    return memo[k]
def pitch(x, r):
    if r == 1: return x
    n = int(len(x) / r); a = np.arange(n) * r; return np.stack([np.interp(a, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1)
def band(x, lo=0, hi=0, o=2):
    X = np.fft.rfft(x, axis=0); q = np.fft.rfftfreq(len(x), 1 / R)[:, None]; H = np.ones_like(q)
    if hi: H = H / np.sqrt(1 + (q / hi) ** (2 * o))
    if lo: H = H * (1 - 1 / np.sqrt(1 + (q / lo) ** (2 * o)))
    return np.fft.irfft(X * H, len(x), axis=0)
def write(n, x, p=.95, fade=.06, kb=96):
    x = np.atleast_2d(x.T).T.copy(); k = min(len(x), int(fade * R)); x[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5; x *= p / np.abs(x).max()
    subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-b:a', f'{kb}k', f'{OUT}/{n}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
def onset(x, near, w=.12):
    a = max(0, int((near - w) * R)); m = np.abs(x[a:a + int(2 * w * R)]).max(1); return a + int(np.argmax(m > .3 * m.max()))
def take(n, t, d, r=1., pre=.0015, ch=2):
    x = rd(n, ch); i = max(0, onset(x, t) - int(pre * R)); y = pitch(x[i:i + int(d * r * R)], r); k = int(pre * R); y = y.copy(); y[:k] *= np.linspace(0, 1, k)[:, None]; return y / np.abs(y).max()
def mix(d, *p):
    c = max(x.shape[1] for x, _, _ in p); o = np.zeros((int(d * R), c))
    for x, g, t in p: i = int(t * R); n = min(len(x), len(o) - i); o[i:i + n] += x[:n] * g
    return o
def boom(f0, f1, d):
    t = np.arange(int(d * R)) / R; return (np.sin(2 * np.pi * (f1 * t + (f0 - f1) * (1 - np.exp(-t * 26)) / 26)) * np.exp(-t * 5 / d) * np.minimum(1, t * 700))[:, None]
def loud(x): e = np.sort(np.convolve((x ** 2).mean(1), np.ones(2205) / 2205, 'same')); return 20 * np.log10(np.sqrt(e[-2205:].mean()) + 1e-9)
# near takes (file, seconds), takes heard from down the range, takes from far away, length, drive, chest thump (Hz, Hz, s, level), action of the gun after the shot, speed
SHOTS = {
 'pistol': ([('X_39P.wav', t) for t in (1.405, 6.44, 10.66)], [('X_31P.wav', 1.085), ('X_31P.wav', 5.24)], 'X_31P.wav', 1.5, 2.6, (165, 62, .13, .5), ('X_11.wav', .77, .05), 1),
 'colt': ([('A_42P.wav', t) for t in (.94, 5.)], [('A_34P.wav', 1.54), ('A_34P.wav', 6.655)], 'A_34P.wav', 1.7, 2.8, (150, 52, .17, .6), ('A_17.wav', .9, .05), 1),
 'magnum': ([('V_27P.wav', t) for t in (.805, 6.215)], [('V_22P.wav', .67), ('V_22P.wav', 5.505)], 'V_22P.wav', 2.1, 3.6, (135, 42, .26, .9), None, .86),
 'smg': ([('G_31P.wav', t) for t in (.31, 3.5, 6.725)], [('G_20P.wav', .345), ('G_20P.wav', 2.255), ('G_20P.wav', 5.265)], 'G_13.wav', 1.2, 2.5, (170, 68, .10, .45), ('G_10.wav', .4, .04), 1),
 'pdw': ([('P_30P.wav', t) for t in (.965, 4.385, 8.24)], [('P_16P.wav', .29), ('P_16P.wav', 5.25), ('P_16P.wav', 9.045)], 'P_16P.wav', 1.2, 2.5, (185, 74, .09, .4), ('P_8.wav', .95, .04), 1.06),
 'ak': ([('C_28P.wav', t) for t in (.61, 3.255, 6.02)], [('C_31P.wav', .335), ('C_31P.wav', 4.4)], 'C_17.wav', 1.7, 3.2, (145, 48, .2, .75), ('C_14.wav', .5, .05), 1),
 'm4': ([('D_32P.wav', .7), ('D_32P.wav', 5.645)], [('D_24P.wav', .545), ('D_24P.wav', 3.91)], 'D_25.wav', 1.6, 3., (160, 56, .17, .6), ('D_13.wav', .38, .045), 1),
 'dmr': ([('U_14P.wav', t) for t in (3.575, 6.755, 10.21)], [('U_19P.wav', 2.61), ('U_19P.wav', 8.015)], 'U_19P.wav', 2.2, 3.2, (145, 44, .24, .8), ('D_13.wav', 1.22, .06), .97),
 'lever': ([('I_22P.wav', t) for t in (.74, 7.)], [('I_17P.wav', .6), ('I_17P.wav', 6.84)], 'I_17P.wav', 2.4, 3.4, (130, 40, .3, .95), None, .92),
 'sniper': ([('M_21P.wav', t) for t in (1.03, 5.015, 9.155)], [('M_26P.wav', 1.135), ('M_26P.wav', 6.1)], 'M_26P.wav', 2.9, 3.4, (125, 36, .36, 1.), None, .94),
 'heavy': ([('B_24P.wav', 1.305), ('B_24P.wav', 6.73)], [('B_16P.wav', .605), ('B_16P.wav', 5.97)], 'B_16P.wav', 3.4, 4.6, (110, 28, .55, 1.5), ('C_14.wav', 1.3, .09), .72),
 'shotgun': ([('O_21P.wav', t) for t in (.43, 3.465)], [('O_17P.wav', .69), ('O_17P.wav', 3.705)], 'O_17P.wav', 2.2, 3.6, (125, 38, .3, 1.), None, .95),
 'sawn': ([('H_21P.wav', t) for t in (.46, 3.075)], [('H_16P.wav', .605), ('H_16P.wav', 4.115)], 'H_16P.wav', 2.3, 4., (115, 32, .36, 1.2), None, .84),
}
# The library's microphones sat beside the barrel, where the action rings at 1 to 2 kHz and the blast has no floor under it: on its own that is somebody tapping iron.
# So every moment of a recording is pulled towards the balance a blast has a few metres away, wide at the crack, low and full in the body, dull in the echo, and what the microphone missed is put back under it.
EDGE = np.geomspace(45, 16000, 27); MID = np.sqrt(EDGE[1:] * EDGE[:-1]); BAL = [(0, [(45, -5), (90, 0), (400, 0), (1500, -3), (4000, -8), (9000, -15), (16000, -26)]), (.05, [(45, -4), (90, 1), (260, 1), (700, -5), (1800, -13), (5000, -24), (16000, -44)]), (.3, [(45, -14), (110, -3), (320, 0), (800, -6), (1800, -15), (5000, -32), (16000, -60)]), (9, [(45, -18), (110, -5), (320, 0), (800, -8), (1800, -20), (5000, -40), (16000, -70)])]
def shape(x, dark=0., k=.85):
    N, H = 1024, 256; w = np.hanning(N + 1)[:N]; q = np.fft.rfftfreq(N, 1 / R); n = (len(x) + N) // H + 1; P = np.pad(x, ((N, 2 * N), (0, 0))); o = np.zeros_like(P); T0 = [np.interp(np.log(MID), np.log([f for f, _ in c]), [g for _, g in c]) - dark * np.maximum(0, np.log2(MID / 400)) for _, c in BAL]; ts = [t for t, _ in BAL]; B = np.clip(np.digitize(q, EDGE) - 1, 0, 25)
    for i in range(n):
        X = np.fft.rfft(P[i * H:i * H + N] * w[:, None], axis=0); e = np.array([(np.abs(X[B == b]) ** 2).mean() if (B == b).any() else 0 for b in range(26)]); e = np.interp(np.arange(26), np.flatnonzero(e), e[e > 0]) if (e > 0).any() else e + 1e-20
        t = max(0, (i * H - N / 2) / R); j = max(m for m, v in enumerate(ts) if v <= t); f = min(1, (t - ts[j]) / (ts[min(j + 1, len(ts) - 1)] - ts[j] + 1e-9)); g = T0[j] * (1 - f) + T0[min(j + 1, len(ts) - 1)] * f; have = 10 * np.log10(e + 1e-20); d = (g - g.max()) - (have - have.max()); d -= (d * 10 ** (have / 10)).sum() / (10 ** (have / 10)).sum(); d = np.clip(d * k, -34, 20); d = np.convolve(np.pad(d, 1, 'edge'), [.25, .5, .25], 'valid')
        o[i * H:i * H + N] += np.fft.irfft(X * (10 ** (np.interp(np.log(np.maximum(q, 45)), np.log(MID), d) / 20))[:, None], N, axis=0) * w[:, None]
    return o[N:N + len(x)] / 1.5
def env(x, w=.02): k = int(w * R); return np.sqrt(np.maximum(1e-12, np.convolve((x ** 2).mean(1), np.ones(k) / k, 'same')))[:, None]
# the shove of air: rough low noise and a falling tone, bent so small speakers still carry it
def body(f0, f1, d, seed):
    g = np.random.default_rng(seed); u = T(d * 5); n = band(g.normal(size=(len(u), 2)), 95, 330, 2); n /= np.abs(n).max(); m = band(g.normal(size=(len(u), 2)), 260, 900, 2); m /= np.abs(m).max(); lo = boom(f0 * 1.15, f1 * 1.25, d * 1.3); lo = np.pad(lo, ((0, max(0, len(u) - len(lo))), (0, 0)))[:len(u)]
    x = n * np.exp(-u * 2.3 / d) * 1.15 + m * np.exp(-u * 2.9 / d) * .7 + lo * .42; return np.tanh(x * np.minimum(1, u * 900) * 2.2)
# hills answering: the shot again and again, later, wider and duller
def valley(x, d, seed, g=.5):
    r = np.random.default_rng(seed); o = np.zeros((int(d * R), 2)); m = band(x[:int(.35 * R)].mean(1, keepdims=True), 90, 1100, 1); m /= np.abs(m).max()
    for i in range(26):
        t = .055 + 1.25 * (i / 26) ** 1.25 * d / 2.2 + r.uniform(0, .03); k = int(t * R); y = m * np.exp(-t * 2.3) * r.uniform(.35, 1) * g; p = r.uniform(.15, .85); n = min(len(y), len(o) - k)
        if n > 0: o[k:k + n] += (y * [np.cos(p * 1.57), np.sin(p * 1.57)])[:n]
    return o
def level(x, top=.97, k=1.): x = band(x, 34); x = np.tanh(x / np.abs(x).max() * k) / np.tanh(k); return x * top
T = lambda d: (np.arange(int(d * R)) / R)[:, None]
def shots():
    for n, (near, mid, far, d, k, (f0, f1, td, tg), act, r) in SHOTS.items():
        L = []; D = d + .5; seed = sum(map(ord, n))
        for i, (f, t) in enumerate(near):
            x = take(f, t, d, r); x = shape(np.tanh(x * k)); x /= np.abs(x).max(); x = np.tanh(x * 1.6); b = body(f0, f1, td, seed + i); crack = band(take(f, t, .02, r), 1400, 9000, 1); crack *= np.exp(-np.arange(len(crack)) / R * 190)[:, None]; crack /= np.abs(crack).max()
            y = mix(D, (x, .95, 0), (b, .36 + tg * .2, .0012), (crack, .6, 0), (valley(mix(.5, (x, 1, 0), (b, .7, 0)), D, seed + i), .5 + tg * .2, 0)); y = np.tanh(y * 1.15); e = env(y); y = y * np.clip((e / e.max()) ** -.2, 1, 2); L.append(loud(y / np.abs(y).max())); write(f'{n}{i}', level(y, .97, 1.4), .97, .6, 128)
        for i, (f, t) in enumerate(mid): x = shape(np.tanh(take(f, t, d + .3, r) * k * .7), 1.5); x /= np.abs(x).max(); write(f'{n}_m{i}', level(mix(D + .2, (x, 1, 0), (band(body(f0, f1, td, seed + 9 + i), 0, 300), .4, .002), (valley(x, D + .2, seed + 5 + i), .75, 0)), 1, 1.6), .95, .6, 80)
        t0 = mid[0][1] if far == mid[0][0] else {'G_13.wav': 3., 'C_17.wav': .34, 'D_25.wav': .74}[far]; x = shape(take(far, t0, d + .8, r), 4); x /= np.abs(x).max()
        write(f'{n}_f', level(mix(d + 1.6, (band(x, 60, 1200, 1), 1, 0), (valley(x, d + 1.6, seed + 11, .8), .9, .05)), 1, 1.6), .95, .9, 64); print(n, 'near loudness dB', [round(v, 1) for v in L])
# a reload is its real steps placed where the hands do them: (file, seconds, length, place in the reload, level, speed)
RELOAD = {
 'pistol': (1.4, [('X_5.wav', 1.36, .22, .17, .7, 1), ('X_4.wav', .89, .25, .6, .9, 1), ('X_11.wav', .77, .25, .84, 1, 1)]),
 'colt': (1.4, [('A_5.wav', .2, .3, .15, .7, 1), ('A_4.wav', .9, .25, .6, .9, 1), ('A_17.wav', .9, .25, .84, 1, 1)]),
 'magnum': (2.37, [('V_0.wav', 1.48, .2, .1, .7, 1), ('V_3.wav', 1.16, .25, .24, .6, 1), ('V_2.wav', 1.13, .2, .36, .45, 1), ('V_2.wav', 4.07, .2, .46, .45, 1), ('V_2.wav', 6.8, .2, .56, .5, 1), ('V_2.wav', 9.4, .2, .66, .5, 1), ('V_1.wav', 1.21, .2, .82, 1, 1)]),
 'smg': (1.8, [('G_9.wav', 1.21, .25, .17, .8, 1), ('G_8.wav', .52, .25, .6, .9, 1), ('G_10.wav', .24, .35, .81, 1, 1)]),
 'pdw': (2.07, [('P_7.wav', .15, .25, .17, .8, 1), ('P_6.wav', .54, .25, .6, .9, 1), ('P_8.wav', .85, .3, .82, 1, 1)]),
 'ak': (2.2, [('C_11.wav', .3, .25, .17, .85, 1), ('C_10.wav', .3, .25, .6, .95, 1), ('C_14.wav', .3, .4, .8, 1, 1)]),
 'm4': (1.97, [('D_5.wav', 1.23, .45, .14, .7, 1), ('D_4.wav', .95, .42, .5, .85, 1), ('D_13.wav', .38, .25, .84, 1, 1)]),
 'dmr': (2.07, [('D_5.wav', 1.23, .45, .14, .7, .95), ('D_4.wav', .95, .42, .5, .85, .95), ('D_13.wav', 1.22, .25, .84, 1, .95)]),
 'sniper': (2.67, [('W_6.wav', 4.34, .15, .1, .7, 1), ('W_9.wav', 2.2, .2, .17, .9, 1), ('W_5.wav', 1.08, .2, .28, .6, 1), ('W_4.wav', 1.01, .3, .58, .8, 1), ('W_12.wav', .53, .3, .82, 1, 1)]),
 'heavy': (3.17, [('W_5.wav', 1.08, .25, .17, .8, .75), ('W_4.wav', 1.01, .35, .58, .9, .75), ('C_14.wav', .3, .5, .8, 1, .74)]),
 'sawn': (1.97, [('H_0.wav', 1.43, .25, .1, .9, .9), ('O_3.wav', 1.38, .4, .3, .5, 1), ('O_3.wav', 6.9, .4, .5, .5, 1), ('H_1.wav', 1.14, .25, .8, 1, .85)]),
 'rpg': (2.83, [('W_4.wav', 1.01, .4, .22, .6, .6), ('D_4.wav', .95, .5, .5, .9, .6), ('H_1.wav', 1.14, .3, .84, 1, .8)]),
}
def reloads():
    for n, (d, P) in RELOAD.items(): write('rl_' + n, band(mix(d + .3, *[(take(f, t, l, r, .008, 1), g, k * d) for f, t, l, k, g, r in P]), 90), .9)
    for i, t in enumerate((1.38, 6.9, 11.69)): write(f'shell{i}', take('O_3.wav', t, .5, 1.1, .02, 1), .9)
    for i, t in enumerate((1.61, 4.21, 8.12)): write(f'cart{i}', take('I_0.wav', t, .45, 1, .02, 1), .9)
    write('cyc_shotgun', take('O_6.wav', 1.05, .5, 1.05, .01, 1), .95); write('cyc_lever', take('I_10.wav', .87, .55, 1.05, .01, 1), .95); write('cyc_sniper', take('M_14.wav', .62, .95, 1.22, .01, 1), .95)
    for n, f, t in (('dry_r', 'D_16.wav', .37), ('dry_p', 'X_18.wav', .58), ('dry_s', 'O_8.wav', .25), ('dry_v', 'V_5.wav', 1.54)): write(n, take(f, t, .16, 1, .004, 1), .85)
noise = lambda d: rng.normal(size=(int(d * R), 1))
def small():
    clink = [rd(f'metal-impact-sounds/{f}.wav', 1) for f in ('clink2', 'clink3', 'clink1_0')]
    for i in range(4): # an empty case bouncing on a hard floor
        p = []; t = 0; g = 1.
        for j in range(5):
            f = 2300 * rng.uniform(.85, 1.2); u = T(.12); ring = sum(np.sin(2 * np.pi * f * m * u + rng.uniform(0, 6)) * a * np.exp(-u * q) for m, a, q in ((1, .5, 60), (1.53, .4, 75), (2.27, .3, 100), (3.1, .2, 140))); p += [(ring, .5 * g, t), (pitch(clink[(i + j) % 3], 1.9 + .2 * rng.random())[:int(.1 * R)], .5 * g, t)]; t += (.15 if j == 0 else .09) * rng.uniform(.6, 1.25) * .8 ** j; g *= .55
        write(f'brass{i}', band(mix(.6, *p), 1500), .8)
    for i in range(2): u = T(.09); write(f'hull{i}', mix(.35, *[(band(noise(.09), 700 + 200 * i, 2600) * np.exp(-u * 70) + .25 * np.sin(2 * np.pi * (820 + 90 * i) * u) * np.exp(-u * 90), g, t) for t, g in ((0, 1), (.13 + .02 * i, .5), (.21, .25))]), .8)
    for i in range(3): # a bullet passing close: the crack of the air closing, then the hiss of it leaving
        u = T(.5); w = .00028 + .00006 * i; n = np.where(u < w, 1 - 2 * u / w, 0); x = n * 1.4 + band(noise(.5), 1800) * np.exp(-u * 260) * .5 + band(noise(.5), 700, 5200) * np.exp(-u * 38) * .12 + np.roll(n, int((.011 + .006 * i) * R)) * .25 + band(noise(.5), 300, 1600) * np.exp(-u * 13) * .05 * np.minimum(1, u * 80); write(f'snap{i}', x, .95)
    for i in range(4): # a bullet glancing off and tumbling away
        d = .55 + .1 * i; u = T(d); f = (3400 - 350 * i) * np.exp(-u * (1.5 + .35 * i)) * (1 + .012 * np.sin(2 * np.pi * (34 + 9 * i) * u)); ph = 2 * np.pi * np.cumsum(f, 0) / R; a = np.exp(-u * 5.5) * np.minimum(1, u * 160) * (.65 + .35 * np.sin(2 * np.pi * (34 + 9 * i) * u + 1)); x = (np.sin(ph) + .35 * np.sin(2.02 * ph) + .2 * np.sin(2.97 * ph)) * a * .42 + band(noise(d), 1500, 7000) * np.exp(-u * 60) + band(noise(d), 2000, 4500) * a * .16; write(f'ric{i}', x, .85, .15)
    u = T(.22); knock = lambda f, k: np.sin(2 * np.pi * (f * u + f * .012 * (1 - np.exp(-u * 60)))) * np.exp(-u * k) # what tells you a shot landed: a body blow, not a bell
    write('hit', knock(150, 34) + band(noise(.22), 250, 1500) * np.exp(-u * 95) * 1.3, .9); write('hithead', knock(190, 30) + band(noise(.22), 700, 3200) * np.exp(-u * 120) * 1.5 + np.roll(band(noise(.22), 300, 1600) * np.exp(-u * 60), int(.03 * R)) * .7, .9); write('hitkill', knock(96, 20) * 1.4 + band(noise(.22), 160, 1100) * np.exp(-u * 42) * 1.3, .9)
    th = [rd(f'metal-impact-sounds/{f}.wav', 1) for f in ('thud2', 'thud3', 'bing1', 'clink1_0')]
    for i in range(3):
        u = T(.4); e = lambda k: np.exp(-u * k); grit = lambda n, lo, hi: sum(np.roll(band(noise(.4), lo, hi) * e(300), int(t * R)) * g for t, g in zip(rng.uniform(.02, .22, n), rng.uniform(.03, .16, n)))
        write(f'i_stone{i}', band(noise(.4), 900, 9000) * e(120) + band(noise(.4), 200, 900) * e(60) * .9 + grit(12, 1800, 9000), .9); write(f'i_dirt{i}', band(noise(.4), 60, 420) * e(34) * 1.6 + band(noise(.4), 500, 3000) * e(46) * .35 + grit(9, 700, 3500) * .7, .9)
        write(f'i_wood{i}', band(noise(.4), 300, 1800) * e(90) + sum(np.sin(2 * np.pi * f * (1 + .08 * i) * u) * a * e(k) for f, a, k in ((210, .8, 45), (430, .6, 60), (880, .35, 80))) + grit(5, 900, 5000), .9)
        m = pitch(th[i % 2], .8 + .12 * i)[:int(.4 * R)]; m = m / np.abs(m).max(); write(f'i_metal{i}', mix(.45, (band(m, 90, 1800), .7, 0), (band(noise(.4), 1200, 6000) * e(170), .7, 0), (band(noise(.4), 120, 700) * e(48), 1.1, 0), (sum(np.sin(2 * np.pi * f * (1 + .13 * i) * u) * a * e(k) for f, a, k in ((310, .5, 26), (742, .3, 34), (1190, .12, 46))), .5, 0)), .9)
        write(f'i_flesh{i}', band(noise(.4), 80, 700) * e(42) * 1.5 + band(noise(.4), 900, 3800) * e(75) * .3, .9)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); shots(); reloads(); small()
