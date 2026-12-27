# 描いた絵（EXR）に、空・もや・光のにじみ・光の筋・色を足して仕上げる
import numpy as np, cv2, math, OpenEXR
from noise2 import perlin, fbm, ridged, billow
CAM = np.array([3.3, -3.0, .95]); TGT = np.array([-1.05, 2.2, 1.38]); T = math.tan(math.radians(67) / 2)
f = (TGT - CAM) / np.linalg.norm(TGT - CAM); r = np.cross(f, [0, 0, 1]); r /= np.linalg.norm(r); u = np.cross(r, f)
def lin(c): c = np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def ss(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grad(t, stops):
    p = [s[0] for s in stops]; c = np.array([lin(s[1]) if isinstance(s[1], str) else s[1] for s in stops]); return np.stack([np.interp(t, p, c[:, i]) for i in range(3)], -1)
class Pic:
    def __init__(s, path, mist, sun=(.605, .44)):
        g = OpenEXR.File(path); P = {}
        for p in g.parts:
            for k, c in p.channels.items(): P[k] = c.pixels.astype(np.float32)
        c = P['ViewLayer.Combined']; s.rgb = c[..., :3]; s.a = np.clip(c[..., 3:4], 0, 1); m = P['ViewLayer.Mist.Z']; s.dist = mist[0] + (m[..., 0] if m.ndim == 3 else m) * mist[1]
        s.H, s.W = s.a.shape[:2]; X, Y = np.meshgrid((np.arange(s.W) + .5) / s.W, (np.arange(s.H) + .5) / s.H); s.X, s.Y = X, Y
        d = f + r * ((X - .5) * 2 * T * 16 / 9)[..., None] + u * ((.5 - Y) * 2 * T)[..., None]; s.d = (d / np.linalg.norm(d, axis=-1, keepdims=True)).astype(np.float32)
        s.sun = np.array(sun); q = f + r * (sun[0] - .5) * 2 * T * 16 / 9 + u * (.5 - sun[1]) * 2 * T; s.sd = q / np.linalg.norm(q); s.ca = np.clip((s.d * s.sd).sum(-1), -1, 1); s.ang = np.degrees(np.arccos(s.ca)); s.el = np.degrees(np.arcsin(s.d[..., 2])); s.z = CAM[2] + s.d[..., 2] * s.dist
    def horizon(s): return s.Y * 0 + .547
    def blur(s, a, sig):  # wide blur at a fraction of the size
        k = max(1, int(sig / 4)); b = cv2.resize(a, (max(2, s.W // k), max(2, s.H // k)), interpolation=cv2.INTER_AREA); b = cv2.GaussianBlur(b, (0, 0), sig / k); return cv2.resize(b, (s.W, s.H), interpolation=cv2.INTER_CUBIC)
    def fog(s, color, D, p=1., top=None, H=60, amt=1.):  # color (H,W,3); thicker below `top`
        k = 1 - np.exp(-(np.maximum(s.dist, 0) / D) ** p)
        if top is not None: k = k * np.clip(np.exp(-(s.z - top) / H), 0, 1)
        k = (k * amt)[..., None]; s.rgb = s.rgb * (1 - k) + color * k * s.a
    def over(s, sky): s.sky = sky.astype(np.float32); s.img = s.rgb + (1 - s.a) * s.sky
    def rays(s, strength, color, n=60, reach=.9, thresh=1.):
        src = np.clip(s.sky.max(-1) - thresh, 0, 6) * (1 - s.a[..., 0]); w, h = s.W // 4, s.H // 4; b = cv2.resize(src.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA); acc = np.zeros_like(b); cx, cy = s.sun[0] * w, s.sun[1] * h
        for i in range(n): k = 1 + reach * i / n * 1.6; acc += cv2.warpAffine(b, np.float32([[k, 0, cx * (1 - k)], [0, k, cy * (1 - k)]]), (w, h), flags=cv2.INTER_LINEAR) * (1 - i / n) ** 1.4
        s.img = s.img + cv2.resize(cv2.GaussianBlur(acc / n, (0, 0), 1.2), (s.W, s.H), interpolation=cv2.INTER_CUBIC)[..., None] * strength * lin(color)
    def bloom(s, k=.12, thresh=1.):
        k0 = s.W / 1920; b = np.clip(s.img - thresh, 0, 8).astype(np.float32); s.img = s.img + k * (s.blur(b, 6 * k0) + s.blur(b, 24 * k0) + .8 * s.blur(b, 80 * k0) + .5 * s.blur(b, 200 * k0))
    def finish(s, out, expo=1., sat=1.1, contrast=1.08, vig=.3, title=.42, tint_lo=None, tint_hi=None, grain=.012, white=6.):
        c = np.clip(s.img * expo, 0, None); lum = c @ np.array([.2126, .7152, .0722]); l2 = lum[..., None]
        k = lambda x: x * (1 + x / white ** 2) / (1 + x); a = k(c); b = c / np.maximum(l2, 1e-5) * k(l2); c = a * .6 + b * .4   # per channel and by luminance, half each
        c = np.clip(c, 0, 1) ** (1 / 2.2); c = np.clip(c * 1.06, 0, 1); lum = (c @ np.array([.299, .587, .114]))[..., None]; c = lum + (c - lum) * sat
        c = np.clip(.5 + (c - .5) * contrast, 0, 1) if contrast != 1 else c; lum = (c @ np.array([.299, .587, .114]))[..., None]
        if tint_lo: c = c + (np.array(tint_lo)) * (1 - lum) ** 2
        if tint_hi: c = c + (np.array(tint_hi)) * lum ** 2
        x, y = s.X * 2 - 1, s.Y * 2 - 1; v = vig * np.clip(x ** 2 * .7 + y ** 2 * .8 - .35, 0, 1.2); c = c * (1 - v[..., None])
        t = ss(s.Y, .30, .62) * (1 - ss(s.X, .22, .44)); c = c * (1 - title * t[..., None])   # the title sits here
        c = c + np.random.RandomState(1).normal(0, grain, c.shape[:2])[..., None]; c = (np.clip(c, 0, 1) * 255).astype(np.uint8)[..., ::-1]
        if s.W >= 1600: b = cv2.GaussianBlur(c, (0, 0), 1.1); c = cv2.addWeighted(c, 1.35, b, -.35, 0)
        cv2.imwrite(out, c); return c
def birds(img, pts, color=(.12, .11, .14), seed=2):  # (u, v, size) of each bird
    H, W = img.shape[:2]; r = np.random.RandomState(seed); k = 4; ov = np.zeros((H * 1, W * 1), np.float32)
    for x, y, z in pts:
        n = int(z * W) + 6; m = np.zeros((n * k * 2, n * k * 2), np.uint8); c = n * k; L = z * W * k * .5; t = r.uniform(-.35, .35); up = r.uniform(.1, .5)
        for sg in (-1, 1):
            p = np.array([[0, 0], [sg * .35, -up], [sg * 1., -up * .35 + .05], [sg * .4, -up + .16], [0, .13]]) * L; R = np.array([[math.cos(t), -math.sin(t)], [math.sin(t), math.cos(t)]]); cv2.fillPoly(m, [np.int32((p @ R.T) + c)], 255, cv2.LINE_AA)
        cv2.ellipse(m, (c, int(c + .05 * L)), (int(.17 * L) + 1, int(.055 * L) + 1), math.degrees(t), 0, 360, 255, -1, cv2.LINE_AA); q = cv2.resize(m, (n * 2, n * 2), interpolation=cv2.INTER_AREA) / 255.; x0, y0 = int(x * W) - n, int(y * H) - n
        if x0 < 0 or y0 < 0 or x0 + 2 * n > W or y0 + 2 * n > H: continue
        ov[y0:y0 + 2 * n, x0:x0 + 2 * n] = np.maximum(ov[y0:y0 + 2 * n, x0:x0 + 2 * n], q)
    return img * (1 - ov[..., None]) + np.array(color) * ov[..., None]
# clouds: a density picture and how lit each point is from the sun's side
def lit(dens, px, py, k=.5): # px,py = pixel offset toward the sun
    sh = cv2.warpAffine(dens.astype(np.float32), np.float32([[1, 0, -px], [0, 1, -py]]), dens.shape[::-1], borderMode=cv2.BORDER_REPLICATE); return np.clip(.5 + (dens - sh) * k, 0, 1)
