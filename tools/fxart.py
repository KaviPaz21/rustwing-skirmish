"""Paints the picture sheets for firing: t/fx.webp (smoke, muzzle flashes, chips, 4 by 4) and t/holes.webp (bullet marks, 2 by 2).
usage: python3 -I tools/fxart.py <output folder>"""
import sys, numpy as np
from PIL import Image
OUT = sys.argv[1]; rng = np.random.default_rng(11); N = 256
def noise(n, f): # smooth lattice noise, f cells across
    g = rng.random((f + 2, f + 2)); a = np.linspace(0, f, n, endpoint=False); i = a.astype(int); u = a - i; u = u * u * u * (u * (u * 6 - 15) + 10); r = g[i][:, i] * (1 - u) + g[i][:, i + 1] * u; s = g[i + 1][:, i] * (1 - u) + g[i + 1][:, i + 1] * u; return r * (1 - u[:, None]) + s * u[:, None]
def fbm(n, f, o=5): return sum(noise(n, f * 2 ** k) * .5 ** k for k in range(o)) / sum(.5 ** k for k in range(o))
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def grid(n): y, x = np.mgrid[0:n, 0:n]; return (x + .5) / n * 2 - 1, (y + .5) / n * 2 - 1
def at(img, dx, dy): n = len(img); y, x = np.mgrid[0:n, 0:n]; return img[np.clip(y + dy * n, 0, n - 1).astype(int), np.clip(x + dx * n, 0, n - 1).astype(int)]
X, Y = grid(N); RR = np.hypot(X, Y); AN = np.arctan2(Y, X)
def smoke():
    w1, w2 = fbm(N, 3) - .5, fbm(N, 3) - .5; d = at(fbm(N, 4, 6), w1 * .5, w2 * .5); r = np.hypot(X + w1 * .9, Y + w2 * .9); a = sm(1.0, .15, r) * sm(.28, .72, d + .3 * (1 - r)); a *= sm(1, .72, RR); lit = np.clip((at(a, 0, .05) - at(a, 0, -.05)) * .8, -.22, .22); return np.dstack([np.repeat((.8 + lit + .25 * (d - .5))[..., None], 3, 2), a * .9])
FIRE = np.array([[0, .35, .04, .0], [.25, .85, .16, .02], [.5, 1, .42, .1], [.75, 1, .74, .36], [1, 1, .97, .86]])
def hot(v): v = np.clip(v, 0, 1); return np.dstack([np.interp(v, FIRE[:, 0], FIRE[:, c]) for c in (1, 2, 3)] + [sm(.02, .5, v)])
def polar(f, o): # noise that is a function of the angle and runs outward
    n = noise(N, f); a = ((AN / 6.2832 + .5) * N).astype(int) % N; k = np.abs(np.linspace(-1, 1, N)); n = n * (1 - sm(.85, 1, k)) + n[:, ::-1] * sm(.85, 1, k); return n[(RR * N * o).astype(int) % N, a]
def flash(p, spin): # gas bursting out between the slots of the muzzle, seen from behind it
    t = AN * p / 2 + spin; w = fbm(N, 5); arm = np.abs(np.cos(t + (w - .5) * 1.6)) ** 2.6; L = .24 + .66 * arm * (.35 + .9 * polar(11, .2)); v = np.clip(1 - RR / L, 0, 1) ** .9 * (.3 + 1.25 * fbm(N, 9)); v = v + 1.1 * np.exp(-(RR / .17) ** 2) + .14 * np.exp(-(RR / .42) ** 2) * sm(1, .6, RR); return hot(v)
def tongue(): # the same from the side: a jet that swells and tears off, pointing right
    u = (X + 1) / 2; w = .1 + .36 * np.sin(np.clip(u, 0, 1) ** .8 * 3.14) * (1 - .35 * u); yy = Y + (fbm(N, 5) - .5) * .5 * u; v = np.clip(1 - np.abs(yy) / w, 0, 1) * sm(1, .45, u + (fbm(N, 8) - .5) * .7) * sm(0, .05, u); return hot(v * 1.15)
def bits(n, lo, hi, spread, long=1): # hard chips seen against nothing
    a = np.zeros((N, N)); s = np.ones((N, N))
    for _ in range(n):
        q, d = rng.uniform(0, 6.28), rng.random() ** .7 * spread; cx, cy = np.cos(q) * d, np.sin(q) * d; r = rng.uniform(lo, hi); t = rng.uniform(0, 3.14); x, y = X - cx, Y - cy; x, y = x * np.cos(t) + y * np.sin(t), -x * np.sin(t) + y * np.cos(t); x /= long; k = np.maximum.reduce([np.abs(x) * rng.uniform(.8, 1.3), np.abs(y) * rng.uniform(.8, 1.3), np.abs(x + y) * .8, np.abs(x - y) * rng.uniform(.6, .9)]); m = sm(r, r * .82, k); a = np.maximum(a, m); s = np.where(m > .4, rng.uniform(.55, 1.1), s)
    return np.dstack([np.repeat(s[..., None], 3, 2), a])
def burst(): L = .35 + .6 * polar(26, .1) ** 1.6; v = np.clip(1 - RR / L, 0, 1) ** .7 * (.5 + .8 * fbm(N, 9)); return np.dstack([np.repeat((.8 + .3 * (fbm(N, 8) - .5))[..., None], 3, 2), np.clip(v, 0, 1) * sm(1, .8, RR)])
def wisp(): c = (fbm(N, 2, 3) - .5) * 1.5 * (1 - np.abs(Y)); a = np.exp(-((X + c) / .13) ** 2) * sm(1, .5, np.abs(Y)) * (.4 + .9 * fbm(N, 6)); return np.dstack([np.full((N, N, 3), .95), np.clip(a, 0, 1) * .8])
def mist(): r = np.hypot(X + (fbm(N, 4) - .5), Y + (fbm(N, 4) - .5)); a = sm(.8, .05, r) * sm(.3, .75, fbm(N, 8)) * .8; d = bits(34, .012, .05, .85); return np.dstack([np.repeat((.75 + .3 * fbm(N, 9))[..., None], 3, 2), np.clip(a + d[..., 3] * .9, 0, 1)])
glow = np.dstack([np.ones((N, N, 3)), np.clip(np.exp(-(RR / .33) ** 2) * .75 + np.exp(-(RR / .1) ** 2) * .4, 0, 1) * sm(1, .7, RR)]); streak = np.dstack([np.ones((N, N, 3)), np.exp(-(Y / .3) ** 2) * sm(1, .1, np.abs(X)) * sm(1, .7, np.abs(Y))])
cells = [smoke(), smoke(), smoke(), smoke(), glow, flash(4, .6), flash(5, 0), flash(6, .3), tongue(), bits(26, .02, .085, .75), bits(20, .012, .035, .7, 5), mist(), burst(), wisp(), tongue(), streak]
im = np.vstack([np.hstack(cells[r * 4:r * 4 + 4]) for r in range(4)]); Image.fromarray(np.uint8(np.clip(im, 0, 1) * 255), 'RGBA').save(OUT + '/fx.webp', quality=88, method=6, exact=True)
# bullet marks: chipped stone, punched metal, splintered wood, a hole in the ground
def stone(): w = fbm(N, 7); r = RR / (.34 + .5 * polar(12, .02) * w * 2 + .1 * w); hole = sm(.36, .24, RR / (.75 + .5 * w)); c = .36 + .3 * (fbm(N, 24) - .5) + .16 * np.clip(Y / np.maximum(RR, .05), -1, 1) * sm(.2, .6, r); a = np.maximum(sm(1.05, .72, r) * .8, .4 * sm(1, .15, RR) * w); a = np.maximum(a, hole); c = c * (1 - hole) + .015 * hole; return np.dstack([c, c * .98, c * .95, a])
def metal(): r = RR / (.92 + .12 * polar(14, .02)); rim = np.exp(-((r - .42) / .035) ** 2); c = .02 + rim * (.42 + .3 * -Y) + .3 * np.exp(-((r - .62) / .16) ** 2) * (.5 + .4 * Y); a = np.maximum(sm(.5, .42, r), np.maximum(rim, .75 * sm(.95, .5, r) * (.5 + .5 * fbm(N, 12)))); return np.dstack([c, c, c * 1.02, a * sm(1, .9, RR)])
def wood(): x, y = X / 1.0, Y / .42; g = noise(N, 60).mean(1)[:, None] * .3; t = np.abs(X) ** .8 + np.abs(Y + (fbm(N, 14) - .5) * .28) * 2.6; r = RR / (.2 + .16 * polar(10, .02)); c = np.where(r < 1, .02, .62 + .5 * (fbm(N, 30) - .5) + g); a = np.maximum(sm(1, .8, r), sm(.95, .75, t + .25 * (fbm(N, 22) - .5)) * .95); return np.dstack([c, c * .76, c * .5, a])
def dirt(): r = RR / (.75 + .4 * polar(16, .05)); c = .1 + .24 * sm(.3, .8, r) + .2 * (fbm(N, 26) - .5); a = sm(1, .5, r) * (.75 + .3 * (fbm(N, 16) - .5)); return np.dstack([c, c * .82, c * .6, a])
im = np.vstack([np.hstack([stone(), metal()]), np.hstack([wood(), dirt()])]); Image.fromarray(np.uint8(np.clip(im, 0, 1) * 255), 'RGBA').resize((512, 512)).save(OUT + '/holes.webp', quality=90, method=6, exact=True)
