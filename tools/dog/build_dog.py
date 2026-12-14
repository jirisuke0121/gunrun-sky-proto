#!/usr/bin/env python3
"""Low-poly zombie dog for 空中回廊 (2026-12-06).

Run: python3 tools/dog/build_dog.py   (writes assets/zombie-dog.glb.gz; see tools/dog/README.md)
Shape: the owner's ChatGPT four-view sheet (src/four-views.jpg) (side view measured in pixels, 1 px = 2 mm, ground at y=0).
Fur: the owner's ChatGPT texture sheet (atlas.png), projected per facet onto each part.
Output: one skinned mesh (rigid parts, one bone each) + one ink-hull mesh on the same skin, glTF binary.
Model space: nose toward -Z, up +Y, the dog's right side +X (the game's zombie convention).
"""
import gzip, json, math, os, struct, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
# default: the game asset (gzip). Pass a path to write a plain .glb somewhere else (for checking in a viewer).
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'assets', 'zombie-dog.glb.gz')
ATLAS = os.path.join(HERE, 'src', 'fur-sheet.jpg')   # the owner's ChatGPT fur sheet (1254 px square layout)
TEX_SIZE = 512
A = 1254.0  # atlas pixel size
INK_PUSH = 0.011

X = np.array([1.0, 0, 0])

# ---------------------------------------------------------------- bones (pivot points, parent)
BONES = [
    ('body', (0, .47, 0), None),
    ('neck', (0, .57, -.24), 'body'),
    ('head', (0, .72, -.34), 'neck'),
    ('jaw', (0, .655, -.40), 'head'),
    ('tail1', (0, .55, .31), 'body'),
    ('tail2', (0, .47, .475), 'tail1'),
    ('tail3', (0, .40, .585), 'tail2'),
]
for side, sx in (('R', 1), ('L', -1)):
    BONES += [
        (f'fu{side}', (.07 * sx, .48, -.22), 'body'),
        (f'fl{side}', (.07 * sx, .31, -.23), f'fu{side}'),
        (f'fp{side}', (.07 * sx, .10, -.25), f'fl{side}'),
        (f'hu{side}', (.065 * sx, .50, .26), 'body'),
        (f'hl{side}', (.065 * sx, .30, .23), f'hu{side}'),
        (f'hp{side}', (.065 * sx, .15, .29), f'hl{side}'),
    ]
BONE_INDEX = {b[0]: i for i, b in enumerate(BONES)}
PIVOT = {b[0]: np.array(b[1], float) for b in BONES}

tris = []  # (p0,p1,p2) positions, uv triple, bone name, material (0 fur, 1 eye)
COLLAR_AXIS = np.array([0, .054, -.059]) / math.hypot(.054, .059)
CENTRE = None  # per-loft: point -> the centre line's z (legs) or y (tail) at that point
MAT = 0


def norm(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


# ---------------------------------------------------------------- UV projections (atlas pixels -> 0..1)
def lerp(a, b, t):
    return a + (b - a) * t


def remap(v, a0, a1, b0, b1):
    t = (v - a0) / (a1 - a0)
    t = min(1.0, max(0.0, t))
    return lerp(b0, b1, t)


def uv_px(px, py):
    return (px / A, py / A)


def project(kind, p, n, around=None):
    """Pick an atlas area by the facet normal and map the point into it."""
    x, y, z = p[0], p[1], p[2]
    ax, ay, az = abs(n[0]), abs(n[1]), abs(n[2])
    if kind == 'torso':
        if ay > max(ax, az) * 1.1 and n[1] > 0:     # back strip
            return uv_px(remap(x, -.12, .12, 560, 700), remap(z, -.32, .36, 430, 812))
        if ay > max(ax, az) * 1.1:                  # belly
            return uv_px(remap(z, -.32, .36, 150, 470), remap(x, -.12, .12, 702, 818))
        if az > ax and n[2] < 0:                    # chest front
            return uv_px(remap(x, -.11, .11, 440, 735), remap(y, .36, .63, 1120, 875))
        return uv_px(remap(z, -.32, .36, 45, 512), remap(y, .34, .64, 690, 430))  # flank
    if kind == 'neck':
        if ax < .45 and n[1] >= 0:                  # nape and back of the neck (2026-12-14: was a smear by z)
            return uv_px(remap(x, -.08, .08, 660, 870), remap(y, .52, .78, 390, 245))
        if ay > max(ax, az) and n[1] < 0:
            return uv_px(remap(x, -.08, .08, 690, 760), remap(z, -.36, -.18, 860, 1000))
        return uv_px(remap(z, -.37, -.18, 520, 628), remap(y, .52, .80, 330, 70))
    if kind == 'head':
        # 2026-12-14: fitted to the sheet's own landmarks (nose, eye) for the new head, so the drawn eye sits under the glow
        if az > max(ax, ay) * .8 and n[2] < 0:      # face, from the front: eyes at x +-.08, y .782; nose at y .69
            return uv_px(142 + x * 840, 290 - (y - .69) * 1140)
        if az > max(ax, ay) * .8:                   # back of the skull: the top of the head, by x and y
            return uv_px(142 + x * 840, remap(y, .68, .86, 330, 60))
        if n[1] > .3:                               # forehead, muzzle top and its upper bevel (the sheet is black above the snout)
            return uv_px(142 + x * 420, remap(z, -.62, -.30, 270, 70))   # the strip between the eyes
        u, v = 290 + (z + .615) * 738, 205 - (y - .69) * 750   # side: nose (290,215), eye (425,145)
        # the sheet's snout rises more steeply than this muzzle: keep the upper side below the drawn snout's top line
        v = max(v, 206 - (u - 285) * .53)
        return uv_px(u, v)
    if kind == 'jaw':
        return uv_px(remap(z, -.60, -.40, 330, 470), remap(y, .615, .66, 300, 262))
    if kind == 'ear_up' or kind == 'ear_fold':
        inner = n[2] < -.2
        x0, x1 = (660, 760) if inner else (795, 895)
        return uv_px(remap(p[3] if len(p) > 3 else 0, 0, 1, x0, x1), remap(y, .83, 1.0, 185, 25))
    if kind == 'fleg' or kind == 'hleg':
        # 2026-12-14: planar per facet (side faces by z, front/back faces by x). The wrapped strip gave faces a single
        # column of the sheet = the vertical streaks on the legs.
        u0, u1 = (150, 238) if kind == 'fleg' else (1030, 1110)
        cx, cz = p[4]
        h = (p[2] - cz) if ax >= az else (p[0] - cx) * (1 if p[0] >= 0 else -1)
        return uv_px(remap(h, -.06, .06, u0, u1), remap(y, 0, .56, 1090, 845))
    if kind == 'tail':
        c = p[4][1]                               # the centre line's height at this z
        off = (abs(x) if ax >= ay else (y - c))
        return uv_px(remap(z, .30, .72, 765, 1215), remap(off, -.035, .035, 790, 742))
    if kind == 'collar':
        # around the neck by the facet's heading, across the band by height: the strap and its buckle, not a smear
        ang = math.atan2(n[0], -n[2])                # 0 at the throat, +-pi at the nape
        return uv_px(remap(abs(ang), 0, math.pi, 600, 250), remap(np.dot(np.array([0, y - .578, z + .252]), COLLAR_AXIS), -.012, .09, 368, 338))
    if kind == 'eye':
        return uv_px(remap(z, -.48, -.44, 915, 975), remap(y, .74, .77, 278, 248))
    if kind == 'fang':
        return uv_px(1222, remap(y, .62, .66, 300, 255))
    raise ValueError(kind)


def add_tri(p0, p1, p2, kind, bone, inside, around=None):
    """inside: a point inside the solid, used to wind the facet outward. around: per-corner strip position."""
    p0, p1, p2 = (np.array(q, float) for q in (p0, p1, p2))
    ar = list(around) if around else [None] * 3
    n = np.cross(p1 - p0, p2 - p0)
    if np.linalg.norm(n) < 1e-10:
        return
    c = (p0 + p1 + p2) / 3
    if np.dot(n, c - np.array(inside, float)) < 0:
        p1, p2 = p2, p1
        ar[1], ar[2] = ar[2], ar[1]
        n = -n
    n = norm(n)
    if kind in ('fleg', 'hleg', 'tail') and CENTRE is not None:
        uvs = [project(kind, (q[0], q[1], q[2], 0, CENTRE(q)), n, a) for q, a in zip((p0, p1, p2), ar)]
    else:
        uvs = [project(kind, q, n, a) for q, a in zip((p0, p1, p2), ar)]
    tris.append(((p0, p1, p2), uvs, bone, MAT))


def loft(sections, kind, bone, k=8, cap0=True, cap1=True, twist=None):
    """sections: [(center, rx, ry)]; rings around the path, rx along the dog's side axis."""
    cs = [np.array(s[0], float) for s in sections]
    rings = []
    for i, (c, rx, ry) in enumerate(sections):
        c = np.array(c, float)
        t = norm((cs[min(i + 1, len(cs) - 1)] - cs[max(i - 1, 0)]))
        nrm = norm(np.cross(t, X))
        off = (twist if twist is not None else math.pi / k)
        ring = [c + X * rx * math.cos(2 * math.pi * j / k + off) + nrm * ry * math.sin(2 * math.pi * j / k + off) for j in range(k)]
        rings.append(ring)
    # strip position of ring corner j: mirrored at the back, so the strip never jumps from one edge to the other
    aro = [abs(((2 * math.pi * j / k + (twist if twist is not None else math.pi / k)) + math.pi) % (2 * math.pi) - math.pi) / math.pi for j in range(k)]
    for i in range(len(rings) - 1):
        mid = (cs[i] + cs[i + 1]) / 2
        for j in range(k):
            j1 = (j + 1) % k
            a, b = rings[i][j], rings[i][j1]
            c2, d = rings[i + 1][j1], rings[i + 1][j]
            add_tri(a, b, c2, kind, bone, mid, (aro[j], aro[j1], aro[j1]))
            add_tri(a, c2, d, kind, bone, mid, (aro[j], aro[j1], aro[j]))
    for cap, idx, nb in ((cap0, 0, 1), (cap1, len(rings) - 1, len(rings) - 2)):
        if not cap:
            continue
        r = rings[idx]
        inside = cs[idx] + (cs[nb] - cs[idx]) * .3
        tip = cs[idx] + (cs[idx] - cs[nb]) * .0
        for j in range(k):
            add_tri(r[j], r[(j + 1) % k], tip, kind, bone, inside, (aro[j], aro[(j + 1) % k], .5))


def centre_by(sections, key):
    """key 1: by height (legs), key 2: by z (tail). Returns point -> (x, y, z) of the loft's centre line there."""
    cs = sorted((tuple(map(float, sec[0])) for sec in sections), key=lambda c: c[key])
    def f(q):
        v = q[key]
        if v <= cs[0][key]: return cs[0]
        for a, b in zip(cs, cs[1:]):
            if v <= b[key]:
                t = (v - a[key]) / ((b[key] - a[key]) or 1)
                return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
        return cs[-1]
    return f


def loft_c(sections, kind, bone, key, **kw):
    global CENTRE
    f = centre_by(sections, key)
    CENTRE = (lambda q: (f(q)[0], f(q)[2])) if key == 1 else (lambda q: (0.0, f(q)[1]))
    loft(sections, kind, bone, **kw)
    CENTRE = None


# ---------------------------------------------------------------- the dog
# torso: chest front to rump
loft([((0, .49, -.31), .06, .06), ((0, .495, -.24), .10, .115), ((0, .495, -.12), .105, .125), ((0, .50, 0), .092, .105),
      ((0, .505, .12), .078, .085), ((0, .49, .22), .09, .09), ((0, .50, .30), .078, .068), ((0, .51, .345), .035, .03)],
     'torso', 'body', k=8)
# neck: shoulders up to the back of the skull
loft([((0, .54, -.19), .08, .08), ((0, .60, -.27), .07, .072), ((0, .675, -.325), .063, .066), ((0, .74, -.355), .058, .06)],
     'neck', 'neck', k=8)
# collar band
loft([((0, .578, -.252), .088, .09), ((0, .604, -.281), .092, .094), ((0, .632, -.311), .088, .09)], 'collar', 'neck', k=10,
     cap0=False, cap1=False)
# head (2026-12-14): a round skull with a brow, a clear stop, then a narrower flat-topped muzzle to the nose.
# Before it was one long taper from the skull to the nose and read as a rat. The mouth line stays at y .65.
loft([((0, .75, -.295), .07, .072), ((0, .768, -.35), .094, .085), ((0, .762, -.415), .09, .078),
      ((0, .728, -.462), .062, .056), ((0, .71, -.52), .05, .048), ((0, .698, -.58), .04, .04), ((0, .692, -.612), .026, .028)],
     'head', 'head', k=8, twist=0)
# lower jaw
loft([((0, .655, -.40), .058, .024), ((0, .645, -.49), .045, .02), ((0, .64, -.555), .03, .013), ((0, .642, -.578), .012, .006)],
     'jaw', 'jaw', k=6)
# fangs (upper canines)
for sx in (1, -1):
    base = np.array([.027 * sx, .665, -.545])
    add_tri(base + (.008 * sx, 0, .004), base + (-.006 * sx, 0, .006), base + (0, -.036, -.004), 'fang', 'head', base + (0, -.01, .02))
    add_tri(base + (-.006 * sx, 0, .006), base + (0, 0, -.008), base + (0, -.036, -.004), 'fang', 'head', base + (0, -.01, .02))
    add_tri(base + (0, 0, -.008), base + (.008 * sx, 0, .004), base + (0, -.036, -.004), 'fang', 'head', base + (0, -.01, .02))
# eyes (2026-12-14): a slanted diamond under the brow, front corner low (the sheet's angry look), on their own glowing
# material (the 'DogEyes' node). Before: small bumps far back on the side of the skull, the fur's own red, no glow.
MAT = 1
for sx in (1, -1):
    nrm_e = np.array([.6 * sx, 0, -.8])               # looks forward and out, like the sheet's front view
    tan_e, up_e = np.array([.8 * sx, 0, .6]), np.array([0, 1.0, 0])
    c = np.array([.069 * sx, .782, -.44])
    pts = [c - tan_e * .017 - up_e * .006, c - up_e * .008, c + tan_e * .016 + up_e * .008, c + up_e * .009]
    out = c + nrm_e * .007
    for a_, b_ in zip(pts, pts[1:] + pts[:1]):
        add_tri(a_, b_, out, 'eye', 'head', c - nrm_e * .03)
MAT = 0
# ears (each a thin pyramid; the 4th value of a point is the u across the ear)
def ear(points, kind, inside):
    for a, b, c in points:
        add_tri_ear(a, b, c, kind, inside)


def add_tri_ear(a, b, c, kind, inside):
    a, b, c = (np.array(q, float) for q in (a, b, c))
    n = np.cross(b - a, c - a)
    if np.dot(n, (a + b + c) / 3 - np.array(inside)) < 0:
        b, c = c, b
        n = -n
    n = norm(n)
    def uvq(q):
        u = remap(q[2], -.43, -.30, 0, 1)
        return project(kind, (q[0], q[1], q[2], u), n)
    tris.append(((a, b, c), [uvq(a), uvq(b), uvq(c)], 'head', 0))


# right ear: upright, tall and wide at the base like the sheet (2026-12-14: bigger)
rf, rb, rk, rt = (.03, .838, -.42), (.092, .832, -.31), (.06, .85, -.335), (.08, 1.045, -.385)
ear([(rf, rb, rt), (rb, rk, rt), (rk, rf, rt)], 'ear_up', (.06, .87, -.36))
# left ear: up to a crease, then folded out and down
lf, lb, lk = (-.03, .838, -.42), (-.092, .832, -.31), (-.06, .85, -.335)
crease_f, crease_b = (-.068, .95, -.405), (-.102, .95, -.335)
ear([(lf, lb, crease_b), (lf, crease_b, crease_f), (lb, lk, crease_b), (lk, lf, crease_f), (lk, crease_f, crease_b)],
    'ear_fold', (-.062, .88, -.37))
# the flap folded out and down: a thin wedge (top face and an underside) so it reads from any side
tf, tb = np.array((-.175, .885, -.425)), np.array((-.19, .89, -.335))
cf, cb = np.array(crease_f), np.array(crease_b)
uf, ub = cf + (.006, -.022, 0), cb + (.006, -.022, 0)
flap_in = (cf + cb + tf + tb) / 4 + (.004, -.01, 0)
ear([(cf, cb, tb), (cf, tb, tf), (uf, tb, ub), (uf, tf, tb), (cf, uf, tf), (cb, tb, ub), (cf, cb, ub), (cf, ub, uf)], 'ear_fold', flap_in)

for side, sx in (('R', 1), ('L', -1)):
    x = .07 * sx
    loft_c([((x, .52, -.215), .05, .06), ((x * 1.05, .40, -.225), .045, .05), ((x, .31, -.232), .036, .038)], 'fleg', f'fu{side}', 1, k=6)
    loft_c([((x, .32, -.232), .032, .034), ((x, .20, -.24), .027, .028), ((x, .10, -.25), .024, .024)], 'fleg', f'fl{side}', 1, k=6)
    loft_c([((x, .105, -.25), .025, .025), ((x, .055, -.258), .028, .026), ((x, .022, -.275), .033, .022), ((x, .016, -.305), .027, .016),
            ((x, .016, -.318), .012, .008)], 'fleg', f'fp{side}', 1, k=6)
    x = .065 * sx
    loft_c([((x, .55, .25), .055, .07), ((x * 1.08, .44, .255), .062, .085), ((x * 1.05, .35, .24), .048, .06), ((x, .29, .232), .034, .036)],
           'hleg', f'hu{side}', 1, k=6)
    loft_c([((x, .305, .232), .032, .032), ((x, .22, .262), .028, .028), ((x, .145, .29), .025, .025)], 'hleg', f'hl{side}', 1, k=6)
    loft_c([((x, .155, .29), .024, .024), ((x, .09, .276), .023, .023), ((x, .05, .265), .027, .025), ((x, .02, .25), .033, .021),
            ((x, .015, .22), .027, .015), ((x, .015, .207), .012, .008)], 'hleg', f'hp{side}', 1, k=6)

loft_c([((0, .555, .305), .036, .036), ((0, .51, .40), .032, .032), ((0, .47, .48), .028, .028)], 'tail', 'tail1', 2, k=6, cap1=False)
loft_c([((0, .475, .47), .028, .028), ((0, .43, .54), .022, .022), ((0, .40, .59), .018, .018)], 'tail', 'tail2', 2, k=6, cap1=False)
loft_c([((0, .405, .58), .018, .018), ((0, .35, .65), .011, .011), ((0, .305, .705), .002, .002)], 'tail', 'tail3', 2, k=5)

# ---------------------------------------------------------------- buffers
fur = [t for t in tris if t[3] == 0]
eyes = [t for t in tris if t[3] == 1]


def arrays(ts):
    pos, uv, joints = [], [], []
    for (p0, p1, p2), uvs, bone, _ in ts:
        for p, t in zip((p0, p1, p2), uvs):
            pos.append(p)
            uv.append(t)
            joints.append(BONE_INDEX[bone])
    return np.array(pos, np.float32), np.array(uv, np.float32), np.array(joints, np.uint8)


pos, uv, joints = arrays(fur)
epos, euv, ejoints = arrays(eyes)

# ink hull: same triangles, each corner pushed out along the smoothed normal of its welded position (per bone)
face_n = []
for (p0, p1, p2), _, _, _ in fur:
    face_n.append(norm(np.cross(p1 - p0, p2 - p0)))
smooth = {}
for fi, ((p0, p1, p2), _, bone, _) in enumerate(fur):
    area = np.linalg.norm(np.cross(p1 - p0, p2 - p0))
    for p in (p0, p1, p2):
        key = (bone, tuple(np.round(p, 4)))
        smooth[key] = smooth.get(key, np.zeros(3)) + face_n[fi] * area
hull = []
for (p0, p1, p2), _, bone, _ in fur:
    for p in (p0, p1, p2):
        hull.append(p + norm(smooth[(bone, tuple(np.round(p, 4)))]) * INK_PUSH)
hull = np.array(hull, np.float32)

print('triangles', len(tris), '(eyes', len(eyes), ') vertices', len(pos) + len(epos), 'bones', len(BONES))
print('bounds', pos.min(0).round(3), pos.max(0).round(3))

# texture
img = Image.open(ATLAS).convert('RGB').resize((TEX_SIZE, TEX_SIZE), Image.LANCZOS)
# 2026-12-14: lift the fur toward the four-view sheet's mid brown (the photo-like sheet is much darker than the drawing)
lut = [min(255, int(round(255 * (v / 255) ** .8 * 1.12))) for v in range(256)]
img = img.point(lut * 3)
import io
jb = io.BytesIO()
img.save(jb, 'JPEG', quality=86, optimize=True)
jpg = jb.getvalue()

bin_parts = []
views = []
accessors = []


def add_view(data, target=None):
    off = sum(len(b) for b in bin_parts)
    pad = (-off) % 4
    if pad:
        bin_parts.append(b'\0' * pad)
        off += pad
    bin_parts.append(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target:
        v['target'] = target
    views.append(v)
    return len(views) - 1


def add_acc(arr, ctype, typ, target=None, minmax=False):
    view = add_view(arr.tobytes(), target)
    acc = {'bufferView': view, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
    if minmax:
        acc['min'] = arr.min(0).tolist()
        acc['max'] = arr.max(0).tolist()
    accessors.append(acc)
    return len(accessors) - 1


n = len(pos)
a_pos = add_acc(pos, 5126, 'VEC3', 34962, True)
a_uv = add_acc(uv, 5126, 'VEC2', 34962)
j4 = np.zeros((n, 4), np.uint8); j4[:, 0] = joints
w4 = np.zeros((n, 4), np.uint8); w4[:, 0] = 255
a_j = add_acc(j4, 5121, 'VEC4', 34962)
a_w = add_acc(w4, 5121, 'VEC4', 34962)
accessors[a_w]['normalized'] = True
a_hull = add_acc(hull, 5126, 'VEC3', 34962, True)
ne = len(epos)
a_epos = add_acc(epos, 5126, 'VEC3', 34962, True)
ej4 = np.zeros((ne, 4), np.uint8); ej4[:, 0] = ejoints
ew4 = np.zeros((ne, 4), np.uint8); ew4[:, 0] = 255
a_ej = add_acc(ej4, 5121, 'VEC4', 34962)
a_ew = add_acc(ew4, 5121, 'VEC4', 34962)
accessors[a_ew]['normalized'] = True
ibm = []
for name, p, parent in BONES:
    m = np.eye(4, dtype=np.float32)
    m[:3, 3] = -np.array(p, np.float32)
    ibm.append(m.T.reshape(-1))  # column-major
a_ibm = add_acc(np.array(ibm, np.float32), 5126, 'MAT4')
img_view = add_view(jpg)

nodes = [{'name': 'DogRoot', 'children': []}]
bone_node = {}
for name, p, parent in BONES:
    bone_node[name] = len(nodes)
    rel = np.array(p) - (PIVOT[parent] if parent else 0)
    nodes.append({'name': 'dog_' + name, 'translation': [float(v) for v in rel]})
for name, p, parent in BONES:
    if parent:
        nodes[bone_node[parent]].setdefault('children', []).append(bone_node[name])
    else:
        nodes[0]['children'].append(bone_node[name])
mesh_node = len(nodes); nodes.append({'name': 'DogBody', 'mesh': 0, 'skin': 0})
ink_node = len(nodes); nodes.append({'name': 'DogInk', 'mesh': 1, 'skin': 0})
eye_node = len(nodes); nodes.append({'name': 'DogEyes', 'mesh': 2, 'skin': 0})
nodes[0]['children'] += [mesh_node, ink_node, eye_node]

gltf = {
    'asset': {'version': '2.0', 'generator': 'gunrun-sky-proto build_dog.py'},
    'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
    'meshes': [
        {'name': 'dog', 'primitives': [{'attributes': {'POSITION': a_pos, 'TEXCOORD_0': a_uv, 'JOINTS_0': a_j, 'WEIGHTS_0': a_w}, 'material': 0}]},
        {'name': 'dog_ink', 'primitives': [{'attributes': {'POSITION': a_hull, 'JOINTS_0': a_j, 'WEIGHTS_0': a_w}, 'material': 1}]},
        {'name': 'dog_eyes', 'primitives': [{'attributes': {'POSITION': a_epos, 'JOINTS_0': a_ej, 'WEIGHTS_0': a_ew}, 'material': 2}]},
    ],
    'skins': [{'joints': [bone_node[b[0]] for b in BONES], 'inverseBindMatrices': a_ibm, 'skeleton': bone_node['body']}],
    'materials': [
        {'name': 'dog_fur', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}},
        {'name': 'dog_ink', 'pbrMetallicRoughness': {'baseColorFactor': [.17, .13, .125, 1], 'metallicFactor': 0, 'roughnessFactor': 1}},
        # the eyes glow red in the dark (the drawing's red eyes); colour only, no texture
        {'name': 'dog_eyes', 'pbrMetallicRoughness': {'baseColorFactor': [.85, .05, .03, 1], 'metallicFactor': 0, 'roughnessFactor': 1},
         'emissiveFactor': [1, .08, .04]},
    ],
    'textures': [{'source': 0, 'sampler': 0}],
    'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
    'images': [{'bufferView': img_view, 'mimeType': 'image/jpeg'}],
    'accessors': accessors, 'bufferViews': views,
}
binary = b''.join(bin_parts)
binary += b'\0' * ((-len(binary)) % 4)
gltf['buffers'] = [{'byteLength': len(binary)}]
js = json.dumps(gltf, separators=(',', ':')).encode()
js += b' ' * ((-len(js)) % 4)
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binary))
glb += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binary), 0x004E4942) + binary
open(OUT, 'wb').write(gzip.compress(glb, 9, mtime=0) if OUT.endswith('.gz') else glb)
print('wrote', OUT, len(glb), 'bytes (texture', len(jpg), ')')
