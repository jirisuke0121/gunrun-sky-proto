import sys; from comp import *
p = Pic('out/jungle.exr', (2, 4000)); s = p.W / 1920
g = grad(p.el, [(-2, '#ffe2a2'), (0, '#ffe6ab'), (5, '#fbe0a4'), (12, '#dcdcae'), (22, '#9fcab8'), (38, '#5aa3a8'), (60, '#2f7488')])
sk = g + (np.exp(-(p.ang / 17) ** 1.1) * 1.6)[..., None] * lin('#ffcf72') + (np.exp(-(p.ang / 4.5) ** 2) * 6)[..., None] * lin('#ffeebc') + ss(p.ang, 1.9, 1.5)[..., None] * 26
h = np.maximum(p.d[..., 2], .02); cx, cy = p.d[..., 0] / h, p.d[..., 1] / h; hot = np.exp(-p.ang / 26)[..., None]
ci = ss(fbm(cx * .38 + 18, cy * .24 + 14, 7, 85), .0, .42) * ss(p.el, 7, 22) * .7; sk = sk * (1 - ci[..., None]) + ci[..., None] * (lin('#eef0d6') * .95 + hot * lin('#ffc766') * 1.6)
az = np.degrees(np.arctan2(p.d[..., 0], p.d[..., 1]))
for (base, top, sc, sd, k, lo, hi) in ((1, 13, .06, 141, .9, '#9db5a2', '#fff4d2'), (6.0, 24, .04, 157, .85, '#8fb0ae', '#fff6dc')):
    e = (p.el - base) / (top - base); n = fbm(az * sc, p.el * sc * 1.7, 7, sd) * 1.1 + .42 * (1 - billow(az * sc * 1.8, p.el * sc * 3, 5, sd + 3)); d = ss(n - e * .75 - .05, 0, .22) * ss(e, -.05, .06) * k; dd = cv2.GaussianBlur((n - e * .5).astype(np.float32), (0, 0), 3 * s); l = lit(dd, 0, -22 * s, 1.7); c = lin(lo) * (1 - l[..., None]) + lin(hi) * 1.1 * l[..., None] + np.exp(-p.ang / 13)[..., None] * lin('#ffc463') * 1.8; sk = sk * (1 - d[..., None]) + c * d[..., None]
haze = lin('#d8dcb0') * .85 + np.exp(-p.ang / 20)[..., None] * lin('#ffcf74') * 1.5
p.fog(haze, 2300, 1.05); wx = p.dist * (p.X - .5); wis = np.clip(.75 + 1.1 * fbm(wx / 55 + 4, p.z / 9, 5, 91), 0, 1.4)
p.fog(lin('#eff0cf') * 1.0 + hot * lin('#ffd98a') * .9, 520, 1.5, -38, 7, wis * .62); p.over(sk)
p.img = birds(p.img, [(.42, .21, .014), (.45, .185, .011), (.47, .22, .009), (.70, .22, .010), (.88, .28, .012), (.905, .30, .010), (.92, .27, .009)], (.12, .16, .12))
p.img = birds(p.img, [(.665, .55, .020), (.695, .585, .017)], tuple(lin('#e0382c')), 5)
p.rays(.7, '#ffdc92', thresh=1.2); p.bloom(.10, 1.1); p.finish('out/jungle.png', float(sys.argv[1]) if len(sys.argv) > 1 else 1.12, 1.32, 1.2, tint_lo=(-.012, .004, .004), grain=.004)
