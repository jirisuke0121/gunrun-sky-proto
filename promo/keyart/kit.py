# ホームの絵（promo/keyart）：人物の読み込み・形・材質・光・書き出しの共通部品。座標は X=右, Y=跳ぶ向き, Z=上、原点＝屋上の縁の床。
import bpy, json, math, os, sys, random
import numpy as np
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
BODIES = os.environ.get('BODIES', os.path.join(HERE, 'bodies'))
CAM = Vector((3.3, -3.0, 0.95)); TGT = Vector((-1.05, 2.2, 1.38)); FOV = math.radians(67)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; return s

# ---------- camera ----------
def camera():
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); link(o); c.sensor_fit = 'VERTICAL'; c.angle_y = FOV; c.clip_end = 20000; c.clip_start = .05
    o.location = CAM; o.rotation_euler = (TGT - CAM).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = o; return o
_f = (TGT - CAM).normalized(); _r = _f.cross(Vector((0, 0, 1))).normalized(); _u = _r.cross(_f)
def ray(u, v):  # screen (0..1, top-left origin) -> unit direction
    t = math.tan(FOV / 2); return (_f + _r * ((u - .5) * 2 * t * 16 / 9) + _u * ((.5 - v) * 2 * t)).normalized()
def at(u, dist, z=0.):  # ground point seen at screen column u, horizontal distance dist
    d = ray(u, .547); h = Vector((d.x, d.y, 0)).normalized(); return Vector((CAM.x + h.x * dist, CAM.y + h.y * dist, z))
def project(p):
    d = Vector(p) - CAM; z = d.dot(_f); t = math.tan(FOV / 2); return .5 + d.dot(_r) / z / t / 2 * 9 / 16, .5 - d.dot(_u) / z / t / 2, z

def link(o, coll=None): (coll or bpy.context.scene.collection).objects.link(o); return o
def mesh(name, V, F, mat=None, smooth=False, tint=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V] if not isinstance(V, np.ndarray) else V.tolist(), [], F if not isinstance(F, np.ndarray) else F.tolist()); m.update()
    if tint is not None: a = m.attributes.new('tint', 'FLOAT', 'FACE'); a.data.foreach_set('value', np.asarray(tint, np.float32))
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if mat: m.materials.append(mat)
    return link(bpy.data.objects.new(name, m))

# ---------- shapes gathered per material ----------
class Build:
    def __init__(s): s.g = {}
    def _(s, mat, V, F, tint):
        g = s.g.setdefault(mat, [[], [], []]); b = len(g[0]); g[0] += V; g[1] += [tuple(i + b for i in f) for f in F]; g[2] += [tint] * len(F)
    def xf(s, V, c, rz): cs, sn = math.cos(rz), math.sin(rz); return [(c[0] + x * cs - y * sn, c[1] + x * sn + y * cs, c[2] + z) for x, y, z in V]
    def box(s, mat, c, size, rz=0, tint=None, taper=1.):  # c = centre of the bottom
        w, d, h = size[0] / 2, size[1] / 2, size[2]; k = taper
        V = [(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-w * k, -d * k, h), (w * k, -d * k, h), (w * k, d * k, h), (-w * k, d * k, h)]
        s._(mat, s.xf(V, c, rz), [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], random.random() if tint is None else tint)
    def lathe(s, mat, c, prof, n=20, tint=None, a0=0, a1=2 * math.pi):  # prof [(r,z)...]
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6; m = n if full else n + 1
        V = [(c[0] + r * math.cos(a0 + (a1 - a0) * i / n), c[1] + r * math.sin(a0 + (a1 - a0) * i / n), c[2] + z) for r, z in prof for i in range(m)]
        F = [(j * m + i, j * m + (i + 1) % m, (j + 1) * m + (i + 1) % m, (j + 1) * m + i) for j in range(len(prof) - 1) for i in range(n)]
        s._(mat, V, F, random.random() if tint is None else tint)
    def dome(s, mat, c, r, n=20, k=1., tint=None): s.lathe(mat, c, [(max(r * math.cos(t), .01), r * k * math.sin(t)) for t in np.linspace(0, math.pi / 2, 9)], n, tint)
    def gable(s, mat, c, size, rz=0, tint=None, eave=.25, wall=None):
        w, d, h = size[0] / 2 + eave, size[1] / 2 + eave, size[2]; t = .16
        V = [(-w, -d, 0), (w, -d, 0), (w, 0, h), (-w, 0, h), (-w, d, 0), (w, d, 0), (-w, -d, -t), (w, -d, -t), (w, 0, h - t), (-w, 0, h - t), (-w, d, -t), (w, d, -t)]
        s._(mat, s.xf(V, c, rz), [(0, 1, 2, 3), (3, 2, 5, 4), (7, 6, 9, 8), (8, 9, 10, 11), (0, 6, 7, 1), (5, 11, 10, 4), (1, 7, 8, 2), (2, 8, 11, 5), (0, 3, 9, 6), (3, 4, 10, 9)], random.random() if tint is None else tint)
        if wall:
            w2, d2 = size[0] / 2, size[1] / 2; s._(wall, s.xf([(-w2, -d2, 0), (-w2, d2, 0), (-w2, 0, h - .1), (w2, -d2, 0), (w2, d2, 0), (w2, 0, h - .1)], c, rz), [(0, 2, 1), (3, 4, 5)], .5)
    def hip(s, mat, c, size, rz=0, tint=None, eave=.2):
        w, d, h = size[0] / 2 + eave, size[1] / 2 + eave, size[2]; r = max(w - d, 0)
        s._(mat, s.xf([(-w, -d, 0), (w, -d, 0), (w, d, 0), (-w, d, 0), (-r, 0, h), (r, 0, h)], c, rz), [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (3, 2, 1, 0)], random.random() if tint is None else tint)
    def quad(s, mat, a, b, c, d, tint=None): s._(mat, [tuple(a), tuple(b), tuple(c), tuple(d)], [(0, 1, 2, 3)], random.random() if tint is None else tint)
    def done(s, bevel=0, smooth=()):
        out = {}
        for mat, (V, F, T) in s.g.items():
            o = mesh(mat.name, V, F, mat, mat.name in smooth, T); out[mat.name] = o
            if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'; b.harden_normals = False
            if mat.name in smooth: o.data.shade_auto_smooth(angle=.7) if hasattr(o.data, 'shade_auto_smooth') else None
        return out

# ---------- noise fields (numpy) ----------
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
def grid(name, X, Y, Z, mat, smooth=True, keep=None):
    h, w = X.shape; V = np.stack([X, Y, Z], -1).reshape(-1, 3); i = np.arange(h * w).reshape(h, w)
    F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    if keep is not None: F = F[(keep.reshape(-1)[F]).any(1)]
    m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.astype(np.float32).ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); m.update(calc_edges=True); m.validate()
    if smooth: m.polygons.foreach_set('use_smooth', [True] * len(m.polygons))
    if mat: m.materials.append(mat)
    return link(bpy.data.objects.new(name, m))

# ---------- materials ----------
def col(c, a=1):  # '#rrggbb' sRGB -> linear
    if isinstance(c, str): c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]; c = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return (*c[:3], a)
class Mat:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        try: s.m.use_nodes = True
        except Exception: pass
        s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.n('ShaderNodeOutputMaterial'); s.geo = s.n('ShaderNodeNewGeometry')
    def n(s, k, **a):
        x = s.t.nodes.new(k)
        for q, v in a.items(): setattr(x, q, v)
        return x
    def put(s, sock, v):
        if v is None: return
        if isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, sock)
        else:
            try: sock.default_value = v
            except Exception: sock.default_value = v[:3]
    @property
    def pos(s): return s.geo.outputs['Position']
    def attr(s, name='tint'): return s.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def obj(s): return s.n('ShaderNodeObjectInfo').outputs['Random']
    def oc(s): return s.n('ShaderNodeTexCoord').outputs['Object']
    def math(s, op, a, b=None, clamp=False): x = s.n('ShaderNodeMath', operation=op, use_clamp=clamp); s.put(x.inputs[0], a); s.put(x.inputs[1], b); return x.outputs[0]
    def scale(s, vec, sc): x = s.n('ShaderNodeVectorMath', operation='MULTIPLY'); s.put(x.inputs[0], vec); x.inputs[1].default_value = sc if hasattr(sc, '__len__') else (sc,) * 3; return x.outputs[0]
    def xyz(s, vec): x = s.n('ShaderNodeSeparateXYZ'); s.put(x.inputs[0], vec); return x.outputs
    def vec(s, a=0, b=0, c=0): x = s.n('ShaderNodeCombineXYZ'); s.put(x.inputs[0], a); s.put(x.inputs[1], b); s.put(x.inputs[2], c); return x.outputs[0]
    def noise(s, vec, sc=1, det=5, rough=.55, dist=0): x = s.n('ShaderNodeTexNoise'); s.put(x.inputs['Vector'], vec); x.inputs['Scale'].default_value = sc; x.inputs['Detail'].default_value = det; x.inputs['Roughness'].default_value = rough; x.inputs['Distortion'].default_value = dist; return x.outputs[0]
    def voro(s, vec, sc=1, feat='F1', out='Distance'): x = s.n('ShaderNodeTexVoronoi', feature=feat); s.put(x.inputs['Vector'], vec); x.inputs['Scale'].default_value = sc; return x.outputs[out]
    def step(s, v, a, b, lo=0, hi=1): x = s.n('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); s.put(x.inputs[0], v); x.inputs[1].default_value = a; x.inputs[2].default_value = b; x.inputs[3].default_value = lo; x.inputs[4].default_value = hi; return x.outputs[0]
    def ramp(s, v, stops):
        x = s.n('ShaderNodeValToRGB'); e = x.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = col(c)
        s.put(x.inputs[0], v); return x.outputs[0]
    def mix(s, f, a, b, mode='MIX'):
        x = s.n('ShaderNodeMix', data_type='RGBA', blend_type=mode); i = [q for q in x.inputs if q.enabled]
        s.put(i[0], f); s.put(i[1], col(a) if isinstance(a, str) else a); s.put(i[2], col(b) if isinstance(b, str) else b); return [q for q in x.outputs if q.enabled][0]
    def bright(s, c, k):  # multiply a colour by a value socket
        x = s.n('ShaderNodeVectorMath', operation='SCALE'); s.put(x.inputs[0], c); s.put(x.inputs[3], k); return x.outputs[0]
    def bump(s, h, st=.4, dist=.05, prev=None): x = s.n('ShaderNodeBump'); x.inputs['Strength'].default_value = st; x.inputs['Distance'].default_value = dist; s.put(x.inputs['Height'], h); s.put(x.inputs['Normal'], prev); return x.outputs[0]
    def up(s): return s.xyz(s.geo.outputs['Normal'])[2]
    def bsdf(s, color, rough=.8, normal=None, spec=.3, metal=0, emit=None, est=0, trans=None, sss=0, sssr=(1, .5, .3), alpha=None, coat=0):
        b = s.n('ShaderNodeBsdfPrincipled'); s.put(b.inputs['Base Color'], col(color) if isinstance(color, str) else color); s.put(b.inputs['Roughness'], rough); s.put(b.inputs['Metallic'], metal); s.put(b.inputs['Normal'], normal)
        s.put(b.inputs['Specular IOR Level'], spec)
        if emit is not None: s.put(b.inputs['Emission Color'], col(emit) if isinstance(emit, str) else emit); s.put(b.inputs['Emission Strength'], est)
        if sss: b.inputs['Subsurface Weight'].default_value = 1; b.inputs['Subsurface Radius'].default_value = sssr; b.inputs['Subsurface Scale'].default_value = sss
        if alpha is not None: s.put(b.inputs['Alpha'], alpha)
        if coat: b.inputs['Coat Weight'].default_value = coat
        sh = b.outputs[0]
        if trans: # light through leaves / cloth
            t = s.n('ShaderNodeBsdfTranslucent'); s.put(t.inputs[0], col(trans[0]) if isinstance(trans[0], str) else trans[0]); x = s.n('ShaderNodeMixShader'); x.inputs[0].default_value = trans[1]; s.t.links.new(sh, x.inputs[1]); s.t.links.new(t.outputs[0], x.inputs[2]); sh = x.outputs[0]
        s.t.links.new(sh, s.out.inputs[0]); return s.m
    def wall_uv(s):  # (along the wall, height) for walls in any direction
        p = s.xyz(s.pos); nr = s.xyz(s.geo.outputs['True Normal']); a = s.math('ADD', s.math('MULTIPLY', p[0], s.math('MULTIPLY', nr[1], -1)), s.math('MULTIPLY', p[1], nr[0])); return s.vec(a, p[2], 0)
    def brick(s, vec, w=.6, h=.3, mortar=.02, off=.5, smooth=.3):
        x = s.n('ShaderNodeTexBrick', offset=off); s.put(x.inputs['Vector'], vec); x.inputs['Scale'].default_value = 1; x.inputs['Brick Width'].default_value = w; x.inputs['Row Height'].default_value = h; x.inputs['Mortar Size'].default_value = mortar; x.inputs['Mortar Smooth'].default_value = smooth
        x.inputs['Color1'].default_value = (0, 0, 0, 1); x.inputs['Color2'].default_value = (1, 1, 1, 1); x.inputs['Mortar'].default_value = (.5, .5, .5, 1); return x.outputs['Color'], x.outputs['Fac']

def plain(name, c, rough=.7, **k): return Mat(name).bsdf(c, rough, **k)
def glow(name, c, st): 
    m = Mat(name); e = m.n('ShaderNodeEmission'); e.inputs[0].default_value = col(c); e.inputs[1].default_value = st; m.t.links.new(e.outputs[0], m.out.inputs[0]); return m.m

# ---------- the people from the game ----------
def bodies(gain=1.0, rough=.72):
    d = json.load(open(f'{BODIES}/bodies.json')); jx, jz = d['jump']; dx, dz = d['dir']; y0 = d['y0']; made = []
    for b in d['bodies']:
        if not b.get('parts'): continue
        img = bpy.data.images.load(f"{BODIES}/{b['name']}.jpg"); V = []; F = []; Q = []
        for p in b['parts']:
            P = np.array(p['P']).reshape(-1, 3); n = len(V); x, z = P[:, 0] - jx, P[:, 2] - jz
            V += np.stack([-dz * x + dx * z, dx * x + dz * z, P[:, 1] - y0], 1).tolist(); Q += np.array(p['Q']).reshape(-1, 2).tolist(); F += (np.array(p['F']).reshape(-1, 3) + n).tolist()
        F = [f for f in F if len(set(f)) == 3]; m = Mat(b['name']); t = m.n('ShaderNodeTexImage', image=img, extension='EXTEND'); u = m.n('ShaderNodeUVMap', uv_map='cam'); m.t.links.new(u.outputs[0], t.inputs[0])
        c = m.bright(t.outputs[0], gain)
        mt = m.bsdf(c, rough, spec=.35, trans=(c, .45) if b['name'] == 'scarf' else None); o = mesh(b['name'], V, F, mt, True)
        uv = o.data.uv_layers.new(name='cam'); li = np.empty(len(o.data.loops), int); o.data.loops.foreach_get('vertex_index', li); uv.data.foreach_set('uv', np.array(Q, np.float32)[li].ravel())
        w = o.modifiers.new('w', 'WELD'); w.merge_threshold = .0008; made.append(o)
    return made

# ---------- light, air, output ----------
def sun(direction, strength, color, soft=1.5):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = strength; l.color = col(color)[:3]; l.angle = math.radians(soft); o = link(bpy.data.objects.new('sun', l)); o.rotation_euler = (-Vector(direction)).to_track_quat('-Z', 'Y').to_euler(); return o
def area(loc, target, size, power, color):
    l = bpy.data.lights.new('area', 'AREA'); l.energy = power; l.size = size; l.color = col(color)[:3]; o = link(bpy.data.objects.new('area', l)); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.visible_glossy = False; return o
def sky(low, mid, high, strength=1, sundir=None, suncol='#ffffff', sunk=0, ground='#404040'):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    try: w.use_nodes = True
    except Exception: pass
    t = w.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputWorld'); b = t.nodes.new('ShaderNodeBackground'); t.links.new(b.outputs[0], o.inputs[0]); b.inputs[1].default_value = strength
    g = t.nodes.new('ShaderNodeTexCoord'); s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Generated'], s.inputs[0]); r = t.nodes.new('ShaderNodeValToRGB'); mp = t.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1; t.links.new(s.outputs[2], mp.inputs[0]); t.links.new(mp.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .46; e[0].color = col(ground); e[1].position = .5; e[1].color = col(low); q = e.new(.6); q.color = col(mid); q = e.new(.85); q.color = col(high); c = r.outputs[0]
    if sundir:
        d = t.nodes.new('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; t.links.new(g.outputs['Generated'], d.inputs[0]); d.inputs[1].default_value = Vector(sundir).normalized(); p = t.nodes.new('ShaderNodeMath'); p.operation = 'MAXIMUM'; t.links.new(d.outputs['Value'], p.inputs[0]); p.inputs[1].default_value = 0
        p2 = t.nodes.new('ShaderNodeMath'); p2.operation = 'POWER'; t.links.new(p.outputs[0], p2.inputs[0]); p2.inputs[1].default_value = 14
        a = t.nodes.new('ShaderNodeVectorMath'); a.operation = 'SCALE'; a.inputs[0].default_value = [x * sunk for x in col(suncol)[:3]]; t.links.new(p2.outputs[0], a.inputs[3]); ad = t.nodes.new('ShaderNodeVectorMath'); ad.operation = 'ADD'; t.links.new(c, ad.inputs[0]); t.links.new(a.outputs[0], ad.inputs[1]); c = ad.outputs[0]
    t.links.new(c, b.inputs[0])
def render(path, w=1920, samples=96, mist=(5, 900), crop=None):
    s = bpy.context.scene; s.render.resolution_x = w; s.render.resolution_y = w * 9 // 16; s.render.film_transparent = True; c = s.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.max_bounces = 6; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.transparent_max_bounces = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 4; s.render.threads_mode = 'AUTO'
    s.world.mist_settings.start = mist[0]; s.world.mist_settings.depth = mist[1]; s.world.mist_settings.falloff = 'LINEAR'; s.view_layers[0].use_pass_mist = True
    f = s.render.image_settings
    if hasattr(f, 'media_type'): f.media_type = 'MULTI_LAYER_IMAGE'
    f.file_format = 'OPEN_EXR_MULTILAYER'; f.color_depth = '16'; f.color_mode = 'RGBA' if 'RGBA' in [e.identifier for e in f.bl_rna.properties['color_mode'].enum_items] else f.color_mode; s.render.filepath = path
    if crop: s.render.use_border = True; s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = crop
    bpy.ops.render.render(write_still=True)
