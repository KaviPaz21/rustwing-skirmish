"""Writes the campaign's music and background sound from nothing: every note, drum and gust is calculated here. All loops join up end to end."""
import subprocess, numpy as np
O = 'public/assets/s/'; R = 32000; rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def band(x, lo, hi, p=2):  # circular filter, so a loop stays a loop
    X = np.fft.rfft(x, axis=-1); q = np.fft.rfftfreq(x.shape[-1], 1 / R) + 1e-6; return np.fft.irfft(X / (1 + (q / hi) ** (2 * p)) ** .5 / (1 + (lo / q) ** (2 * p)) ** .5, x.shape[-1], axis=-1)
class Track:
    def __init__(s, d): s.n = int(d * R); s.a = np.zeros((2, s.n), np.float32); s.wet = np.zeros((2, s.n), np.float32)
    def add(s, x, t, g=1, pan=0, wet=.3):
        i = np.arange(int(t * R), int(t * R) + len(x)) % s.n
        for c, k in ((0, np.cos((pan + 1) * .785)), (1, np.sin((pan + 1) * .785))): np.add.at(s.a[c], i, x * g * k); np.add.at(s.wet[c], i, x * g * k * wet)
    def out(s, name, room=2.4, peak=.9, kb='112k'):
        m = int(room * 2.2 * R); t = np.arange(m) / R; H = np.zeros((2, s.n), np.float32); ir = rng.normal(size=(2, m)) * np.exp(-t * 3 / room) * np.minimum(1, t * 90) * .02; H[:, :min(m, s.n)] = ir[:, :s.n]
        w = np.fft.irfft(np.fft.rfft(s.wet) * np.fft.rfft(band(H, 120, 5200, 1)), s.n); x = s.a + w; x = np.tanh(x / np.abs(x).max() * 1.5); x *= peak / np.abs(x).max()
        subprocess.run(['ffmpeg', '-nostdin', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-b:a', kb, O + name + '.mp3'], input=x.T.astype(np.float32).tobytes(), check=True)
def env(n, a, r): t = np.arange(n) / R; d = n / R; return np.minimum(1, t / a) * np.minimum(1, np.maximum(0, (d - t) / r))
def strings(m, d, a=.6, r=1.2, bright=1500, voices=5):
    n = int((d + r) * R); t = np.arange(n) / R; x = np.zeros(n)
    for v in range(voices):
        f = hz(m) * (1 + (v - voices / 2) * .0021) * (1 + .0025 * np.sin(2 * np.pi * (4.7 + v * .23) * t + v)); ph = np.cumsum(f) / R + v * .37; x += sum(np.sin(2 * np.pi * k * ph) / k ** 1.05 / (1 + (k * hz(m) / bright) ** 2) for k in range(1, 15) if k * hz(m) < 9000)
    return x / voices * env(n, a, r)
def bow(m, d, bright=2300): n = int((d + .5) * R); t = np.arange(n) / R; vib = 1 + .005 * np.sin(2 * np.pi * 5.3 * t) * np.minimum(1, t / .8); ph = np.cumsum(hz(m) * vib) / R; return (sum(np.sin(2 * np.pi * k * ph) / k / (1 + (k * hz(m) / bright) ** 2) for k in range(1, 16)) + rng.normal(size=n) * .012) * env(n, .22, .55)
def spic(m, l=.2, bright=1900): n = int(l * 2.4 * R); t = np.arange(n) / R; f = hz(m); x = sum((np.sin(2 * np.pi * k * f * t) + np.sin(2 * np.pi * k * f * 1.004 * t)) / k / (1 + (k * f / bright) ** 2) for k in range(1, 14)); return (x + rng.normal(size=n) * .5 * np.exp(-t * 90)) * np.minimum(1, t * 220) * np.exp(-t / l * 2.6) * .5
def keys(m, d=4.): n = int(d * R); t = np.arange(n) / R; f = hz(m); return sum(np.sin(2 * np.pi * f * k * (1 + .0004 * k * k) * t) * np.exp(-t * (.7 + k * .55)) / k ** 1.4 for k in range(1, 9)) * np.minimum(1, t * 400) * env(n, .002, .5)
def drum(f=62, d=1.2, hard=1.): n = int(d * R); t = np.arange(n) / R; x = np.sin(2 * np.pi * (f * t + f * 1.1 * (1 - np.exp(-t * 24)) / 24)) * np.exp(-t * 4.6 / d); s = rng.normal(size=n) * np.exp(-t * 70) * .5 * hard; return x + np.convolve(s, np.ones(14) / 14, 'same')
def tick(d=.05, f=6000): n = int(d * 4 * R); t = np.arange(n) / R; x = rng.normal(size=n) * np.exp(-t / d * 3); return np.diff(x, prepend=0) * .6
def sub(m, d): n = int(d * R); t = np.arange(n) / R; return (np.sin(2 * np.pi * hz(m) * t) + .3 * np.sin(4 * np.pi * hz(m) * t)) * env(n, .04, .3)
def noise(d, lo, hi, stereo=2, p=2): return band(rng.normal(size=(stereo, int(d * R))), lo, hi, p)
def slow(d, k, lo=.35, hi=1.): n = int(d * R); t = np.arange(n) / n; x = sum(np.sin(2 * np.pi * (i * t + rng.random())) / i ** .5 for i in range(1, k + 1)); x = (x - x.min()) / (x.max() - x.min()); return lo + (hi - lo) * x
nm = lambda x: x / np.abs(x).max()

def title():
    b = 60 / 66; T = Track(b * 4 * 20); at = lambda bar, beat=0: (bar * 4 + beat) * b; ch = [(38, 50, 57, 62, 65), (34, 50, 53, 58, 65), (31, 50, 55, 58, 62), (33, 49, 52, 57, 64)]
    for bar in range(20):
        c = ch[bar // 2 % 4 if bar < 16 else [0, 1, 0, 3][bar - 16]]
        if bar % 2 == 0 or bar >= 16:
            L = b * (8 if bar < 16 else 4)
            for i, m in enumerate(c[1:]): T.add(strings(m, L, 1.1, 1.6, 900 + bar * 60), at(bar), .16, (i - 1.5) * .45, .6)
            T.add(strings(c[0], L, .5, 1.4, 420), at(bar), .42, 0, .3); T.add(sub(c[0] - 12 if c[0] > 34 else c[0], L), at(bar), .3, 0, 0)
        for i, s in enumerate((0, 1.5, 3)): T.add(keys(c[1 + (bar + i) % 4] + 12), at(bar, s), .15, .35 * (-1) ** i, .9)
        if 4 <= bar: T.add(drum(54, 1.7), at(bar), .75, 0, .5); T.add(drum(70, .9), at(bar, 2.5), .32, -.3, .5); T.add(drum(82, .7), at(bar, 3.5 if bar % 2 else 3), .26, .35, .5)
        if 8 <= bar < 18:
            for i in range(8): T.add(spic([c[1], c[2], c[1], c[3], c[1], c[2], c[4], c[2]][i]), at(bar, i / 2), .22, .3 if i % 2 else -.3, .3)
    mel = [(4, 69, 3), (4.75, 67, 1), (5, 65, 3), (5.75, 64, 1), (6, 62, 6), (7.5, 65, 2), (8, 67, 4), (9, 70, 3), (9.75, 69, 1), (10, 69, 8), (12, 74, 3), (12.75, 72, 1), (13, 70, 4), (14, 69, 3), (14.75, 67, 1), (15, 65, 4), (16, 64, 4), (17, 65, 4), (18, 62, 7)]
    for bar, m, l in mel: T.add(bow(m - 12, l * b), at(bar), .3, -.15, .8); T.add(bow(m, l * b), at(bar), .15 if bar < 12 else .26, .2, .9)
    T.out('m_title', 3.4)
def brief():
    b = 60 / 92; T = Track(b * 4 * 14); at = lambda bar, beat=0: (bar * 4 + beat) * b; ch = [38, 38, 36, 36, 34, 34, 33]
    for bar in range(14):
        r = ch[bar // 2]
        for i in range(16): T.add(spic(r + [0, 0, 12, 0, 7, 0, 12, 0, 0, 0, 12, 0, 7, 12, 10, 7][i], .12, 700), at(bar, i / 4), .3 if i % 4 == 0 else .17, .25 * (-1) ** i, .25)
        for i in range(4): T.add(tick(.02), at(bar, i + .5), .05, .4, .5)
        T.add(drum(48, 1.4, .3), at(bar), .55, 0, .3)
        if bar % 2 == 0:
            for i, m in enumerate((r + 24, r + 31, r + 36, r + 39)): T.add(strings(m, b * 8, 2, 2, 800), at(bar), .09, (i - 1.5) * .5, .8)
        if bar % 4 == 1: T.add(keys(r + 36 + 3, 5), at(bar, 2), .16, -.4, 1.2); T.add(keys(r + 36 + 2, 5), at(bar, 3), .12, -.2, 1.2)
    T.out('m_brief', 2.6, .8)
def alarm():
    b = 60 / 132; T = Track(b * 4 * 16); at = lambda bar, beat=0: (bar * 4 + beat) * b; ch = [38, 38, 41, 36, 38, 38, 34, 33]
    for bar in range(16):
        r = ch[bar % 8]; hi = bar >= 8
        for i in range(16): T.add(spic(r + 12 + [0, 0, 3, 0, 5, 0, 3, 0, 0, 0, 3, 0, 7, 5, 3, 2][i], .13, 2300), at(bar, i / 4), .3 if i % 4 == 0 else .19, .35 * (-1) ** i, .2)
        if hi:
            for i in range(8): T.add(spic(r + 24 + [7, 8, 7, 3, 7, 8, 10, 8][i], .2, 2600), at(bar, i / 2), .2, .5, .4)
        for i in (0, .75, 1.5, 2.5, 3.25): T.add(drum(58 if i in (0, 2.5) else 74, .8), at(bar, i), .85 if i == 0 else .5, .25 * (-1) ** int(i * 4), .3)
        for i in (1, 3): T.add(drum(120, .3, 2.6), at(bar, i), .4, .1, .5)
        for i in range(8): T.add(tick(.025), at(bar, i / 2 + .25), .07, -.4, .2)
        T.add(sub(r, b * 3.7), at(bar), .42, 0, 0)
        if bar % 4 == 0: T.add(strings(r + 24, b * 16, .05, 1.2, 2600), at(bar), .16, -.4, .6); T.add(strings(r + 25 if bar % 8 else r + 31, b * 16, 3, 1.2, 2200), at(bar), .13, .4, .6)
        if bar in (7, 15):
            for i in range(8): T.add(drum(66 + i * 5, .5, 1.6), at(bar, 2 + i / 4), .25 + i * .06, 0, .4)
    T.out('m_alarm', 1.8, .92)
def amb(name, d, layers, events=(), peak=.7, room=2.):
    T = Track(d)
    for x in layers: T.a += x.astype(np.float32)
    for x, t, g, pan, wet in events: T.add(x, t, g, pan, wet)
    T.out(name, room, peak, '80k')
def hum(d, f, k=(1, .5, .3, .12)): t = np.arange(int(d * R)) / R; f = round(f * d) / d; return np.stack([sum(a * np.sin(2 * np.pi * f * (i + 1) * t + c + i) for i, a in enumerate(k)) for c in (0, .7)])
def beds():
    d = 24; n = int(d * R)
    amb('a_room', d, [nm(noise(d, 60, 420, p=1)) * .5, hum(d, 100) * .05, nm(noise(d, 2000, 6000)) * .025], [(tick(.012), rng.random() * d, .05, rng.uniform(-.8, .8), .4) for _ in range(40)], .35)
    amb('a_vent', d, [nm(noise(d, 70, 700, p=1)) * slow(d, 3, .7) * .7, hum(d, 48, (1, .8, .4, .3)) * .1, hum(d, 143) * .02], [(drum(170, .5, .1) * .4, rng.random() * d, .12, rng.uniform(-.8, .8), 1.4) for _ in range(5)], .5)
    def drip(): f = rng.uniform(900, 2100); m = int(.12 * R); t = np.arange(m) / R; return np.sin(2 * np.pi * f * (t + t * t * 2.4)) * np.exp(-t * 48) * np.minimum(1, t * 900)
    amb('a_cave', d, [nm(noise(d, 30, 160)) * slow(d, 4, .5) * .8, nm(noise(d, 200, 900, p=1)) * slow(d, 5, .2) * .14, hum(d, 55) * .04], [(drip(), rng.random() * d, rng.uniform(.05, .18), rng.uniform(-.9, .9), 2.4) for _ in range(17)] + [(drum(40, 2.4, .1), 9, .3, -.4, 1.6), (drum(36, 2.8, .1), 19, .25, .5, 1.6)], .6, 4)
    def cricket(f): m = int(.42 * R); t = np.arange(m) / R; return np.sin(2 * np.pi * f * t) * (np.sin(2 * np.pi * 31 * t) > .1) * env(m, .05, .1)
    ev = [];
    for k in range(5):
        f, p, g, t = rng.uniform(3600, 4900), rng.uniform(-.9, .9), rng.uniform(.008, .028), rng.random()
        while t < d: ev.append((cricket(f), t, g, p, .2)); t += rng.uniform(.6, 1.3) if rng.random() < .85 else 3
    amb('a_night', d, [nm(noise(d, 90, 500, p=1)) * slow(d, 5, .12) * .6, nm(noise(d, 600, 1800, p=1)) * slow(d, 7, .03) * .12], ev, .45)
    ev = [(drum(60, .7, 1.4), i * 2., .3, -.5, 1) for i in range(12)] + [(drum(210, .25, 3), i * 2. + 1.2, .11, .5, 1.2) for i in range(12)]
    for i in range(6): m = int(1.3 * R); t = np.arange(m) / R; ev.append((sum(np.sin(2 * np.pi * (180 + 260 * np.sin(np.pi * t / 1.3)) * k * t) / k for k in (1, 2, 3)) * env(m, .2, .3), i * 4 + 2.4, .035, rng.uniform(-.8, .8), 1))
    amb('a_factory', d, [nm(noise(d, 50, 600, p=1)) * .5, hum(d, 50, (1, .9, .6, .5, .3, .2)) * .13, nm(noise(d, 2500, 7000)) * .03 * (.6 + .4 * np.sign(np.sin(2 * np.pi * np.arange(n) / R * .5)))], ev, .6)
    w = [slow(d, 1, .1) ** 2, 0]; sw = sum(np.exp(-(((np.arange(n) / R - c) % d) / 2.6)) * np.minimum(1, ((np.arange(n) / R - c) % d) / .7) for c in (1, 6.5, 11, 16.4, 20.6)); wash = noise(d, 160, 2600, p=1); rain = noise(d, 1500, 8000, p=1); creak = []
    for t0 in (4.2, 13.1, 21.3): m = int(1.6 * R); t = np.arange(m) / R; creak.append((sum(np.sin(2 * np.pi * np.cumsum(92 + 26 * np.sin(2 * np.pi * .7 * t)) / R * k) / k for k in range(1, 9)) * env(m, .5, .7) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 37 * t))), t0, .025, .6, 1.4))
    amb('a_sea', d, [nm(wash) * sw * .5, nm(noise(d, 40, 260)) * .4, nm(rain) * .26, nm(noise(d, 200, 900, p=1)) * slow(d, 6, .1) * .2], creak, .62)
    T = Track(2.2); 
    for i, m in enumerate((74, 81)): T.add(keys(m, 1.6), i * .12, .5, 0, .7)
    T.out('chime', 1.2, .5, '80k')
if __name__ == '__main__':
    import sys
    for f in (title, brief, alarm, beds):
        if len(sys.argv) < 2 or f.__name__ in sys.argv: f()
