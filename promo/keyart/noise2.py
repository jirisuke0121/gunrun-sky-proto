import numpy as np
def perlin(x, y, seed=0):
    r = np.random.RandomState(seed); p = np.tile(r.permutation(256), 3); an = r.rand(256) * 2 * np.pi; gx, gy = np.cos(an), np.sin(an)
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int); xf, yf = x - xi, y - yi; xi &= 255; yi &= 255
    f = lambda t: t * t * t * (t * (t * 6 - 15) + 10); u, v = f(xf), f(yf)
    g = lambda a, b, dx, dy: (lambda h: gx[h] * dx + gy[h] * dy)(p[p[xi + a] + yi + b])
    n0 = g(0, 0, xf, yf) * (1 - u) + g(1, 0, xf - 1, yf) * u; n1 = g(0, 1, xf, yf - 1) * (1 - u) + g(1, 1, xf - 1, yf - 1) * u
    return (n0 * (1 - v) + n1 * v) * 1.5
def fbm(x, y, o=6, seed=0, gain=.5, lac=2.03): 
    s = 0; a = 1; n = 0
    for i in range(o): s = s + a * perlin(x, y, seed + i); n += a; a *= gain; x = x * lac; y = y * lac
    return s / n
def ridged(x, y, o=6, seed=0, gain=.5, lac=2.07):
    s = 0; a = 1; n = 0; w = 1
    for i in range(o): r = (1 - np.abs(perlin(x, y, seed + i))) ** 2 * w; s = s + a * r; w = np.clip(r * 1.6, 0, 1); n += a; a *= gain; x = x * lac; y = y * lac
    return s / n
def billow(x, y, o=5, seed=0, gain=.5, lac=2.1):
    s = 0; a = 1; n = 0
    for i in range(o): s = s + a * np.abs(perlin(x, y, seed + i)); n += a; a *= gain; x = x * lac; y = y * lac
    return s / n
