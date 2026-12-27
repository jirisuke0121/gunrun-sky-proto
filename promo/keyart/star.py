import sys, time; sys.path.insert(0, '.'); from parts import *
W = int(os.environ.get('W', 640)); S = int(os.environ.get('S', 24)); random.seed(3); reset(); camera(); rr = random.Random(5); CL = -48.
sd = ray(.605, .40); sun(sd, 6.2, '#d9c8ff', 3.); sky('#8f6ad0', '#3f3aa8', '#1b1f6a', .95, sd, '#c9a8ff', 1.6, '#2c2a7a'); bodies(1.8); area((7, -7, 5), (-1, -1, 1), 5, 520, '#b9c4ff'); area((2.2, -1.2, -1.2), (1, -1, 0), .8, 26, '#7fe9ff')
def marble(name, lo, hi, vein, bw=0, bh=0, rough=.32, sc=1.):
    m = Mat(name); w = m.noise(m.pos, .7 / sc, 8, .6, 1.6); v = m.math('ABSOLUTE', m.math('SUBTRACT', w, .5)); c = m.mix(m.noise(m.pos, .5 / sc, 6), lo, hi); c = m.mix(m.step(v, .0, .035, .75, 0), c, vein); c = m.bright(c, m.math('ADD', .74, m.math('MULTIPLY', m.attr(), .42))); b = None
    if bw: cc, ff = m.brick(m.wall_uv(), bw, bh, .02 * bh * 2, .5, .3); c = m.bright(c, m.math('ADD', .8, m.math('MULTIPLY', m.xyz(cc)[0], .3))); c = m.mix(m.math('MULTIPLY', ff, .6), c, '#17163a'); b = m.bump(m.math('MULTIPLY', ff, -1), .7, .04 * bw)
    return m.bsdf(c, rough, m.bump(m.noise(m.pos, 9 / sc, 6), .12, .02 * sc, b), spec=.5)
white = marble('white', '#b9b6d2', '#ebe8f5', '#7f7aa8', .8, .42, .4); slab = marble('slab', '#4a4a86', '#7674b4', '#c9c4ee', rough=.22); far = marble('far', '#aeabd0', '#e6e2f4', '#7a76a6', 2.4, 1.2, .5, 4); navy = marble('navy', '#1e2560', '#38449a', '#8f9be0', rough=.3, sc=3)
gold = plain('gold', '#e9bd6c', .24, metal=1); cy = glow('cy', '#86ecff', 7); lamp = glow('lamp', '#ffc277', 6); vio = glow('vio', '#c79bff', 6); dark = plain('dark', '#0e1030', .3)
m = Mat('rock'); n = m.noise(m.pos, .16, 9, .66); c = m.mix(m.step(n, .32, .7), '#2f2c62', '#7f79b8'); c = m.mix(m.step(m.up(), .7, .9), c, '#4e6fa0'); rock = m.bsdf(c, .9, m.bump(m.noise(m.pos, .4, 9, .74), 1, 1.3))
m = Mat('crys'); c = m.mix(m.obj(), '#59c8ff', '#b27bff'); fr_ = m.n('ShaderNodeLayerWeight'); crys = m.bsdf(c, .08, spec=1., emit=c, est=.9, coat=1)
# --- our roof: dark marble with the constellations let into it
paving(slab, -13, .64, -11, -.40, 1.25, .95, .012, drop=.006); B = Build(); B.box(white, (-6.05, -5.45, -16), (14.0, 11.0, 15.75), tint=.9)
def kerb(x0, y0, x1, y1, n):
    for i in range(n): t = (i + .5) / n; L = math.hypot(x1 - x0, y1 - y0) / n; B.box(white, (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, -.42), (L - .008, .40, .46), math.atan2(y1 - y0, x1 - x0), rr.random())
kerb(-12, -.19, 1.05, -.19, 9); kerb(.85, -.39, .85, -10.5, 7)
B.box(gold, (.63, -5.3, -.03), (.035, 9.85, .045)); B.box(gold, (-5.7, -.40, -.03), (12.7, .035, .045)); B.box(gold, (1.06, -5.3, -.30), (.03, 10.6, .05)); B.box(white, (1.03, -5.4, -.78), (.4, 11.1, .2)); B.box(gold, (1.24, -5.4, -.70), (.02, 11.1, .05)); B.box(white, (-6, .1, -.78), (14.3, .4, .2)); B.box(white, (1.03, .1, -.78), (.4, .4, .2)); B.box(gold, (-6, .31, -.70), (14.4, .02, .05))
st = [(.1, -1.0), (-.55, -1.75), (-.2, -2.7), (-1.35, -2.35), (-2.1, -1.35), (-1.55, -3.4), (-3.0, -2.6), (-3.4, -1.1), (-.45, -3.7), (.3, -3.2)]
for i, j in ((0, 1), (1, 2), (1, 3), (3, 4), (3, 5), (5, 6), (6, 7), (4, 7), (2, 9), (2, 8), (5, 8)):
    a, b = Vector((*st[i], 0)), Vector((*st[j], 0)); c = (a + b) / 2; B.box(cy, (c.x, c.y, -.012), ((b - a).length - .16, .016, .016), math.atan2(b.y - a.y, b.x - a.x))
for x, y in st: B.lathe(gold, (x, y, -.02), [(.085, 0), (.085, .026), (.06, .028)], 20); B.lathe(cy, (x, y, -.02), [(.058, .0), (.058, .032), (.001, .036)], 16)
for i in range(7):   # blind arches with a light inside
    y = -1.05 - i * 1.5; B.box(navy, (.98, y, -3.6), (.1, .86, 2.1)); B.box(vio if i % 2 else cy, (1.0, y, -3.5), (.12, .05, 1.5)); 
    for s in (-1, 1): B.box(white, (1.02, y + s * .52, -3.7), (.2, .16, 2.4)); B.box(gold, (1.06, y + s * .52, -1.42), (.2, .2, .06))
    B.box(white, (1.02, y, -1.36), (.22, 1.3, .2))
# --- floating islands
def ss_(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def island(c, R, depth, seed, k=1.):
    n, mm = 120, 70; th = np.linspace(0, 2 * np.pi, n + 1); s = np.linspace(0, 1, mm); T_, S_ = np.meshgrid(th, s); w = 1 + .2 * fbm(np.cos(T_) * 1.4 + seed * 3, np.sin(T_) * 1.4 + 2, 4, seed); topn = mm // 4
    r_ = np.where(S_ < .25, S_ / .25, np.clip(1 - ((S_ - .25) / .75) ** 1.25, 0, 1) ** .8) * R * w; z = np.where(S_ < .25, 0, -((S_ - .25) / .75) ** .9 * depth); q = ridged(np.cos(T_) * 2.6 + seed, np.sin(T_) * 2.6 + S_ * 3.2, 6, seed + 4) - .5; r_ = r_ * (1 + np.where(S_ > .25, q * .55, 0)); z = z + np.where(S_ < .25, fbm(np.cos(T_) * r_ / 9, np.sin(T_) * r_ / 9, 4, seed) * 1.2, q * depth * .16)
    grid('isl', c[0] + r_ * np.cos(T_), c[1] + r_ * np.sin(T_), c[2] + z, rock)
def crystal(p, h, tilt, rz, r=.2):
    V = [(math.cos(i * math.pi / 3) * r * (1 if k else .72), math.sin(i * math.pi / 3) * r * (1 if k else .72), z) for k, z in ((0, 0), (1, .12), (1, .72)) for i in range(6)] + [(0, 0, 1)]; F = [(k * 6 + i, k * 6 + (i + 1) % 6, k * 6 + 6 + (i + 1) % 6, k * 6 + 6 + i) for k in (0, 1) for i in range(6)] + [(12 + i, 12 + (i + 1) % 6, 18) for i in range(6)]
    o = mesh('crys', V, F, crys); o.location = p; o.scale = (h, h, h); o.rotation_euler = (tilt * math.cos(rz), tilt * math.sin(rz), rz)
def cluster(p, s, n=7):
    for i in range(n): t = i * 2.4; k = s * rr.uniform(.45, 1) * (1.3 if i == 0 else .8); crystal(Vector(p) + Vector((math.cos(t), math.sin(t), 0)) * s * .22 * min(i, 1) * rr.uniform(.8, 1.7), k, 0 if i == 0 else rr.uniform(.25, .7), t + math.pi / 2)
# --- the observatory
OC = P(112, 158, -6); island(OC, 48, 58, 3); L = lambda x, y, z=0: OC + E1 * x + E2 * y + Vector((0, 0, z))
def ringcol(c, R, h, n, mat=far):
    for i in range(n): t = i / n * 2 * math.pi; B.lathe(mat, (c[0] + math.cos(t) * R, c[1] + math.sin(t) * R, c[2]), [(.85, 0), (.85, .5), (.55, .8), (.48, h - .9), (.8, h - .4), (.8, h)], 10, .9)
B.lathe(far, L(0, 0, -1), [(27, 0), (27, 3), (26, 3), (26, 4), (.1, 4)], 48); B.lathe(gold, L(0, 0, 2.7), [(26.2, 0), (26.4, .15), (26.2, .3)], 48)
c = L(0, 0, 3); B.lathe(far, c, [(17, 0), (17, 11)], 48); ringcol(c, 20, 10.4, 28); B.lathe(far, c, [(21.4, 10.4), (21.4, 11.8), (22, 12), (22, 13), (15.5, 13)], 48); B.lathe(gold, c, [(22.05, 12.2), (22.25, 12.5), (22.05, 12.8)], 48)
for i in range(28): t = (i + .5) / 28 * 2 * math.pi; B.box(lamp if i % 3 else vio, (c[0] + math.cos(t) * 16.95, c[1] + math.sin(t) * 16.95, c[2] + 2), (.3, 1.5, 5.6), t)
c2 = L(0, 0, 16); B.lathe(far, c2, [(14.6, 0), (14.2, 9), (15.2, 9.6), (15.2, 10.8), (13.6, 10.8)], 48); B.lathe(gold, c2, [(15.25, 9.8), (15.45, 10.2), (15.25, 10.6)], 48)
for i in range(20): t = i / 20 * 2 * math.pi; q = (c2[0] + math.cos(t) * 14.35, c2[1] + math.sin(t) * 14.35, c2[2] + 2.2); B.box(lamp if i % 2 else dark, q, (.3, 1.3, 4.6), t); t2 = t + math.pi / 20; B.box(far, (c2[0] + math.cos(t2) * 14.5, c2[1] + math.sin(t2) * 14.5, c2[2]), (1, .9, 9), t2)
# dome with an open slit, and the telescope looking up and to the left
c3 = L(0, 0, 26.8); R = 13.2; face = math.atan2((CAM - OC).y, (CAM - OC).x) + .45; hw = .19; V = []; F = []; na, nb_ = 72, 22
for j in range(nb_ + 1):
    for i in range(na): t = face + hw + (2 * math.pi - 2 * hw) * i / (na - 1); e = j / nb_ * 1.40; V.append((c3[0] + R * math.cos(t) * math.cos(e), c3[1] + R * math.sin(t) * math.cos(e), c3[2] + R * math.sin(e)))
F = [(j * na + i, j * na + i + 1, (j + 1) * na + i + 1, (j + 1) * na + i) for j in range(nb_) for i in range(na - 1)]; B._(navy, V, F, .7); B.dome(dark, c3, R * .96, 32, 1); B.dome(gold, (c3[0], c3[1], c3[2] + R * .955), 2.4, 20, .35)
for i in range(16):
    t = face + hw + (2 * math.pi - 2 * hw) * i / 15; pts = [(math.cos(e) * R * 1.008, math.sin(e) * R * 1.008) for e in np.linspace(0, 1.40, 16)]
    for (r0, z0), (r1, z1) in zip(pts, pts[1:]): f = lambda r, z, o: (c3[0] + r * math.cos(t) - o * math.sin(t), c3[1] + r * math.sin(t) + o * math.cos(t), c3[2] + z); B.quad(gold, f(r0, z0, -.13), f(r0, z0, .13), f(r1, z1, .13), f(r1, z1, -.13))
d = Vector((math.cos(face), math.sin(face), .95)).normalized(); a = Vector(c3) + Vector((0, 0, 4)); u_ = d.cross(Vector((0, 0, 1))).normalized(); v_ = d.cross(u_)
def tube(a, d, prof, mat, n=24):
    V = [tuple(a + d * z + (u_ * math.cos(2 * math.pi * i / n) + v_ * math.sin(2 * math.pi * i / n)) * r) for r, z in prof for i in range(n)]; B._(mat, V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)], .8)
tube(a, d, [(1.5, 0), (1.5, 9), (2.0, 9.2), (2.0, 18), (2.3, 18.1), (2.3, 19)], far); tube(a, d, [(2.32, 18.3), (2.45, 18.5), (2.32, 18.8)], gold); tube(a, d, [(2.02, 9.6), (2.15, 9.8), (2.02, 10.1)], gold); tube(a, d, [(1.9, 18.7), (.01, 18.7)], cy)
# armillary rings around the dome
ctr = Vector(c3) + Vector((0, 0, 8.5))
for R_, ax, w in ((25, (.35, -.25, 1), .5), (28.5, (-.55, .2, .8), .42), (22, (.9, .3, .55), .36)):
    ax = Vector(ax).normalized(); p1 = ax.cross(Vector((0, 0, 1.0001))).normalized(); p2 = ax.cross(p1); n = 160; V = []
    for i in range(n): t = i / n * 2 * math.pi; r0 = p1 * math.cos(t) + p2 * math.sin(t); V += [ctr + r0 * (R_ + a_) + ax * b_ for a_, b_ in ((-w * .3, -w), (w * .3, -w), (w * .3, w), (-w * .3, w))]
    B._(gold, [tuple(v) for v in V], [(i * 4 + j, i * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + (j + 1) % 4, ((i + 1) % n) * 4 + j) for i in range(n) for j in range(4)], .5)
    for k in range(3): t = k * 2.1 + R_; q = ctr + (p1 * math.cos(t) + p2 * math.sin(t)) * R_; B.dome(cy if k % 2 else vio, tuple(q), 1.15, 14); B.lathe(cy if k % 2 else vio, tuple(q), [(.01, -1.15), (.8, -.8), (1.15, 0)], 14)
# small towers, stairs, a hanging bridge to the islets
for x, y, h, r in ((-30, -14, 13, 3.0), (31, -8, 16, 3.4), (-20, 22, 20, 3.0)):
    q = L(x, y, -1); B.lathe(far, q, [(r * 1.2, 0), (r, 1.4), (r * .92, h), (r * 1.25, h + .8), (r * 1.25, h + 1.6)], 24); B.lathe(navy, (q[0], q[1], q[2] + h + 1.6), [(r * 1.3, 0), (r * .8, r * 1.1), (.05, r * 3)], 24); B.lathe(gold, (q[0], q[1], q[2] + h + 1.6 + r * 2.9), [(.1, 0), (.35, .4), (.05, .9), (.03, 2.4)], 8)
    for k in range(3): t = math.atan2(CAM.y - q[1], CAM.x - q[0]) + (k - 1) * .7; B.box(lamp, (q[0] + math.cos(t) * r * .95, q[1] + math.sin(t) * r * .95, q[2] + h * .62), (.3, .8, 2.6), t)
for i in range(16): B.box(far, L(0, -27.4 - i * .8, 2.4 - i * .28), (11 + i * .3, .9, .5), YAW)
B.done(smooth=('gold',))
for (x, y, s) in ((-38, -10, 9), (38, -20, 8), (-12, -40, 7), (20, -36, 9), (43, 6, 11), (-44, 8, 8)): cluster(L(x, y, -.5), s)
for i, (u0, dist, z, R, dp) in enumerate(((.655, 120, -30, 9, 13), (.93, 88, -27, 12, 17), (.50, 210, 6, 13, 18), (.33, 330, 26, 24, 34), (.16, 190, 14, 12, 17), (.04, 300, 40, 26, 36), (.97, 300, 52, 24, 32), (.57, 480, -8, 24, 30), (.59, 74, -22, 5, 8))):
    p = at(u0, dist, z); island(p, R, dp, 11 + i); cluster(p + Vector((0, 0, -.4)), R * rr.uniform(.55, .9), 6); cluster(p + E1 * R * .5, R * .4, 4)
for i in range(14): u0 = rr.uniform(.0, 1); d0 = rr.uniform(90, 380); crystal(at(u0, d0, rr.uniform(-25, d0 * .22)), rr.uniform(1.4, 4.2), rr.uniform(-.3, .3), rr.uniform(0, 6), .24)
# --- the sea of clouds
def puff(x, y, s): 
    wx, wy = x + 26 * s * fbm(x / (90 * s), y / (90 * s), 3, 70), y + 26 * s * fbm(x / (90 * s) + 9, y / (90 * s), 3, 71); return fbm(wx / (150 * s), wy / (150 * s), 3, 60) * 26 * s + (1 - billow(wx / (62 * s), wy / (62 * s), 6, 61, .52) * 1.9) * 21 * s
m = Mat('cloud'); cloud = m.bsdf('#cfc9ff', 1., m.bump(m.noise(m.pos, .16, 8, .62), .5, 2.5), spec=0, sss=9, sssr=(.8, .8, 1))
a, b = np.meshgrid(np.linspace(-430, 430, 900), np.linspace(28, 560, 620)); a = a * (.25 + b / 560 * .95); grid('cl1', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, puff(a, b, .8) + CL, cloud)
a, b = np.meshgrid(np.linspace(-1, 1, 1000), np.linspace(0, 1, 420) ** 1.8); b = 540 + b * 6500; a = a * b * 1.35; grid('cl2', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, puff(a, b, 3.4) + CL - 22, cloud)
t0 = time.time(); render(os.environ.get('OUT', 'out/star.exr'), W, S, (2, 5000), eval(os.environ.get('CROP', 'None'))); print('render', time.time() - t0)
