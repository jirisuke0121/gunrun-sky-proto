# どの場所でも使う部品：葉の塊・木・石畳・岩
from kit import *
E1 = Vector((_r.x, _r.y, 0)).normalized() if (_r := (TGT - CAM).normalized().cross(Vector((0, 0, 1))).normalized()) else None
E2 = Vector((TGT.x - CAM.x, TGT.y - CAM.y, 0)).normalized()
def P(a, b, z=0): return Vector((CAM.x + E1.x * a + E2.x * b, CAM.y + E1.y * a + E2.y * b, z))
YAW = math.atan2(E1.y, E1.x)   # a box turned by YAW faces the camera squarely
def leaves(name, mat, n, radius, size, seed=0, squash=(1, 1, .8), shell=.55, clumps=7, shape=1.6):
    r = np.random.RandomState(seed); cc = r.normal(size=(clumps, 3)); cc /= np.linalg.norm(cc, axis=1)[:, None]; cc *= r.uniform(.2, .75, (clumps, 1)); cr = r.uniform(.35, .6, clumps)
    k = r.randint(0, clumps, n); d = r.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; p = (cc[k] + d * (cr[k] * r.uniform(shell, 1, n))[:, None]) * radius * np.array(squash)
    nr = d + r.normal(size=(n, 3)) * .55; nr /= np.linalg.norm(nr, axis=1)[:, None]; t = np.cross(nr, r.normal(size=(n, 3))); t /= np.linalg.norm(t, axis=1)[:, None]; b = np.cross(nr, t); s = size * r.uniform(.6, 1.3, n)[:, None]
    V = np.stack([p - t * s * .5, p + b * s * .5 * shape, p + t * s * .5, p - b * s * .5 * shape], 1).reshape(-1, 3); F = np.arange(n * 4).reshape(-1, 4)
    return mesh(name, V, F, mat, False, r.rand(n))
def leafmat(name, lo, hi, trans, tr=.45, rough=.6):
    m = Mat(name); t = m.attr(); c = m.mix(t, lo, hi); o = m.obj(); c = m.bright(c, m.math('ADD', .7, m.math('MULTIPLY', o, .6))); return m.bsdf(c, rough, spec=.25, trans=(trans, tr))
def copies(src, items, hide=True):  # items: (loc, scale, rotz)
    out = []
    for loc, sc, rz in items:
        o = bpy.data.objects.new(src.name, src.data); o.location = loc; o.scale = sc if hasattr(sc, '__len__') else (sc,) * 3; o.rotation_euler = (0, 0, rz); link(o); out.append(o)
    if hide: src.hide_render = True
    return out
def paving(mat, x0, x1, y0, y1, w=.95, d=.62, gap=.022, seed=1, z=0, drop=.02, skip=None):  # stone slabs, each a little different
    r = random.Random(seed); B = Build(); y = y1; row = 0
    while y > y0:
        dd = d * r.uniform(.8, 1.25); x = x1 - (0 if row % 2 else w * .5)
        if row % 2 == 0: 
            ww = w * .5; B.box(mat, (x1 - ww / 2, y - dd / 2, z - .2 - r.random() * drop), (ww - gap, dd - gap, .2))
        while x > x0:
            ww = w * r.uniform(.7, 1.35); c = (x - ww / 2, y - dd / 2)
            if not (skip and skip(*c)): B.box(mat, (c[0], c[1], z - .2 - r.random() * drop), (ww - gap, dd - gap, .2), r.uniform(-.006, .006))
            x -= ww
        y -= dd; row += 1
    return B.done(bevel=.012)
def hedge_line(src, a, b, n, sc, seed=0, sag=0, spread=.15):
    r = random.Random(seed); a = Vector(a); b = Vector(b); it = []
    for i in range(n): t = i / max(1, n - 1); p = a.lerp(b, t); p.z -= sag * 4 * t * (1 - t); it.append((p + Vector((r.gauss(0, spread), r.gauss(0, spread), r.gauss(0, spread))), sc * r.uniform(.6, 1.3), r.uniform(0, 6)))
    return copies(src, it)
