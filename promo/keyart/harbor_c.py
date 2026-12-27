import sys; from comp import *
p = Pic('out/harbor.exr', (2, 3000)); s = p.W / 1920
g = grad(p.el, [(-2, '#ffd3a6'), (0, '#ffd9ae'), (5, '#ffcfae'), (12, '#eebfb4'), (22, '#94bfe6'), (38, '#4590d8'), (60, '#1f66bd')])
glowc = lin('#ffe2b0'); sk = g + (np.exp(-(p.ang / 16) ** 1.1) * 1.5)[..., None] * lin('#ffc27a') + (np.exp(-(p.ang / 4.5) ** 2) * 6)[..., None] * glowc + ss(p.ang, 1.9, 1.5)[..., None] * 26
# high thin clouds on a plane, then banks of cumulus near the horizon
h = np.maximum(p.d[..., 2], .02); cx, cy = p.d[..., 0] / h, p.d[..., 1] / h
ci = ss(fbm(cx * .5 + 3, cy * .16 + 1, 6, 5), .02, .5) * ss(p.el, 6, 22) * .55; hot = np.exp(-p.ang / 28)[..., None]
sk = sk * (1 - ci[..., None]) + ci[..., None] * (lin('#ffe3cf') * 1.05 + hot * lin('#ffb27a') * 1.6)
az = np.degrees(np.arctan2(p.d[..., 0], p.d[..., 1])); 
for (base, top, sc, sd, k, lo, hi) in ((1.0, 9, .085, 11, .9, '#b79fb4', '#ffe9d2'), (3.0, 17, .05, 31, .85, '#9fa6c6', '#fff0de')):
    e = (p.el - base) / (top - base); n = fbm(az * sc, p.el * sc * 1.7, 7, sd) * 1.1 + .42 * (1 - billow(az * sc * 1.8, p.el * sc * 3, 5, sd + 3)) ; d = ss(n - e * .75 - .05, .0, .22) * ss(e, -.05, .06) * k; dd = cv2.GaussianBlur((n - e * .5).astype(np.float32), (0, 0), 3 * s)
    dx, dy = (p.sun[0] - .5), -.55; l = lit(dd, 26 * s * np.sign(p.sun[0] - .3), -20 * s, 1.5) if False else lit(dd, 0, -22 * s, 1.7); c = lin(lo) * (1 - l[..., None]) + lin(hi) * 1.15 * l[..., None]; c = c + np.exp(-p.ang / 13)[..., None] * lin('#ffb36b') * 1.8; sk = sk * (1 - d[..., None]) + c * d[..., None]
w_ = (ss(p.dist, 22, 40) * (1 - ss(np.abs(p.z + 42), 1.2, 3.0)))[..., None] * p.a; p.rgb = p.rgb * (1 - w_) + (p.rgb * np.array([.72, 1.12, 1.18]) + lin('#0a6f9c') * .16) * w_   # the sea a little bluer
haze = grad(np.maximum(p.el, 0) * 0, [(0, '#f3cdb4'), (1, '#f3cdb4')]) * .95 + np.exp(-p.ang / 20)[..., None] * lin('#ffb978') * 1.5
p.fog(haze, 2600, 1.0); p.fog(haze, 900, 1.4, -42, 10, .35); p.over(sk); p.img = birds(p.img, [(.44, .23, .017), (.47, .20, .013), (.415, .185, .011), (.70, .30, .014), (.735, .27, .011), (.80, .24, .016), (.505, .27, .009), (.76, .33, .009), (.87, .29, .012)], (.55, .45, .42)); p.rays(.55, '#ffd29a', thresh=1.2); p.bloom(.10, 1.1)
p.finish('out/harbor.png', float(sys.argv[1]) if len(sys.argv) > 1 else 1.2, 1.22, 1.12, tint_lo=(-.01, .0, .02), grain=.004)
