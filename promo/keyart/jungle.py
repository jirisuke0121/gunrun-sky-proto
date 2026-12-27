import sys, time; sys.path.insert(0, '.'); from parts import *
W = int(os.environ.get('W', 640)); S = int(os.environ.get('S', 24)); random.seed(3); reset(); camera(); rr = random.Random(5); GL = -44.
sd = ray(.605, .44); sun(sd, 9, '#ffd08a', .8); sky('#ffe3ae', '#b5dcc4', '#5fa8b0', 1.25, sd, '#ffe0a0', 2.5, '#5c7a4a'); bodies(1.7); area((7, -7, 5), (-1, -1, 1), 5, 720, '#e2f2ea')
def ruin(name, lo, hi, bw, bh, moss=.9, sc=1.):
    m = Mat(name); uv = m.wall_uv(); cc, ff = m.brick(uv, bw, bh, .03 * bh * 2, .5, .4); r = m.xyz(cc)[0]; n = m.noise(m.pos, .5 / sc, 8, .64); c = m.mix(m.step(n, .3, .72), lo, hi); c = m.bright(c, m.math('ADD', .7, m.math('MULTIPLY', r, .5))); c = m.mix(m.math('MULTIPLY', ff, .7), c, '#2f3324'); st = m.noise(m.scale(m.pos, (1.6 / sc, 1.6 / sc, .15 / sc)), 1, 5); c = m.mix(m.math('MULTIPLY', m.step(st, .48, .75), .5), c, '#4a4c3a')
    ms = m.mix(m.noise(m.pos, 3 / sc, 6), '#4a6a1e', '#9db53a'); k = m.math('ADD', m.math('MULTIPLY', m.step(m.up(), .3, .9), .13), m.noise(m.pos, 1.1 / sc, 9, .74)); c = m.mix(m.math('MULTIPLY', m.step(k, .53, .66), moss), c, ms)
    return m.bsdf(c, .92, m.bump(m.noise(m.pos, 7 / sc, 8, .72), .55, .04 * sc, m.bump(m.math('MULTIPLY', ff, -1), .8, .06 * bw)))
near = ruin('near', '#8f8a70', '#c9bf98', .8, .4, .85, .55); wall = ruin('wall', '#6f6850', '#c4b688', 2.2, 1.1, .9, 3.); trim = ruin('trim', '#a9a07e', '#dfd3a8', 3, 2, .45, 3.); dark = plain('dark', '#14170f', .9)
m = Mat('slab'); n = m.noise(m.pos, 1.1, 8, .62); c = m.mix(m.step(n, .3, .7), '#77745c', '#bdb490'); ms = m.mix(m.noise(m.pos, 7, 6), '#41601c', '#93ab36'); c = m.bright(c, m.math('ADD', .66, m.math('MULTIPLY', m.attr(), .6))); c = m.mix(m.math('MULTIPLY', m.step(m.noise(m.pos, .75, 9, .7), .5, .66), .9), c, ms); slab = m.bsdf(c, m.math('ADD', .45, m.math('MULTIPLY', n, .5)), m.bump(m.noise(m.pos, 14, 9, .74), .7, .03), spec=.4)
gold = plain('gold', '#d9a441', .35, metal=1); fire = glow('fire', '#ffa040', 9)
# --- our roof: a temple platform with a carved band
paving(slab, -13, .60, -11, -.44, 1.15, .8, .03, drop=.05); B = Build(); B.box(near, (-6.05, -5.45, -16), (14.0, 11.0, 15.7), tint=.9); B.box(slab, (-6, -5.6, -.3), (13, 10.6, .12), tint=.05)
def kerb(x0, y0, x1, y1, n):
    for i in range(n):
        if rr.random() < .1: continue
        t = (i + .5) / n; L = math.hypot(x1 - x0, y1 - y0) / n; B.box(near, (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, -.45), (L - .02, .5, .47 + rr.uniform(-.09, .03)), math.atan2(y1 - y0, x1 - x0) + rr.uniform(-.015, .015))
kerb(-12, -.2, 1.06, -.2, 12); kerb(.84, -.46, .84, -10.5, 10)
B.box(near, (1.02, -5.4, -.72), (.5, 11.3, .26)); B.box(near, (-6, .12, -.72), (14.4, .5, .26)); B.box(near, (1.02, -5.4, -2.35), (.42, 11.3, .22))
for i in range(12):   # carved panels: a face / a spiral
    y = -.75 - i * .98; x = 1.0; B.box(near, (x, y, -2.1), (.16, .86, 1.3)); 
    if i % 2 == 0:
        for a, z, w, h in ((-.18, -1.32, .16, .13), (.18, -1.32, .16, .13), (0, -1.55, .13, .22), (0, -1.86, .46, .1), (-.33, -1.6, .1, .75), (.33, -1.6, .1, .75), (0, -1.12, .74, .12)): B.box(near, (x + .1, y + a, z), (.12, w, h))
    else:
        for k in range(3): s = .72 - k * .22; [B.box(near, (x + .1, y + o[0] * s / 2, -1.47 + o[1] * s / 2 - (s / 2 if o[1] == 0 else 0)), (.1, s if o[1] else .08, .08 if o[1] else s)) for o in ((0, 1), (1, 0), (0, -1), (-1, 0))]
# --- the pyramid
def ss_(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def pyramid(a, b, s, n, tier, base, yaw, top=True):
    p = P(a, b, base); X = Vector((math.cos(yaw), math.sin(yaw), 0)); Yv = Vector((-math.sin(yaw), math.cos(yaw), 0)); L = lambda x, y, z: p + X * x + Yv * y + Vector((0, 0, z)); led = []
    for i in range(n):
        w = s * (1 - i / (n + 2.2)); z = i * tier; B.box(wall, L(0, 0, z), (w, w, tier * .84), yaw, taper=.965); B.box(trim, L(0, 0, z + tier * .82), (w * .985, w * .985, tier * .18), yaw)
        k = int(w / (tier * .9)); 
        for j in range(k):
            u = (j + .5) / k * w - w / 2
            if abs(u) > s * .13: B.box(wall, L(u, -w / 2 + .1, z + tier * .16), (tier * .42, .7, tier * .48), yaw); B.box(wall, L(w / 2 - .1, u, z + tier * .16), (.7, tier * .42, tier * .48), yaw); B.box(wall, L(-w / 2 + .1, u, z + tier * .16), (.7, tier * .42, tier * .48), yaw)
        led.append((w, z + tier))
    H = n * tier; w0, w1 = s / 2, s * (1 - (n - 1) / (n + 2.2)) / 2; ns = int(H / .62); sw = s * .17
    for i in range(ns): t = i / ns; y = -(w0 + tier * .75) * (1 - t) - (w1 + .1) * t; B.box(trim, L(0, y + 3, t * H), (sw, 6, .62), yaw)
    for sg in (-1, 1):
        for i in range(ns // 3): t = i * 3 / ns; y = -(w0 + tier * .75) * (1 - t) - (w1 + .1) * t; B.box(wall, L(sg * (sw / 2 + s * .015), y + 3, t * H), (s * .03, 6.8, 3.1), yaw)
    if top:
        w = w1 * 1.5; h = tier * 1.5; B.box(wall, L(0, .5, H), (w, w * .8, h), yaw, taper=.96); B.box(trim, L(0, .5, H + h), (w * 1.12, w * .92, h * .16), yaw); B.box(wall, L(0, .8, H + h * 1.16), (w * .94, w * .7, h * .55), yaw, taper=.86); B.box(trim, L(0, .8, H + h * 1.7), (w * .92, w * .66, h * .1), yaw)
        for i in (-1, 0, 1): B.box(dark, L(i * w * .28, .5 - w * .4 - .02, H), (w * .15, .5, h * .74), yaw)
        for i, k in enumerate((.72, .6, .44)): B.box(wall, L(0, 1.2, H + h * (1.8 + i * .52)), (w * k, w * .22, h * .5), yaw); [B.box(dark, L((j - 1.5) * w * k * .24, 1.2 - w * .11 - .02, H + h * (1.9 + i * .52)), (w * .07, .3, h * .26), yaw) for j in range(4)]
        for sg in (-1, 1): q = L(sg * w * .62, -w * .2, H); B.lathe(trim, q, [(.9, 0), (.6, 1), (1.1, 1.5)], 10); B.dome(fire, (q.x, q.y, q.z + 1.4), .8, 8, 1.6)
    return L, led, H
L1, led1, H1 = pyramid(146, 205, 104, 9, 7.4, GL - 4, YAW + .16); L2, led2, H2 = pyramid(-95, 330, 74, 7, 7, GL - 6, YAW - .2); L3, led3, H3 = pyramid(12, 430, 70, 8, 6.6, GL - 4, YAW + .1)
B.done(bevel=0)
# --- ground, river
riv = lambda b: 26 + 26 * np.sin(b / 85. + .6) + (b - 60) * .16
def gnd(a, b): 
    h = GL - 6 + 13 * fbm(a / 120, b / 120, 5, 3) + ss_(np.abs(a - 40), 250, 900) * 60 * (.5 + fbm(a / 260, b / 260, 4, 8)); k = 1 - ss_(np.abs(a - riv(b)), 9, 24); return h * (1 - k) + (GL - 13) * k
m = Mat('ground'); ground = m.bsdf(m.mix(m.noise(m.pos, .2, 8), '#23331a', '#4a6128'), .95)
a, b = np.meshgrid(np.linspace(-1, 1, 420), np.linspace(0, 1, 420) ** 1.6); b = 10 + b * 3600; a = a * (90 + b * 1.35); grid('ground', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, gnd(a, b), ground)
m = Mat('water'); water = m.bsdf('#2c5a4c', .12, m.bump(m.noise(m.pos, .3, 6), .4, .8), spec=.6); a, b = np.meshgrid(np.linspace(-200, 500, 40), np.linspace(10, 1500, 60)); grid('water', CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, a * 0 + GL - 11.4, water)
# --- trees
def treemat(name, lo, hi, tl): 
    m = Mat(name); c = m.mix(m.attr(), lo, hi); o = m.obj(); c = m.mix(m.math('MULTIPLY', o, .55), c, '#93a63a'); c = m.bright(c, m.math('ADD', .6, m.math('MULTIPLY', o, .7))); return m.bsdf(c, .6, spec=.25, trans=(tl, .42))
g1, g2, g3 = treemat('g1', '#1f3d16', '#4f7a28', '#9cc43c'), treemat('g2', '#28481a', '#6b8f30', '#b9cf48'), treemat('g3', '#17361f', '#3d6b35', '#7fb04a'); bark = plain('bark', '#5a4a38', .95); core = plain('core', '#14230f', 1)
srcs = []
for i, (mt, sq) in enumerate(((g1, (1, 1, .62)), (g2, (1, 1, .75)), (g3, (.85, .85, .95)), (g2, (1.15, 1.15, .42)))):
    o = leaves('tree%d' % i, mt, 2600, 1, .11, 20 + i, sq, .72, 13, 1.7); srcs.append(o)
cb = Build(); cb.lathe(core, (0, 0, -.1), [(.01, -.35), (.55, -.2), (.62, .05), (.45, .3), (.01, .42)], 10); cb.lathe(bark, (0, 0, -3.2), [(.09, 0), (.05, 3)], 7); cs = [o for o in cb.done().values()]
its = [[], [], [], []]; n = 0; g = lambda a, b: float(gnd(np.array([a]), np.array([b]))[0])
def busy(a, b): 
    for (pa, pb, hs, y) in ((146, 205, 57, .16), (-95, 330, 41, -.2), (12, 430, 39, .1)):
        dx, dy = a - pa, b - pb; c, s = math.cos(y), math.sin(y); u, v = dx * c + dy * s, -dx * s + dy * c
        if abs(u) < hs and -hs - 6 < v < hs: return True
    return abs(a - riv(b)) < 14
while n < 12500:
    b = 14 + 1000 * rr.random() ** 1.75; a = rr.uniform(-.75, 1.05) * (40 + b * 1.22)
    if busy(a, b): continue
    k = rr.choices([0, 1, 2, 3], [4, 3, 3, 1.4])[0]; s = rr.uniform(4.4, 8.6) * (1.25 if k == 3 else 1) * (1 + b / 1500); z = g(a, b) + s * rr.uniform(.55, .95) + (rr.uniform(4, 9) if k == 3 else 0)
    if b < 60: z = min(z, -13 - rr.random() * 6) if b > 30 else min(z, -11 - rr.random() * 5)
    its[k].append((P(a, b, z), (s, s, s * rr.uniform(.85, 1.15)), rr.uniform(0, 6.3))); n += 1
for i, o in enumerate(srcs): copies(o, its[i])
allp = sum(its, []); [copies(c, [(p, s, r) for p, s, r in allp if (p - CAM).length < 420]) for c in cs]
# plants on the pyramid ledges
sh = leaves('shrub', g1, 1500, 1, .15, 33, (1, 1, .8), .5, 9, 1.8); it = []
for L, led, cnt in ((L1, led1, 95), (L2, led2, 40), (L3, led3, 40)):
    for _ in range(cnt):
        w, z = rr.choice(led); u = rr.uniform(-.5, .5) * w; f = rr.random(); q = L(u, -w / 2 + 1.2, z) if f < .6 else L(w / 2 * rr.choice([-1, 1]) * .97, u, z)
        if f < .6 and abs(u) < 11: continue
        it.append((q, rr.uniform(1.0, 3.4), rr.uniform(0, 6)))
copies(sh, it)
# --- karst towers
m = Mat('karst'); n_ = m.noise(m.scale(m.pos, (1, 1, .3)), .03, 9, .68); up = m.up(); rk = m.mix(m.step(n_, .35, .68), '#6f7360', '#c2bd9d'); gv = m.mix(m.noise(m.pos, .06, 8, .7), '#2e4d20', '#7d9a3c'); karst = m.bsdf(m.mix(m.step(m.math('ADD', m.math('MULTIPLY', up, .8), m.math('MULTIPLY', m.noise(m.pos, .035, 9, .7), .9)), .62, .86), rk, gv), .95, m.bump(m.noise(m.scale(m.pos, (1, 1, .4)), .09, 9, .75), 1, 5))
x, y = np.meshgrid(np.linspace(-1.4, 1.4, 130), np.linspace(-1.4, 1.4, 130)); an = np.arctan2(y, x)
for i, (a, b, R, h) in enumerate(((-330, 560, 60, 190), (-250, 690, 55, 150), (-430, 640, 70, 240), (-520, 880, 90, 260), (-150, 900, 70, 170), (-60, 1150, 80, 210), (-300, 1200, 110, 300), (120, 1300, 90, 190), (330, 760, 70, 200), (430, 640, 75, 270), (520, 820, 90, 250), (300, 1150, 90, 260), (620, 1100, 120, 330), (-760, 1300, 130, 340), (210, 1700, 130, 260), (-150, 1900, 170, 330), (820, 1500, 170, 380))):
    q = np.sqrt(x * x + y * y) * (1 + .22 * fbm(np.cos(an) * 1.5 + i * 7, np.sin(an) * 1.5, 4, i)); z = GL - 20 + h * (1 - ss_(q, .5, 1.12)) * (.86 + .3 * fbm(x * 1.8 + i, y * 1.8, 6, i + 3)) ; grid('k%d' % i, CAM.x + E1.x * (a + x * R) + E2.x * (b + y * R), CAM.y + E1.y * (a + x * R) + E2.y * (b + y * R), z, karst)
# a waterfall on the right-hand tower
wf = Mat('fall'); wfm = wf.bsdf('#f2fbf6', .6, emit='#dff5ea', est=.35); 
for (a, b, w, zt, zb) in ((392, 572, 9, 120, -40), (404, 570, 4, 116, -40), (-318, 505, 7, 78, -40)):
    V = []; F = []; N = 26
    for i in range(N + 1): t = i / N; z = zt + (zb - zt) * t; ww = w * (.7 + .5 * t + .12 * math.sin(i * 1.7)); q = P(a, b - 14 * t ** .6, z); V += [q - E1 * ww / 2, q + E1 * ww / 2]
    F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)]; mesh('fall', V, F, wfm)
# --- in front: vines on the edge, a palm at the lower right, ferns
iv = leafmat('ivy', '#2a4a18', '#6b8c2c', '#b4d048', .45); f2 = leaves('f2', iv, 5200, .5, .05, 2, (1, 1, .8), .35, 12, 1.5); hedge_line(f2, (1.1, -.1, -.3), (1.16, -2.2, -.55), 11, .6, 1, .1, .1)
for (y, L_) in ((-.4, 3.6), (-.85, 2.2), (-1.5, 3.0), (-2.6, 1.5), (-3.4, 2.4)): hedge_line(f2, (1.2, y, -.5), (1.24, y + rr.uniform(-.2, .2), -.5 - L_), int(L_ * 4), .3, int(y * 10) + 60, 0, .05)
hedge_line(f2, (.9, .3, -.4), (-1.6, .3, -.6), 10, .55, 3, .1, .1); hedge_line(f2, (.95, -.15, .02), (.55, -.25, .02), 3, .32, 5, 0, .05)
def frond(name, mat, L, n, lw, ll, droop):
    V = []; F = []; T = []
    for i in range(n):
        t = (i + .5) / n; c = Vector((L * t, 0, L * (.42 * t - droop * t * t))); dv = Vector((1, 0, .42 - 2 * droop * t)).normalized(); l = ll * math.sin(math.pi * min(t * .92 + .08, 1)) ** .6
        for sg in (-1, 1): d = (Vector((.55, sg * 1, -.35 - .3 * t)) + Vector((rr.uniform(-.08, .08), 0, rr.uniform(-.1, .1)))).normalized(); e = c + d * l; k = len(V); V += [c - dv * lw, c + d * l * .45 + dv * lw * .8, e, c + d * l * .45 - dv * lw * .8]; F.append((k, k + 1, k + 2, k + 3)); T.append(rr.random())
    return mesh(name, V, F, mat, False, T)
pm = leafmat('palm', '#2f5a1c', '#7ba033', '#c8dc50', .5); fr = frond('frond', pm, 1, 46, .012, .30, .75); fern = frond('fern', pm, 1, 30, .016, .17, .8)
def palm(p, s, n=17):
    for i in range(n): o = bpy.data.objects.new('fr', fr.data); link(o); o.location = p; k = s * rr.uniform(.8, 1.1); o.scale = (k, k, k * rr.uniform(.5, 1.5)); o.rotation_euler = (rr.uniform(-.2, .2), rr.uniform(-.5, .25), i * 2.4 + rr.uniform(-.2, .2))
    tb = Build(); tb.lathe(bark, (p[0], p[1], p[2] - 16), [(.28, 0), (.2, 15.6), (.3, 16)], 10); tb.done()
palm(at(.80, 8.5, -3.3), 3.4); palm(at(.965, 10, -2.6), 3.9); palm(at(.655, 14, -6.2), 3.8); palm(at(.88, 17, -6.8), 4.4); palm(at(.57, 24, -10), 4.5)
for i in range(16): o = bpy.data.objects.new('fe', fern.data); link(o); o.location = (1.02 + rr.uniform(-.1, .1), -.12 + rr.uniform(-.25, .2), -.12); k = rr.uniform(.35, .62); o.scale = (k,) * 3; o.rotation_euler = (0, rr.uniform(-.5, .1), rr.uniform(-1.9, 1.6))
gs = leaves('gs', iv, 900, .5, .035, 77, (1, 1, .28), .2, 14, 2.6); hedge_line(gs, (.86, -.3, .0), (.86, -4.2, .0), 12, .5, 9, 0, .1); hedge_line(gs, (.4, -.2, .0), (-5, -.2, .0), 11, .45, 10, 0, .09)
fr.hide_render = fern.hide_render = True
t0 = time.time(); render(os.environ.get('OUT', 'out/jungle.exr'), W, S, (2, 4000)); print('render', time.time() - t0)
