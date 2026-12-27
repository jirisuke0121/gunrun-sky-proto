import sys, time; sys.path.insert(0, '.'); from parts import *
W = int(os.environ.get('W', 640)); S = int(os.environ.get('S', 24)); random.seed(3); reset(); camera(); rr = random.Random(5); CL = -46.
sd = ray(.605, .44); sun(sd, 8.5, '#ffb98a', .8); sky('#ffc3b4', '#c9a9dc', '#6d6fc4', 1.35, sd, '#ffd2ae', 2.5, '#c9a6c4'); bodies(1.7); area((7, -7, 5), (-1, -1, 1), 5, 760, '#ecdcff')
def stonemat(name, lo, hi, bw, bh, moss=0, big=.35):
    m = Mat(name); uv = m.wall_uv(); cc, ff = m.brick(uv, bw, bh, .035 * bh * 2, .5, .4); r = m.xyz(cc)[0]; n = m.noise(m.pos, big, 7, .62); c = m.mix(m.step(n, .3, .72), lo, hi); c = m.bright(c, m.math('ADD', .74, m.math('MULTIPLY', r, .45))); c = m.mix(m.math('MULTIPLY', ff, .6), c, '#4a4452'); st = m.noise(m.scale(m.pos, (1.1, 1.1, .1)), 1, 4); c = m.mix(m.math('MULTIPLY', m.step(st, .5, .8), .45), c, '#5d5666')
    if moss: c = m.mix(m.math('MULTIPLY', m.step(m.noise(m.pos, 1.2, 7, .7), .55, .75), moss), c, '#5f6e3a')
    return m.bsdf(c, .92, m.bump(m.noise(m.pos, 7 / bw * .6, 7, .7), .4, .04 * bw, m.bump(m.math('MULTIPLY', ff, -1), .8, .05 * bw)))
wall = stonemat('wall', '#a79aa8', '#d8cbc6', 1.5, .75); near = stonemat('near', '#9d8f88', '#cdbca8', .62, .3, .35, .9); trim = stonemat('trim', '#cbbfc0', '#efe6dc', 1.4, 1.0)
def slate(name, a, b, h=.5):
    m = Mat(name); p = m.xyz(m.pos); nr = m.xyz(m.geo.outputs['True Normal']); al = m.math('ADD', m.math('MULTIPLY', p[0], m.math('MULTIPLY', nr[1], -1.2)), m.math('MULTIPLY', p[1], m.math('MULTIPLY', nr[0], 1.2))); cc, ff = m.brick(m.vec(al, p[2], 0), h * 1.1, h, .03, .5, .2); r = m.xyz(cc)[0]; c = m.mix(m.noise(m.pos, .4, 5), a, b); c = m.bright(c, m.math('ADD', .6, m.math('MULTIPLY', r, .7))); c = m.bright(c, m.math('ADD', .85, m.math('MULTIPLY', m.attr(), .3))); return m.bsdf(c, .55, m.bump(m.math('MULTIPLY', ff, -1), .9, .08 * h * 2, m.bump(r, .5, .05)), spec=.45)
blue = slate('blue', '#33457c', '#5a6fae', 1.0); red = slate('red', '#9c3a3c', '#c9605a', .8); bluen = slate('bluen', '#3c4763', '#74809f', .24)
glass = plain('glass', '#1a1c30', .2, spec=.7); lamp = glow('lamp', '#ffb35a', 6); wood = plain('wood', '#5d4032', .85); gold = plain('gold', '#e6b566', .3, metal=1); flag = Mat('flag').bsdf('#d43a43', .8, trans=('#ff5a50', .5)); plast = Mat('plast'); plast = plast.bsdf(plast.mix(plast.noise(plast.pos, .4, 5), '#e6d8cc', '#f7efe4'), .9)
m = Mat('slab'); n = m.noise(m.pos, 1.3, 7, .6); c = m.mix(m.step(n, .3, .72), '#8a7d7c', '#c8b8a9'); c = m.mix(m.step(m.noise(m.pos, 4, 7, .7), .56, .78), c, '#6a705a'); c = m.bright(c, m.math('ADD', .66, m.math('MULTIPLY', m.attr(), .62))); slab = m.bsdf(c, m.math('ADD', .5, m.math('MULTIPLY', n, .45)), m.bump(m.noise(m.pos, 14, 8, .7), .5, .02), spec=.4)
# --- our roof: a castle terrace with battlements broken where we jump
paving(slab, -13, .62, -11, -.42, .9, .6, .014); B = Build(); B.box(near, (-6.05, -5.45, -16), (14.0, 11.0, 15.75), tint=.9)
def kerb(x0, y0, x1, y1, n, sk=()):
    for i in range(n): t = (i + .5) / n; L = math.hypot(x1 - x0, y1 - y0) / n; B.box(near, (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, -.4), (L - .014, .42, .43 + rr.uniform(-.03, .02)), math.atan2(y1 - y0, x1 - x0) + rr.uniform(-.006, .006))
kerb(-12, -.2, 1.04, -.2, 15); kerb(.84, -.42, .84, -10.5, 13)
for i in range(22): B.box(near, (1.08, -.25 - i * .48, -1.15), (.24, .24, .42)); B.box(near, (.9 - i * .48, .16, -1.15), (.24, .24, .42))
B.box(near, (1.02, -5.4, -.75), (.42, 11.2, .2)); B.box(near, (-6, .1, -.75), (14.3, .42, .2))
for i in range(4): x = -5.2 - i * 2.0; B.box(near, (x, -.2, 0), (1.1, .5, 1.0 + rr.uniform(-.05, .05))); B.box(trim, (x, -.2, 1.0), (1.25, .64, .12))
for y in (-2.4, -5.0): 
    B.box(lamp, (.96, y, -4.2), (.06, .62, 1.35)); 
    for s in (-1, 1): B.box(trim, (1.0, y + s * .45, -4.3), (.2, .22, 1.6))
    B.box(trim, (1.0, y, -2.8), (.22, 1.2, .26)); B.box(trim, (1.04, y, -4.45), (.3, 1.2, .16)); B.box(wood, (1.0, y, -4.2), (.05, .05, 1.35)); B.box(wood, (1.0, y, -3.6), (.05, .62, .05))
# --- pieces of a castle
def crenel(mat, a, b, z, w, n):  # battlements from a to b
    a, b = Vector(a), Vector(b); L = (b - a).length; rz = math.atan2(b.y - a.y, b.x - a.x)
    for i in range(n): p = a.lerp(b, (i + .5) / n); B.box(mat, (p.x, p.y, z), (L / n * .58, w, 1.5), rz)
def tower(p, R, h, roof, mat=wall, rh=2.4, n=24, wins=3, fl=True, cor=True):
    B.lathe(mat, p, [(R * 1.13, 0), (R, h * .12), (R * .97, h * .86), (R * 1.18, h * .92), (R * 1.18, h)], n)
    if cor: B.lathe(trim, p, [(R * 1.0, h * .855), (R * 1.24, h * .915), (R * 1.24, h * .935), (R * 1.19, h * .935)], n)
    for i in range(12): t = i * math.pi / 6; B.box(mat, (p[0] + math.cos(t) * R * 1.12, p[1] + math.sin(t) * R * 1.12, p[2] + h), (R * .28, R * .34, R * .32), t)
    if roof: B.lathe(roof, (p[0], p[1], p[2] + h), [(R * 1.32, -R * .06), (R * 1.0, R * .55), (R * .55, R * 1.45), (.03, R * rh)], n); B.lathe(gold, (p[0], p[1], p[2] + h + R * rh - .1), [(R * .04, 0), (R * .09, R * .1), (R * .02, R * .22), (.01, R * .5)], 8)
    if fl and roof: q = Vector((p[0], p[1], p[2] + h + R * rh)); B.box(wood, q, (R * .03, R * .03, R * 1.0)); a = q + Vector((0, 0, R * .98)); d = Vector((-.75, .25, 0)) * R * 1.5; B.quad(flag, a, a + d * .5 + Vector((0, 0, R * .06)), a + d * .5 - Vector((0, 0, R * .3)), a - Vector((0, 0, R * .42))); B.quad(flag, a + d * .5 + Vector((0, 0, R * .06)), a + d - Vector((0, 0, R * .1)), a + d - Vector((0, 0, R * .2)), a + d * .5 - Vector((0, 0, R * .3)))
    to = math.atan2(CAM.y - p[1], CAM.x - p[0])
    for k in range(wins):
        for s in (-.75, 0, .75) if k % 2 == 0 else (-.4, .4): t = to + s; z = p[2] + h * (.2 + .6 * k / max(1, wins - .2)); w = max(.7, R * .2); q = (p[0] + math.cos(t) * R * .985, p[1] + math.sin(t) * R * .985, z); B.box(trim, (q[0], q[1], z - .2), (.35, w * 1.6, w * 2.9), t); B.box(lamp if rr.random() < .4 else glass, q, (.5, w, w * 2.4), t)
def hall(a, b, z, w, d, h, rh, yaw, rf=blue):
    p = P(a, b, z); B.box(wall, p, (w, d, h), yaw); B.box(trim, (p[0], p[1], z + h - .5), (w + .8, d + .8, .5), yaw); B.gable(rf, (p[0], p[1], z + h), (w, d, rh), yaw, eave=.7, wall=wall); f = Vector((math.sin(yaw), -math.cos(yaw), 0)); s = Vector((math.cos(yaw), math.sin(yaw), 0)); n = int(w / 3.4)
    for i in range(n):
        q = p + f * (d / 2 + .02) + s * ((i + .5) / n * w - w / 2); 
        for zz, hh in ((z + h * .5, h * .32), (z + h * .12, h * .2)): B.box(trim, (q.x, q.y, zz - .25), (1.9, .3, hh + .6), yaw); B.box(lamp if rr.random() < .55 else glass, (q.x, q.y, zz), (1.2, .5, hh), yaw)
        if i: e = p + f * (d / 2 + .5) + s * (i / n * w - w / 2); B.box(wall, (e.x, e.y, z), (.9, 1.3, h * .8), yaw, taper=.8)
        if rh > 6 and i % 2 == 0: g = p + f * (d * .32) + s * ((i + .5) / n * w - w / 2); B.box(wall, (g.x, g.y, z + h + rh * .1), (1.8, 2.6, rh * .35), yaw); B.gable(rf, (g.x, g.y, z + h + rh * .45), (2.8, 1.8, 1.6), yaw + math.pi / 2, eave=.3, wall=wall); q = g + f * 1.32; B.box(lamp, (q.x, q.y, z + h + rh * .16), (.8, .1, rh * .22), yaw)
# --- the rock the castle stands on
def ss_(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
A0, B0 = 142, 215
def rock(a, b):
    x, y = (a - A0) / 92, (b - B0) / 78; an = np.arctan2(y, x); q = np.sqrt(x * x + y * y + 1e-6) * (1 + .16 * fbm(np.cos(an) * 1.6 + 5, np.sin(an) * 1.6, 4, 2)); top = -4 + 26 * (1 - ss_(q, .0, .62)); side = ss_(q, .74, 1.08); h = top - side * 74; return h + (ridged(a / 26, b / 26, 6, 9) - .5) * 17 * ss_(q, .62, .9) + fbm(a / 14, b / 14, 4, 4) * 1.5
aa, bb = np.meshgrid(np.linspace(30, 260, 620), np.linspace(118, 310, 460)); hh = rock(aa, bb)
m = Mat('cliff'); n = m.noise(m.scale(m.pos, (1.4, 1.4, .5)), .14, 9, .65); up = m.up(); rk = m.mix(m.step(n, .35, .68), '#5d5068', '#b09aa6'); g = m.mix(m.noise(m.pos, .4, 6), '#4f6b3a', '#90a856'); cliff = m.bsdf(m.mix(m.step(up, .66, .86), rk, g), .95, m.bump(m.noise(m.scale(m.pos, (1, 1, .5)), .5, 9, .72), 1, 1.1))
grid('rock', CAM.x + E1.x * aa + E2.x * bb, CAM.y + E1.y * aa + E2.y * bb, hh, cliff); hf = lambda a, b: float(rock(np.array([a]), np.array([b]))[0])
# keep and towers
z0 = 17.; hall(142, 214, z0, 30, 17, 22, 13, YAW + .12); hall(122, 218, z0 - 3, 17, 13, 15, 9, YAW + .35); hall(163, 216, z0 - 3, 18, 13, 17, 9, YAW - .2)
for a, b, R, h, rf in ((126, 206, 4.4, 38, blue), (158, 207, 4.8, 46, blue), (147, 224, 6.4, 68, red), (134, 224, 4.2, 54, blue), (112, 210, 3.8, 29, blue), (174, 210, 4.2, 34, red), (150, 203, 2.6, 30, blue), (166, 225, 3.6, 50, blue)): tower(P(a, b, z0 - 6), R, h, rf, wins=4 if h > 40 else 3)
# two rings of walls
def ring(rad_a, rad_b, z, h, n, R, hw, roofs, skip=()):
    pts = [];
    for i in range(n): t = -math.pi * 1.02 + i / (n - 1) * math.pi * 1.04; pts.append((A0 + math.cos(t) * rad_a, B0 + math.sin(t) * rad_b))
    for i, ((a0, b0), (a1, b1)) in enumerate(zip(pts, pts[1:])):
        L = math.hypot(a1 - a0, b1 - b0); zz = min(hf(a0, b0), hf(a1, b1), hf((a0 + a1) / 2, (b0 + b1) / 2)) - 3; c = P((a0 + a1) / 2, (b0 + b1) / 2, zz); rz = YAW + math.atan2(b1 - b0, a1 - a0); B.box(wall, c, (L, 2.4, z + h - zz), rz); B.box(trim, (c[0], c[1], z + h - .9), (L, 3.0, .5), rz); p, q = P(a0, b0), P(a1, b1); o = (Vector((c[0], c[1], 0)) - P(A0, B0)).normalized() * 1.2; crenel(wall, p + o, q + o, z + h, .7, max(3, int(L / 2.2)))
    for i, (a, b) in enumerate(pts): zz = min(hf(a, b), z) - 5; tower(P(a, b, zz), R, z + h + hw - zz, roofs[i % len(roofs)], wins=2, fl=i % 2 == 0)
ring(38, 24, 9, 11, 7, 3.2, 6, [blue, blue, red]); ring(68, 53, -6, 10, 12, 3.5, 5, [blue, red, blue, None])
# gate
ga, gb = A0 - 6, B0 - 53; zz = hf(ga, gb) - 4
for s in (-1, 1): tower(P(ga + s * 5.5, gb - 2, zz), 3.3, 23 , blue)
B.box(wall, P(ga, gb - 2, zz), (9, 6, 18), YAW); B.box(glass, P(ga, gb - 5.05, zz + 2), (4.4, .2, 7), YAW); B.box(trim, P(ga, gb - 5.1, zz + 8.8), (6, .5, .8), YAW)
# houses on the slope between the walls
tk = []
for _ in range(5000):
    t = rr.uniform(0, 2 * math.pi); k = rr.uniform(.1, 1); a, b = A0 + math.cos(t) * (40 + 24 * k), B0 + math.sin(t) * (26 + 23 * k)
    if b > B0 + 14 or any((a - x) ** 2 + (b - y) ** 2 < 36 for x, y in tk): continue
    tk.append((a, b)); z = hf(a, b) - 1.5; w, d, h = rr.uniform(4.4, 6.6), rr.uniform(4, 5), rr.uniform(4.5, 8); yw = YAW + rr.uniform(-.5, .5); p = P(a, b, z); B.box(plast, p, (w, d, h), yw); B.gable(rr.choice([blue, red, red, blue]), (p[0], p[1], z + h), (w, d, 3.6), yw, eave=.5, wall=plast); f = Vector((math.sin(yw), -math.cos(yw), 0)); s = Vector((math.cos(yw), math.sin(yw), 0))
    for i in (-1, 1): q = p + f * (d / 2) + s * i * w * .25; B.box(lamp if rr.random() < .45 else glass, (q.x, q.y, z + h - 2.4), (.9, .15, 1.3), yw); B.box(wood, (q.x, q.y, z + h - .4), (w * .5, .12, .25), yw)
    q = p + s * w * .28 + Vector((0, 0, h + 1.2)); B.box(wall, q, (.8, .8, 3.2), yw)
print('houses', len(tk))
# --- bridge going left from the rock
nb = 9; b0 = Vector(P(A0 - 84, B0 - 18, 0)); b1 = Vector(P(-26, 262, 0)); deck = -11.; L = (b1 - b0).length / nb; rz = math.atan2(b1.y - b0.y, b1.x - b0.x); dr = (b1 - b0).normalized(); sdv = Vector((-dr.y, dr.x, 0))
for i in range(nb):
    c = b0.lerp(b1, (i + .5) / nb); p = b0.lerp(b1, i / nb); B.box(wall, (c.x, c.y, deck), (L + .1, 6, 2.6), rz); B.box(wall, (p.x, p.y, -80), (5, 7, 72), rz, taper=.8); B.box(trim, (p.x, p.y, deck - 7.5), (5.2, 7, .8), rz)
    for sg in (-1, 1): q = c + sdv * 3 * sg; B.box(wall, (q.x, q.y, deck + 2.6), (L + .1, .5, 1.1), rz)
    n = 14; R = (L - 4.4) / 2; pr = [c + dr * (R * math.cos(t)) + Vector((0, 0, deck - R * .95 + R * .95 * math.sin(t))) for t in np.linspace(0, math.pi, n)]
    for sg in (-1, 1):
        o = sdv * 3 * sg
        for u, v in zip(pr, pr[1:]): B.quad(wall, u + o, v + o, Vector((v.x, v.y, deck)) + o, Vector((u.x, u.y, deck)) + o)
    for u, v in zip(pr, pr[1:]): B.quad(wall, u + sdv * 3, v + sdv * 3, v - sdv * 3, u - sdv * 3)
# --- roofs of the town just under us
for (u0, d0, top, w, d, h, rf) in ((.70, 12, -5.4, 7, 5.6, 3.6, bluen), (.93, 13, -5.6, 6, 6, 3.4, bluen), (.60, 22, -10, 7, 6, 4, bluen), (.80, 24, -9.6, 8, 6, 4.2, bluen), (1.0, 25, -8, 8, 7, 4, bluen)):
    p = at(u0, d0); yw = YAW + rr.uniform(-.7, .5); B.box(plast, (p.x, p.y, top - 14), (w, d, 14), yw); B.gable(rf, (p.x, p.y, top), (w, d, h), yw, eave=.5, wall=plast); q = p + Vector((math.cos(yw), math.sin(yw), 0)) * w * .26; B.box(near, (q.x, q.y, top + h * .3), (1.0, .9, h * 1.0), yw); B.box(trim, (q.x, q.y, top + h * 1.3), (1.2, 1.1, .2), yw)
    f = Vector((math.sin(yw), -math.cos(yw), 0)); g = p + f * d * .27; B.box(plast, (g.x, g.y, top + .3), (1.7, 1.8, 1.7), yw); B.gable(rf, (g.x, g.y, top + 2.0), (2.0, 1.7, 1.0), yw + math.pi / 2, eave=.2, wall=plast); q = g + f * .92; B.box(lamp, (q.x, q.y, top + .7), (.8, .06, 1.0), yw); B.box(wood, (q.x, q.y, top + .7), (.06, .1, 1.0), yw); B.box(wood, (q.x, q.y, top + 1.15), (.8, .1, .06), yw)
B.done(smooth=('gold',))
# --- islands of rock at the left with small chapels, and the mountains
for i, (a, b, R, zt) in enumerate(((-118, 175, 22, -10), (-30, 330, 26, -4), (-210, 300, 34, 6))):
    x, y = np.meshgrid(np.linspace(-1.5, 1.5, 150), np.linspace(-1.5, 1.5, 150)); an = np.arctan2(y, x); q = np.sqrt(x * x + y * y) * (1 + .2 * fbm(np.cos(an) * 1.5 + i * 7, np.sin(an) * 1.5, 4, i)); z = zt - 80 * ss_(q, .66, 1.25) + (ridged(x * 2.2 + i * 3, y * 2.2, 6, i) - .5) * 14 * ss_(q, .4, .8); grid('isl%d' % i, CAM.x + E1.x * (a + x * R) + E2.x * (b + y * R), CAM.y + E1.y * (a + x * R) + E2.y * (b + y * R), z, cliff)
    B = Build(); hall(a, b, zt - 1, 9, 6, 6, 4.4, YAW + .3, red); tower(P(a + 6.5, b, zt - 1), 2.0, 13, blue, wins=2); B.done()
m = Mat('mount'); p3 = m.xyz(m.pos); up = m.up(); n = m.noise(m.pos, .012, 8, .6); rk = m.mix(m.step(m.noise(m.pos, .03, 9, .7), .35, .65), '#5a4c74', '#9d88a8'); sn = m.step(m.math('ADD', m.math('ADD', up, m.math('MULTIPLY', p3[2], .0011)), m.math('MULTIPLY', n, .5)), 1.02, 1.12); mount = m.bsdf(m.mix(sn, rk, '#f7f0fa'), .9, m.bump(m.noise(m.pos, .05, 9, .7), 1, 7))
for i, (a, b, ra, rb, h) in enumerate(((-820, 1150, 620, 330, 560), (-60, 1750, 700, 380, 640), (760, 2300, 900, 420, 620), (-1900, 2100, 900, 500, 820), (1900, 2200, 900, 500, 700))):
    x, y = np.meshgrid(np.linspace(-1.1, 1.1, 420), np.linspace(-1.1, 1.1, 200)); q = np.sqrt((x * .95) ** 2 + y * y); rg = ridged(x * 1.25 + i * 5.3, y * .9 + i, 8, 40 + i, .46); z = np.clip(1 - q ** 1.25, -.2, 1) * h * (.18 + 1.0 * rg) * .92 - 120; grid('mt%d' % i, CAM.x + E1.x * (a + x * ra) + E2.x * (b + y * rb), CAM.y + E1.y * (a + x * ra) + E2.y * (b + y * rb), z, mount)
# --- the sea of clouds
def puff(x, y, s): 
    wx, wy = x + 26 * s * fbm(x / (90 * s), y / (90 * s), 3, 70), y + 26 * s * fbm(x / (90 * s) + 9, y / (90 * s), 3, 71); big = fbm(wx / (150 * s), wy / (150 * s), 3, 60); b = 1 - billow(wx / (62 * s), wy / (62 * s), 6, 61, .52) * 1.9; return big * 26 * s + b * 21 * s
m = Mat('cloud'); cloud = m.bsdf('#fff4f4', 1., m.bump(m.noise(m.pos, .16, 8, .62), .5, 2.5), spec=0, sss=9, sssr=(1, .8, .8))
a, b = np.meshgrid(np.linspace(-430, 430, 900), np.linspace(28, 560, 620)); a = a * (.25 + b / 560 * .95); z = puff(a, b, .8) + CL; grid('cl1', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, z, cloud)
a, b = np.meshgrid(np.linspace(-1, 1, 1000), np.linspace(0, 1, 420) ** 1.8); b = 540 + b * 6500; a = a * b * 1.35; z = puff(a, b, 3.4) + CL - 22; grid('cl2', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, z, cloud)
# --- trees
gr = leafmat('green', '#2c4a2a', '#6f8f3c', '#a8c455', .4); iv = leafmat('ivy', '#2b4a26', '#5d7f33', '#9cbd4c', .4); pine = leafmat('pine', '#22402f', '#3f6a45', '#6f9a50', .3)
tr = leaves('tr', gr, 900, 1, .24, 5); pn = leaves('pn', pine, 1100, 1, .22, 6, (.42, .42, 1.6), .3, 9); it = []; ip = []
for _ in range(6000):
    a, b = rr.uniform(48, 236), rr.uniform(130, 262)
    q = math.hypot((a - A0) / 92, (b - B0) / 78); z = hf(a, b)
    if z < -14 or q > .95 or any((a - x) ** 2 + (b - y) ** 2 < 11 for x, y in tk) or (q < .42): continue
    tk.append((a, b)); (ip if rr.random() < .5 else it).append((P(a, b, z + (3 if ip and ip[-1] else 1.5)), rr.uniform(1.5, 3.2), rr.uniform(0, 6)))
    if len(it) + len(ip) > 420: break
copies(tr, it); copies(pn, ip); f2 = leaves('f2', iv, 5200, .5, .045, 2, (1, 1, .8), .35, 12, 1.4); hedge_line(f2, (1.12, -.15, -.5), (1.14, -1.9, -.9), 10, .62, 1, .15, .12); hedge_line(f2, (1.16, -.35, -.9), (1.2, -.9, -3.6), 11, .6, 2, 0, .15); hedge_line(f2, (.8, .25, -.5), (-1.0, .25, -.8), 7, .55, 3, .1, .1)
t0 = time.time(); render(os.environ.get('OUT', 'out/castle.exr'), W, S, (2, 5000)); print('render', time.time() - t0)
