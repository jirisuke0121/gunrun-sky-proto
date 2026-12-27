import sys, time; sys.path.insert(0, '.'); from parts import *
W = int(os.environ.get('W', 640)); S = int(os.environ.get('S', 24)); random.seed(4); reset(); camera(); SEA = -42.
sd = ray(.605, .44); sun(sd, 8.5, '#ffc98e', .8); sky('#ffd2b4', '#a5cdf0', '#4a94dc', 1.45, sd, '#ffdcae', 2.5, '#6f93a8'); bodies(1.7)
area((7, -7, 5), (-1, -1, 1), 5, 760, '#dbe8ff')
# --- materials
m = Mat('plaster'); n1 = m.noise(m.pos, .7, 6, .6); st = m.noise(m.scale(m.pos, (3, 3, .25)), 1, 4); c = m.mix(m.step(n1, .35, .7), '#efe9dc', '#fbf8f0'); c = m.mix(m.math('MULTIPLY', m.step(st, .52, .78), .45), c, '#b9a98f'); c = m.bright(c, m.math('ADD', .86, m.math('MULTIPLY', m.attr(), .16))); plaster = m.bsdf(c, .9, m.bump(m.noise(m.pos, 9, 6, .65), .35, .03))
def warm(name, a, b): 
    m = Mat(name); c = m.mix(m.noise(m.pos, .8, 5), a, b); c = m.bright(c, m.math('ADD', .8, m.math('MULTIPLY', m.attr(), .35))); return m.bsdf(c, .88, m.bump(m.noise(m.pos, 9, 5), .3, .03))
ochre, rose, sky2 = warm('ochre', '#e6b877', '#f0cd97'), warm('rose', '#e2a08a', '#efc0a8'), warm('sky2', '#b8d3e2', '#d6e6ee')
m = Mat('blue'); c = m.mix(m.noise(m.pos, 1.5, 5), '#0f4fae', '#2f7fd8'); blue = m.bsdf(m.bright(c, m.math('ADD', .75, m.math('MULTIPLY', m.attr(), .5))), .42, m.bump(m.noise(m.pos, 6, 4), .15, .02), spec=.5)
m = Mat('tile'); q = m.xyz(m.pos); w = m.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X'); m.put(w.inputs[0], m.vec(m.math('ADD', m.math('MULTIPLY', q[0], E1.x), m.math('MULTIPLY', q[1], E1.y)), 0, 0)); w.inputs['Scale'].default_value = 1.4
c = m.mix(m.noise(m.pos, 1.7, 5), '#a8452a', '#d9794a'); tile = m.bsdf(m.bright(c, m.math('ADD', .7, m.math('MULTIPLY', m.attr(), .5))), .8, m.bump(w.outputs['Fac'], .8, .08))
glass = Mat('glass').bsdf('#16222e', .15, spec=.8); lamp = glow('lamp', '#ffb45e', 5.); wood = warm('wood', '#6e4a2e', '#94683f'); iron = plain('iron', '#23262b', .5); pot = warm('pot', '#b0583a', '#cf7a52'); cloth = [Mat('cloth%d' % i).bsdf(c, .9, trans=(c, .5)) for i, c in enumerate(('#f4efe4', '#d94f3d', '#3f86c6', '#f0c04e'))]
m = Mat('slab'); n = m.noise(m.pos, 1.3, 7, .6); c = m.mix(m.step(n, .3, .72), '#8d8577', '#c9bda6'); c = m.mix(m.step(m.noise(m.pos, 5, 6, .7), .55, .8), c, '#6d675d'); c = m.bright(c, m.math('ADD', .68, m.math('MULTIPLY', m.attr(), .6))); slab = m.bsdf(c, m.math('ADD', .45, m.math('MULTIPLY', n, .5)), m.bump(m.noise(m.pos, 14, 8, .7), .5, .02), spec=.4)
# --- our roof
paving(slab, -13, .72, -11, -.28, gap=.012)
B = Build(); B.box(plaster, (-6.2, -5.5, -14), (14.2, 11.0, 13.79), tint=.9)
r = random.Random(8); y = -.02
def kerb(x0, y0, x1, y1, n):   # a low worn edge, in blocks
    for i in range(n):
        t = (i + .5) / n; L = math.hypot(x1 - x0, y1 - y0) / n; B.box(plaster, (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, -.36), (L - .012, .34, .40 + r.uniform(-.012, .02)), math.atan2(y1 - y0, x1 - x0) + r.uniform(-.004, .004), r.random())
kerb(-12, -.13, 1.06, -.13, 12); kerb(.9, -.3, .9, -10.5, 9)
B.box(plaster, (.95, -5.5, -1.05), (.3, 11.1, .14), tint=.8); B.box(plaster, (-6, .02, -1.05), (14, .3, .14), tint=.8)
for i in range(16): B.box(plaster, (1.0, -.45 - i * .62, -.93), (.22, .2, .22), tint=.7)   # small brackets under the edge
def window(c, nrm, w=.95, h=1.35, lit=False, near=True, sh=blue):
    nx, ny = nrm; rz = math.atan2(ny, nx) + math.pi / 2; tx, ty = math.cos(rz), math.sin(rz); f = lambda a, o, z: (c[0] + tx * a + nx * o, c[1] + ty * a + ny * o, c[2] + z)
    B.box(lamp if lit else glass, f(0, .0, 0), (w, .05, h), rz, 0)
    if near:
        B.box(plaster, f(0, .06, -.12), (w + .3, .2, .12), rz, .9); B.box(plaster, f(0, .04, h), (w + .24, .14, .12), rz, .9); B.box(wood, f(0, .035, 0), (.05, .05, h), rz); B.box(wood, f(0, .035, h * .6), (w, .05, .05), rz)
    if sh:
        for s in (-1, 1): B.box(sh, f(s * (w / 2 + w * .27), .05, 0), (w * .5, .05, h), rz + (s * .12 if near else 0))
for yy in (-2.1, -4.6, -7.1): window((1.0, yy, -3.4), (1, 0), lit=yy == -4.6)
# --- houses
def house(c, w, d, h, rz, mat, near, kind):
    B.box(mat, c, (w, d, h), rz); top = c[2] + h; cs, sn = math.cos(rz), math.sin(rz); loc = lambda x, y, z: (c[0] + x * cs - y * sn, c[1] + x * sn + y * cs, z)
    if kind == 'tile': B.gable(tile, (c[0], c[1], top), (w, d, min(w, d) * .28), rz, wall=mat)
    else:
        for s in (-1, 1): B.box(mat, loc(0, s * (d / 2 - .1), top), (w, .2, .32), rz); B.box(mat, loc(s * (w / 2 - .1), 0, top), (.2, d, .32), rz)
        if kind == 'dome': R = min(w, d) * .4; B.lathe(mat, loc(0, 0, top), [(R * 1.04, 0), (R * 1.04, R * .35)], 24); B.dome(blue, loc(0, 0, top + R * .35), R, 24, .95); B.lathe(mat, loc(0, 0, top + R * 1.28), [(R * .13, 0), (R * .13, R * .25), (.01, R * .4)], 10)
        if kind == 'dome' and near:
            for i in range(16): t = i * math.pi / 8; pts = [(R * 1.012 * math.cos(q), R * .95 * 1.012 * math.sin(q)) for q in np.linspace(0, 1.42, 12)]; [B.quad(plaster, *[loc(rr_ * math.cos(t + o), rr_ * math.sin(t + o), top + R * .35 + zz_) for rr_, zz_, o in ((p0[0], p0[1], -.012), (p0[0], p0[1], .012), (p1[0], p1[1], .012), (p1[0], p1[1], -.012))], .9) for p0, p1 in zip(pts, pts[1:])]
            B.box(iron, loc(0, 0, top + R * 1.66), (.05, .05, .9)); B.box(iron, loc(0, 0, top + R * 1.66 + .55), (.45, .05, .05), rz)
        if kind == 'vault': 
            n = 10; R = d / 2 - .05; V = [loc(s * (w / 2 - .02), R * math.cos(t), top + R * .7 * math.sin(t)) for s in (-1, 1) for t in np.linspace(0, math.pi, n)]; B._(mat, V, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], random.random())
        elif near or random.random() < .4: B.box(mat, loc(w * .25, d * .2, top), (w * .35, d * .4, 1.9), rz); B.box(mat, loc(-w * .3, d * .3, top), (.5, .5, 1.1), rz)
    sh = random.choice([blue, blue, blue, wood, None])
    for nx, ny, L, off in ((0, -1, w, d / 2), (1, 0, d, w / 2), (-1, 0, d, w / 2), (0, 1, w, d / 2)):
        wn = (nx * cs - ny * sn, nx * sn + ny * cs); k = max(1, int(L / 2.3))
        ctr = Vector((c[0] + wn[0] * off, c[1] + wn[1] * off, 0)); 
        if (ctr - CAM).xy.dot(Vector(wn)) > 0: continue
        for fl in range(int(h / 2.9)):
            for i in range(k):
                if random.random() < .16: continue
                a = (i + .5) / k * L - L / 2; tx, ty = -wn[1], wn[0]; z = c[2] + h - 2.35 - fl * 2.9
                if z < c[2] + .3: continue
                window((ctr.x + tx * a, ctr.y + ty * a, z), wn, .9, 1.25, random.random() < .16, near, sh)
def pick(): return random.choices([plaster, ochre, rose, sky2], [7, 1.3, 1.2, .6])[0]
# town under us, going down to the water
rr = random.Random(12)
for (u0, dist, top, w, d, kind) in ((.685, 12, -5.2, 6, 6, 'dome'), (.86, 11.5, -5.6, 6.5, 5.5, 'flat'), (1.0, 12, -5.4, 6, 6, 'tile'), (.565, 19, -8.6, 6.5, 6, 'flat'), (.77, 21, -8.6, 7, 6, 'tile'), (.93, 21, -8, 6.5, 7, 'vault'), (1.03, 22, -9, 7, 7, 'flat'), (.545, 32, -15, 8, 7, 'tile'), (.655, 32, -14, 7, 7, 'vault'), (.76, 34, -13.5, 8, 7, 'dome'), (.87, 35, -13, 8, 7, 'flat'), (.98, 34, -14.5, 8, 8, 'tile'), (.60, 44, -25, 8, 8, 'flat'), (.69, 46, -24, 9, 8, 'tile'), (.78, 47, -23.5, 8, 8, 'flat'), (.88, 48, -22.5, 9, 8, 'dome'), (.98, 50, -21, 9, 9, 'flat')):
    p = at(u0, dist); h = max(5, top - SEA - 6 if dist > 25 else 9); house((p.x, p.y, top - h), w, d, h, YAW + rr.uniform(-.45, .45), pick(), dist < 40, kind)
# --- headland with the old town
def head(a, b):
    x, y = (a - 165) / 128, (b - 235) / 88; q = np.sqrt(x * x + y * y + 1e-6); n = fbm(a / 60, b / 60, 6, 3); h = np.clip(1 - q ** 1.9 + n * .25, -.25, 1) * 88; h = h + (ridged(a / 38, b / 38, 6, 9) - .5) * 13 * ss_(q, .35, .95); return SEA - 3 + h
def ss_(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
aa, bb = np.meshgrid(np.linspace(10, 330, 640), np.linspace(120, 340, 440)); hh = head(aa, bb); X = CAM.x + E1.x * aa + E2.x * bb; Y = CAM.y + E1.y * aa + E2.y * bb
m = Mat('cliff'); n = m.noise(m.scale(m.pos, (1, 1, 2.6)), .16, 9, .62); up = m.up(); rock = m.mix(m.step(n, .35, .68), '#7a6552', '#c4a784'); grs = m.mix(m.noise(m.pos, .5, 6), '#56682f', '#8f9a4a'); c = m.mix(m.step(up, .62, .84), rock, grs); cliff = m.bsdf(c, .95, m.bump(m.noise(m.pos, .5, 9, .7), 1, .9))
grid('headland', X, Y, hh, cliff, keep=hh > SEA - 2)
hf = lambda a, b: float(head(np.array([a]), np.array([b]))[0]); taken = []
def free(a, b, R): 
    for x, y, q in taken:
        if (x - a) ** 2 + (y - b) ** 2 < (R + q) ** 2: return False
    taken.append((a, b, R)); return True
# church on the top
ca, cb = 158, 226; z = hf(ca, cb) - 1; p = P(ca, cb, z); taken.append((ca, cb, 11))
B.box(plaster, p, (17, 15, 10), YAW, .9); B.box(plaster, P(ca, cb, z + 10), (18, 16, .7), YAW, 1); B.lathe(plaster, P(ca, cb, z + 10.7), [(6.6, 0), (6.6, 3.6), (7, 3.6), (7, 4.1)], 32); B.dome(blue, P(ca, cb, z + 14.8), 6.6, 36, 1.02); B.lathe(plaster, P(ca, cb, z + 21.3), [(1.1, 0), (1.1, 2), (1.3, 2.1), (.02, 3.6)], 14); B.box(iron, P(ca, cb, z + 24.8), (.25, .25, 2.6)); B.box(iron, P(ca, cb, z + 26.2), (1.5, .25, .25), YAW)
for i in range(8): t = i * math.pi / 4 + YAW; B.box(glass, P(ca, cb, z + 11.3) + Vector((math.cos(t) * 6.55, math.sin(t) * 6.55, 0)), (.3, 1.3, 2.3), t)
for s in (-1, 1): B.dome(blue, P(ca + s * 6.5, cb - 5.5, z + 10.7), 2.4, 20)
ta, tb = 141, 220; z2 = hf(ta, tb) - 1; taken.append((ta, tb, 5))
for i, (w, h) in enumerate(((6, 13), (5.4, 6), (4.6, 5))): zz = z2 + (0, 13, 19)[i]; B.box(plaster, P(ta, tb, zz), (w, w, h), YAW, .95); B.box(plaster, P(ta, tb, zz + h - .5), (w + .7, w + .7, .5), YAW, 1)
for zz, h in ((z2 + 14, 3.6), (z2 + 20, 3)): B.box(glass, P(ta, tb - 2.75, zz), (1.7, .2, h), YAW)
B.dome(blue, P(ta, tb, z2 + 24), 2.1, 20)
cnt = 0
for _ in range(9000):
    a, b = rr.uniform(30, 320), rr.uniform(140, 262); z = hf(a, b)
    if z < SEA + 3 or b > 250 or fbm(np.array([a / 45.]), np.array([b / 45.]), 3, 21)[0] < -.12: continue
    s = rr.uniform(4.2, 7.5)
    if not free(a, b, s * .56): continue
    h = rr.choice([4, 6.4, 6.4, 9.2]); lo = min(hf(a - 3, b - 3), hf(a + 3, b - 3), z); p = P(a, b, lo - 1.5); house(p, s * rr.uniform(.9, 1.3), s, h + z - lo + 1.5, YAW + rr.uniform(-.35, .35), pick(), False, rr.choices(['flat', 'tile', 'dome', 'vault'], [6, 2.2, 1, 1.4])[0]); cnt += 1
    if cnt > 330: break
print('houses', cnt)
# quay, mole and lighthouse
def strip(pts, w, h, mat):
    for (a0, b0), (a1, b1) in zip(pts, pts[1:]): L = math.hypot(a1 - a0, b1 - b0); B.box(mat, P((a0 + a1) / 2, (b0 + b1) / 2, SEA - 3), (L + 1, w, h + 3), YAW + math.atan2(b1 - b0, a1 - a0))
quay = warm('quay', '#a8977c', '#cdbb9b'); mole = [(62, 178), (48, 170), (36, 163), (27, 158)]; strip(mole, 5, 2.4, quay); 
la, lb = 26, 157; q = P(la, lb, SEA + 2.4); B.lathe(quay, q, [(3.6, 0), (3.4, 1.2)], 20); B.lathe(plaster, q, [(2.1, 1), (1.45, 12), (2, 12.2), (2, 12.7), (1.1, 12.7)], 24, .95); B.lathe(lamp, q, [(1, 12.7), (1, 14.4)], 16); B.lathe(blue, q, [(1.35, 14.4), (.05, 16)], 16)
B.lathe(cloth[1], q, [(1.93, 3.8), (1.72, 6.4)], 24)
B.done(smooth=('blue',))
# --- boats
def boat(p, L, rz, sail):
    n = 14; V = []; 
    for i in range(n + 1):
        t = i / n; w = L * .16 * (math.sin(math.pi * min(t * 1.25 + .12, 1)) ** .7) * (1 if t < .75 else (1 - t) / .25 * .98 + .02); sh = L * .10 + L * .05 * (2 * t - 1) ** 2; V += [((t - .5) * L, -w, sh), ((t - .5) * L, -w * .55, -.2), ((t - .5) * L, w * .55, -.2), ((t - .5) * L, w, sh)]
    F = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(n) for j in range(3)] + [(i * 4, i * 4 + 4, i * 4 + 7, i * 4 + 3) for i in range(n)]; b = Build(); b._(rr.choice([plaster, blue, cloth[1], wood]), b.xf(V, p, rz), F, .8)
    if sail:
        f = lambda x, z, y=0: b.xf([(x * L, y * L, z * L)], p, rz)[0]; c = rr.choice([0, 0, 0, 3]); b.box(wood, (p[0], p[1], p[2]), (.12, .12, L * 1.25)); b.quad(cloth[c], f(.02, .16), f(.02, 1.2), f(.03, 1.2), f(-.45, .2, .05)); b.quad(cloth[c], f(.05, .16), f(.04, 1.1), f(.045, 1.1), f(.5, .17, .04))
    b.done()
for u0, dist, L, s in ((.553, 118, 9, 1), (.572, 205, 11, 1), (.592, 150, 6, 0), (.63, 128, 8, 1), (.66, 142, 6, 0), (.69, 150, 5.5, 0), (.675, 118, 7, 0), (.72, 135, 6, 0), (.535, 330, 13, 1), (.64, 175, 9, 1), (.75, 128, 7, 1), (.60, 420, 14, 1), (.30, 520, 16, 1), (.08, 430, 15, 1), (.80, 120, 6, 0), (.84, 128, 7, 0)): boat(at(u0, dist, SEA), L, rr.uniform(0, 6.3), s)
# --- islands far away
m = Mat('isle'); isle = m.bsdf(m.mix(m.step(m.up(), .5, .8), '#8b7461', '#74805a'), .95, m.bump(m.noise(m.pos, .05, 8), 1, 6))
for i, (a, b, ra, rb, h) in enumerate(((-900, 1500, 420, 200, 170), (-250, 2300, 520, 240, 230), (520, 2600, 600, 260, 330), (-1750, 1900, 500, 300, 260), (1500, 2100, 700, 300, 300))):
    x, y = np.meshgrid(np.linspace(-1.2, 1.2, 220), np.linspace(-1.2, 1.2, 90)); q = np.sqrt(x * x + y * y); z = np.clip(1 - q ** 1.5, -.1, 1) * h * (.45 + .9 * ridged(x * 1.6 + i * 5, y * 1.6, 6, i)) + SEA - 4; A, Bb = a + x * ra, b + y * rb; grid('isle%d' % i, CAM.x + E1.x * A + E2.x * Bb, CAM.y + E1.y * A + E2.y * Bb, z, isle)
# --- the sea
m = Mat('sea'); w1 = m.noise(m.scale(m.pos, (1, 1, 1)), .22, 6, .62); w2 = m.noise(m.pos, .035, 4, .5); t = m.attr('shore'); c = m.mix(t, '#045f96', '#1fc0b4'); c = m.mix(m.math('MULTIPLY', m.step(m.math('ADD', t, m.math('MULTIPLY', m.math('SUBTRACT', m.noise(m.pos, .5, 6), .5), .35)), .86, .97), .8), c, '#f2f7f5')
sea = m.bsdf(c, .16, m.bump(w1, .7, 1.2, m.bump(w2, .5, 7)), spec=.32)
A, Bb = np.meshgrid(np.concatenate([np.linspace(-9000, -400, 30), np.linspace(-390, 400, 300), np.linspace(410, 9000, 30)]), np.concatenate([np.linspace(8, 420, 220), np.linspace(430, 14000, 60)])); o = grid('sea', CAM.x + E1.x * A + E2.x * Bb, CAM.y + E1.y * A + E2.y * Bb, A * 0 + SEA, sea, False)
sv = np.clip((head(np.clip(A, -100, 460), np.clip(Bb, 60, 420)) - (SEA - 24)) / 24, 0, 1); sv[(A < -90) | (A > 450) | (Bb > 410)] = 0; at_ = o.data.attributes.new('shore', 'FLOAT', 'POINT'); at_.data.foreach_set('value', (sv ** 1.6).astype(np.float32).ravel())
# --- green and flowers
bg = leafmat('boug', '#b3186e', '#ee4aa4', '#ff5fb4', .5); gr = leafmat('green', '#2f4a1f', '#62802f', '#9fc04a', .45); cy = leafmat('cyp', '#1c3520', '#365a30', '#5f8a3f', .3)
f1 = leaves('f1', bg, 6500, .55, .036, 1, (1, 1, .8), .35, 12, 1.2); f2 = leaves('f2', gr, 5200, .5, .04, 2, (1, 1, .8), .35, 12, 2); hedge_line(f2, (1.12, -.35, -.35), (1.12, -2.6, -.5), 9, .75, 1, .1, .1); hedge_line(f1, (1.18, -.2, -.3), (1.2, -2.3, -.75), 13, .8, 2, .25, .15); hedge_line(f1, (.7, .12, -.35), (-1.4, .15, -.5), 8, .7, 3, .2, .1); hedge_line(f1, (1.2, -.5, -.9), (1.15, -1.2, -2.4), 7, .75, 4, 0, .18)
tr = leaves('tr', gr, 700, 1, .3, 5); cp = leaves('cp', cy, 700, 1, .28, 6, (.36, .36, 1.8), .3, 9); it = []; ic = []
for _ in range(5000):
    a, b = rr.uniform(20, 325), rr.uniform(135, 262); z = hf(a, b)
    if z < SEA + 3 or not free(a, b, 1.1): continue
    if rr.random() < .3: ic.append((P(a, b, z + 4), rr.uniform(2, 3.4), rr.uniform(0, 6)))
    else: it.append((P(a, b, z + 1.2), rr.uniform(1.3, 2.8), rr.uniform(0, 6)))
    if len(it) + len(ic) > 620: break
copies(tr, it); copies(cp, ic)
hedge_line(f1, at(.70, 9.5, -7), at(.78, 11, -6.6), 8, 1.5, 7, .3, .3); hedge_line(f2, at(.86, 16, -9.6), at(.95, 17, -9), 8, 1.8, 8, .3, .4)
# laundry between the houses under us
for (u0, d0, z0), (u1, d1, z1) in ((((.70, 13, -4.6)), (.86, 13, -4.9)), ((.63, 23, -9), (.76, 23, -9.3))):
    a, b = at(u0, d0, z0), at(u1, d1, z1); n = 11; bb_ = Build()
    for i in range(n):
        t0, t1 = (i + .1) / n, (i + .82) / n; p, q = a.lerp(b, t0), a.lerp(b, t1); sg = lambda t: 1.6 * t * (1 - t); p.z -= sg(t0); q.z -= sg(t1); L = rr.uniform(.7, 1.3); bb_.quad(cloth[rr.choice([0, 0, 0, 1, 2, 3])], p, q, q - Vector((rr.uniform(-.1, .1), .1, L)), p - Vector((rr.uniform(-.1, .1), .1, L)))
    bb_.done()
t0 = time.time(); render(os.environ.get('OUT', 'out/harbor.exr'), W, S, (2, 3000)); print('render', time.time() - t0)
