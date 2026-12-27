import sys; from comp import *
p = Pic('out/star.exr', (2, 5000), (.605, .40)); s = p.W / 1920; H, W = p.H, p.W
g = grad(p.el, [(-2, '#c58be0'), (0, '#c88fe0'), (4, '#a878dc'), (10, '#5f50c0'), (20, '#30339a'), (36, '#131a62'), (60, '#070b38')]) * .82
sk = g + (np.exp(-(p.ang / 20) ** 1.1) * .9)[..., None] * lin('#b98cff')
# the milky way, running from upper left down to the right
ax = np.array([.42, .30, .86]); ax /= np.linalg.norm(ax); dst = np.degrees(np.arcsin(np.clip((p.d * ax).sum(-1), -1, 1))) - 20; t = np.cross(ax, [0, 0, 1]); t /= np.linalg.norm(t); al = np.degrees(np.arctan2((p.d * np.cross(ax, t)).sum(-1), (p.d * t).sum(-1)))
n = fbm(al * .07 + 3, dst * .10, 7, 5); n2 = fbm(al * .16 + 9, dst * .22, 7, 15); band = np.exp(-((dst + n * 9) / 9.5) ** 2); dark = ss(n2 + np.exp(-(dst / 3.4) ** 2) * .32, .12, .5); up = ss(p.el, 3, 20)
mw = np.clip(band * (.55 + 1.1 * n + .3) * (1 - .82 * dark), 0, 2) * up; sk = sk + mw[..., None] * (lin('#a9b9ff') * .5 + np.clip(n, 0, 1)[..., None] * lin('#ff8fd8') * .95)
r_ = np.random.RandomState(7); N = 5200; sx, sy = r_.rand(N), r_.rand(N) * .60; mag = r_.rand(N) ** 7; st = np.zeros((H, W, 3), np.float32); big = np.zeros_like(st)
ix, iy = (sx * W).astype(int), (sy * H).astype(int); keep = (r_.rand(N) < .35 + band[iy, ix] * .9); 
for x, y, m_, k in zip(sx * W, sy * H, mag, keep):
    if not k: continue
    c = lin(['#ffffff', '#cfe0ff', '#ffe6cf', '#e2d0ff'][int(x) % 4]) * (.35 + 5 * m_); rad = (.3 + .8 * m_) * max(s, .5); cv2.circle(st if m_ < .5 else big, (int(x * 16), int(y * 16)), max(5, int(rad * 16)), tuple(float(v) for v in c), -1, cv2.LINE_8, 4)
st = cv2.GaussianBlur(st, (0, 0), .55 * max(s, .6)); fl = np.zeros_like(st)
for x, y, m_, k in zip(ix, iy, mag, keep):
    if k and m_ > .93: L = int((9 + 170 * (m_ - .93)) * s); cv2.line(fl, (x - L, y), (x + L, y), (1.4, 1.5, 1.9), 1, cv2.LINE_AA); cv2.line(fl, (x, y - L), (x, y + L), (1.4, 1.5, 1.9), 1, cv2.LINE_AA)
fl = cv2.GaussianBlur(fl, (0, 0), .9 * s); air = ss(p.el, 1, 16)[..., None]; sk = sk + (st + cv2.GaussianBlur(big, (0, 0), .8 * s) * 1.4 + fl * .6) * air
# aurora veils
for a0, sd, c1, k in ((-46, 3, '#54f0d0', .55), (-8, 8, '#7c8cff', .45)):
    az = np.degrees(np.arctan2(p.d[..., 0], p.d[..., 1])); w = az + 9 * fbm(az * .03 + sd, p.el * .02, 4, sd); ray_ = .55 + .9 * fbm(w * .55, p.el * .012 + sd, 5, sd + 1); lo = 9 + 6 * np.sin(w * .07 + sd) + 4 * fbm(w * .05, w * 0 + sd, 3, sd); v = ss(p.el, lo, lo + 2.5) * np.exp(-np.maximum(p.el - lo, 0) / 10) * np.exp(-((az - a0) / 26) ** 2) * np.clip(ray_, 0, 2); sk = sk + v[..., None] * lin(c1) * k
# the ringed planet behind the leap
cx, cy, R = .605 * W, .40 * H, .150 * H; dx, dy = (p.X * W - cx) / R, (p.Y * H - cy) / R; rr2 = dx ** 2 + dy ** 2; z = np.sqrt(np.clip(1 - rr2, 0, 1)); th = -.36; ex, ey = dx * math.cos(th) - dy * math.sin(th), dx * math.sin(th) + dy * math.cos(th); sq = .27
lat = ey * .96 - z * .27; bands = .5 + .5 * np.sin(lat * 15 + 1.2 * fbm(ex * 2, lat * 7, 5, 4)) ; bc = lin('#ffd9e6') * bands[..., None] + lin('#b48cf0') * (1 - bands[..., None]); bc = bc * (.9 + .5 * fbm(ex * 3 + 5, lat * 16, 6, 9))[..., None]; li = np.clip(.42 + .75 * (z * .55 + (-dx * .35 - dy * .55)), .1, 1.4); body = bc * li[..., None] * 1.55 + np.clip(1 - z, 0, 1)[..., None] ** 3 * lin('#d8b8ff') * 1.2
er = np.sqrt(ex ** 2 + (ey / sq) ** 2); rg = ss(er, 1.32, 1.36) * (1 - ss(er, 2.22, 2.28)); dens = np.clip(.55 + .8 * fbm(er * 9, er * 0 + 2, 5, 31) , .1, 1) * (1 - .85 * np.exp(-((er - 1.86) / .035) ** 2)); ring = rg * dens; rc = lin('#ffe2f0') * 1.35 * (.7 + .4 * np.clip(-dx * .4 + .6, 0, 1))[..., None]
shade = 1 - .75 * ss(1.03 - np.sqrt((dx - .1) ** 2 + (dy + .15) ** 2), 0, .06) * (ey < 0); m_ = ss(1 - np.sqrt(rr2), -.006, .008); back = ring * (ey < 0) * .95; front = ring * (ey >= 0) * .95
halo = np.exp(-(np.sqrt(rr2) / 2.0) ** 1.4)[..., None] * lin('#c7a2ff') * .75; sk = sk + halo; sk = sk * (1 - back[..., None]) + rc * shade[..., None] * back[..., None]; sk = sk * (1 - m_[..., None]) + body * m_[..., None]; sk = sk * (1 - front[..., None]) + rc * front[..., None]
h = np.exp(-np.maximum(p.el, 0) / 3.2)[..., None]; sk = sk * (1 - h * .55) + lin('#d79bea') * h * .55
# a shooting star
ov = np.zeros((H, W), np.float32)
for (x0, y0, x1, y1, k) in ((.52, .06, .40, .17, 1.), (.30, .03, .245, .085, .6)):
    for i in range(60): t = i / 60; cv2.line(ov, (int((x0 + (x1 - x0) * t) * W), int((y0 + (y1 - y0) * t) * H)), (int((x0 + (x1 - x0) * (t + 1 / 60)) * W), int((y0 + (y1 - y0) * (t + 1 / 60)) * H)), float(k * t ** 2 * 5), max(1, int(2.4 * s * t + .5)), cv2.LINE_AA)
sk = sk + cv2.GaussianBlur(ov, (0, 0), .9 * s)[..., None] * lin('#dfe8ff')
haze = lin('#8f70d2') * .75 + np.exp(-p.ang / 22)[..., None] * lin('#c69cff') * .7
p.fog(haze, 2300, 1.0); p.fog(lin('#a58be6') * .8 + np.exp(-p.ang / 26)[..., None] * lin('#e0b8ff') * .7, 190, 1.2, -46, 11, .75); p.over(sk)
p.rays(.35, '#cdb4ff', thresh=1.0); p.bloom(.16, .95); p.finish('out/star.png', float(sys.argv[1]) if len(sys.argv) > 1 else 1.22, 1.2, 1.2, tint_lo=(-.005, -.005, .03), grain=.004)
