import sys; from comp import *
p = Pic('out/castle.exr', (2, 5000)); s = p.W / 1920
g = grad(p.el, [(-2, '#ffc79e'), (0, '#ffcda4'), (5, '#ffb59c'), (12, '#f498a6'), (22, '#c583bf'), (38, '#7f6fc4'), (60, '#4a55ad')])
sk = g + (np.exp(-(p.ang / 17) ** 1.1) * 1.6)[..., None] * lin('#ffb878') + (np.exp(-(p.ang / 4.5) ** 2) * 6)[..., None] * lin('#ffe0b4') + ss(p.ang, 1.9, 1.5)[..., None] * 26
h = np.maximum(p.d[..., 2], .02); cx, cy = p.d[..., 0] / h, p.d[..., 1] / h; hot = np.exp(-p.ang / 26)[..., None]
ci = ss(fbm(cx * .42 + 8, cy * .2 + 4, 7, 25), .0, .42) * ss(p.el, 6, 20) * .7; sk = sk * (1 - ci[..., None]) + ci[..., None] * (lin('#ffc2c0') * .95 + hot * lin('#ff9f6a') * 2)
az = np.degrees(np.arctan2(p.d[..., 0], p.d[..., 1]))
for (base, top, sc, sd, k, lo, hi) in ((.5, 10, .08, 41, .95, '#a27fb4', '#ffdccb'), (4.0, 20, .045, 57, .8, '#9a85c2', '#ffd9d6')):
    e = (p.el - base) / (top - base); n = fbm(az * sc, p.el * sc * 1.7, 7, sd) * 1.1 + .42 * (1 - billow(az * sc * 1.8, p.el * sc * 3, 5, sd + 3)); d = ss(n - e * .75 - .05, 0, .22) * ss(e, -.05, .06) * k; dd = cv2.GaussianBlur((n - e * .5).astype(np.float32), (0, 0), 3 * s); l = lit(dd, 0, -22 * s, 1.7); c = lin(lo) * (1 - l[..., None]) + lin(hi) * 1.1 * l[..., None] + np.exp(-p.ang / 13)[..., None] * lin('#ffa765') * 1.9; sk = sk * (1 - d[..., None]) + c * d[..., None]
haze = lin('#f0b3b0') * .92 + np.exp(-p.ang / 20)[..., None] * lin('#ffb070') * 1.5
p.fog(haze, 3000, 1.0); p.fog(lin('#ffdcd2') * 1.05 + hot * lin('#ffb878') * .8, 170, 1.2, -44, 11, .8); p.over(sk)
p.img = birds(p.img, [(.42, .21, .014), (.45, .185, .011), (.47, .22, .009), (.66, .20, .012), (.69, .17, .009), (.88, .30, .010), (.71, .23, .008)], (.22, .13, .22))
p.rays(.55, '#ffc090', thresh=1.2); p.bloom(.10, 1.1); p.finish('out/castle.png', float(sys.argv[1]) if len(sys.argv) > 1 else 1.15, 1.2, 1.12, tint_lo=(-.0, -.01, .025), grain=.004)
