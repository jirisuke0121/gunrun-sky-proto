# 仕分けの図（真上から見た地図）を SVG で作る。report.py から使う。
import json, math, collections

COL = {'G': '#35d39a', 'B': '#4aa3ff', 'Y': '#ffd35a', 'O': '#ff8a3d', 'R': '#b9475f'}
NAME = {'G': '走るだけで渡る', 'B': '走るだけで降りる', 'Y': '押して渡る・降りる', 'O': '届かない', 'R': '何も無い（止まる）'}
PRI = {'G': 5, 'B': 4, 'Y': 3, 'O': 2, 'R': 1, 'X': 0}
S = 10  # 1 m = 10

def lerp(a, b, t): return a + (b - a) * t
def shade(y, lo, hi):
    t = max(0, min(1, (y - lo) / (hi - lo))); t = t ** .8
    c0, c1 = (30, 38, 62), (150, 160, 184)
    return '#%02x%02x%02x' % tuple(int(lerp(c0[i], c1[i], t)) for i in range(3))

def esc(s): return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def draw(scan, Smap, box, *, falls=None, gadgets=None, chains=None, labels=True, lo=-4, hi=16, title='', frames=None, small=False, tickmax=12, skip=('建物の中','南の踊り場','北西の角','スロープ','中層','上層','谷底')):
    """box=(x0,z0,x1,z1)。Smap：場所 id → 場所（cls つき）。"""
    x0, z0, x1, z1 = box; W, H = (x1 - x0) * S, (z1 - z0) * S
    X = lambda x: round((x - x0) * S, 1); Z = lambda z: round((z - z0) * S, 1)
    inb = lambda x, z, m=0: x0 - m <= x <= x1 + m and z0 - m <= z <= z1 + m
    o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H:.0f}" role="img" aria-label="{esc(title)}" font-family="Hiragino Sans,Hiragino Kaku Gothic ProN,Noto Sans JP,Yu Gothic UI,system-ui,sans-serif">']
    o.append(f'<rect width="{W:.0f}" height="{H:.0f}" fill="#0c111d"/>')
    # 足場（低い物から）
    bl = [b for b in scan['blocks'] if not b[7] and not b[8] and b[5] > -9 and b[2] > x0 and b[0] < x1 and b[3] > z0 and b[1] < z1]
    bl.sort(key=lambda b: (b[5], b[6] != 'mono'))
    for b in bl:
        ax, az, bx, bz = max(b[0], x0), max(b[1], z0), min(b[2], x1), min(b[3], z1)
        if bx - ax < .05 or bz - az < .05: continue
        if b[6] == 'mono': fill, sw = '#161d30', '.6'
        else: fill, sw = shade(b[5], lo, hi), '.5'
        o.append(f'<rect x="{X(ax)}" y="{Z(az)}" width="{round((bx-ax)*S,1)}" height="{round((bz-az)*S,1)}" fill="{fill}" stroke="#0c111d" stroke-width="{sw}"/>')
    # 仕掛け
    if gadgets and not small:
        g = ['<g fill="none" stroke="#c79bff" stroke-width="2.2" stroke-linecap="round">']
        for zp in gadgets.get('zips', []):
            a, b = zp['a'], zp['b']
            if inb(a[0], a[2], 30) or inb(b[0], b[2], 30): g.append(f'<path d="M{X(a[0])} {Z(a[2])}L{X(b[0])} {Z(b[2])}" stroke-dasharray="7 5"/>')
        for l in gadgets.get('ladders', []):
            if inb(l['x'], l['z']): g.append(f'<path d="M{X(l["x"]-l["nz"]*.55)} {Z(l["z"]+l["nx"]*.55)}L{X(l["x"]+l["nz"]*.55)} {Z(l["z"]-l["nx"]*.55)}" stroke="#d9b38c" stroke-width="5"/>')
        g.append('</g><g fill="#c79bff">')
        for h in gadgets.get('hooks', []):
            if h and inb(h[0], h[2]): x, z = X(h[0]), Z(h[2]); g.append(f'<path d="M{x} {z-5}L{x+5} {z}L{x} {z+5}L{x-5} {z}Z"/>')
        for b in gadgets.get('bars', []):
            a = b.get('at')
            if a and inb(a[0], a[2]): g.append(f'<rect x="{X(a[0])-5}" y="{Z(a[2])-1.6}" width="10" height="3.2" rx="1.6" fill="#ff7ad9"/>')
        g.append('</g>')
        for r in gadgets.get('ropeList', []):
            if inb(r['x'], r['z'], 3): g.append(f'<circle cx="{X(r["x"])}" cy="{Z(r["z"])}" r="{3.4*S:.0f}" fill="none" stroke="#c79bff" stroke-width="1.6" stroke-dasharray="2 5" opacity=".8"/><text x="{X(r["x"])}" y="{Z(r["z"])+4}" font-size="11" text-anchor="middle" fill="#c79bff">ロープ</text>')
        o += g
    # 縁の線（外向きの短い線）。種類ごとに 1 本の path。
    rays = scan['rays']; member = {}
    for sid, s in Smap.items():
        for m in s.get('members', []): member[(m[0], m[1], m[2])] = sid
    paths = collections.defaultdict(list); L = 0.62 if not small else 0.9
    for r in rays:
        x, y, z, k, phi, has = r[:6]
        if phi > tickmax or not inb(x, z): continue
        if has:
            sid = member.get((x, z, k)); cls = Smap[sid]['cls'] if sid in Smap else None
            if cls in (None, 'X'): continue
        else: cls = 'R'
        a = k * math.pi / 8; dx, dz = math.cos(a), math.sin(a)
        paths[cls].append(f'M{X(x)} {Z(z)}l{round(dx*L*S,1)} {round(dz*L*S,1)}')
    for cls in ['R', 'O', 'Y', 'B', 'G']:
        if paths[cls]: o.append(f'<path class="lip lip-{cls}" d="{"".join(paths[cls])}" stroke="{COL[cls]}" stroke-width="{(1.5 if cls=="R" else 2.4) if not small else (2.2 if cls=="R" else 3.4)}" stroke-linecap="round" fill="none" opacity="{.6 if cls=="R" else 1}"/>')
    # 渡る線（縁 → 着く所）：自動で渡る物と、押して上へ渡る物
    if not small:
        for cls, sel in (('G', lambda s: s['cls'] == 'G' and s['kind'] in ('level', 'crack', 'up')), ('Y', lambda s: s['cls'] == 'Y' and s['kind'] in ('up', 'level', 'crack'))):
            d = []
            for s in Smap.values():
                if not sel(s): continue
                x, z = s['lip'][0], s['lip'][2]
                if not inb(x, z): continue
                a = s['k'] * math.pi / 8; ex, ez = x + math.cos(a) * s['across'], z + math.sin(a) * s['across']
                d.append(f'M{X(x)} {Z(z)}L{X(ex)} {Z(ez)}')
            if d: o.append(f'<path class="hop hop-{cls}" d="{"".join(d)}" stroke="{COL[cls]}" stroke-width="1.3" fill="none" opacity=".85"{" stroke-dasharray=\"3 3\"" if cls=="Y" else ""}/>')
    # つながる区間
    if chains and not small:
        for i, c in enumerate(chains):
            pts = [p for p in c['pts'] if inb(p[0], p[1], 6)]
            if len(pts) < 2: continue
            o.append('<path class="chain" d="M' + 'L'.join(f'{X(p[0])} {Z(p[1])}' for p in pts) + '" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none" opacity=".28"/>')
            p = pts[0]; o.append(f'<g class="chain"><circle cx="{X(p[0])}" cy="{Z(p[1])}" r="9" fill="#fff"/><text x="{X(p[0])}" y="{Z(p[1])+4}" font-size="12" font-weight="700" text-anchor="middle" fill="#0c111d">{c["no"]}</text></g>')
    # 実プレイの落下
    if falls and not small:
        for f in falls:
            if not inb(f['x'], f['z']): continue
            r = 4 + 3.2 * math.sqrt(f['n'])
            o.append(f'<g class="fall"><circle cx="{X(f["x"])}" cy="{Z(f["z"])}" r="{r:.1f}" fill="none" stroke="#ff5470" stroke-width="2"/><text x="{X(f["x"])}" y="{Z(f["z"])+4}" font-size="11" font-weight="700" text-anchor="middle" fill="#ff9fb0">{f["n"]}</text></g>')
    # 名前
    if labels and gadgets:
        for a in gadgets.get('areas', []):
            if a['n'] < 12 or a['name'] in skip or not inb(a['x'], a['z']): continue
            o.append(f'<text x="{X(a["x"])}" y="{Z(a["z"])}" font-size="{13 if not small else 24}" text-anchor="middle" fill="#e9e4d6" stroke="#0c111d" stroke-width="3" paint-order="stroke" opacity=".92">{esc(a["name"])}</text>')
    if frames:
        for i, (fx0, fx1, label) in enumerate(frames):
            o.append(f'<rect x="{X(fx0)}" y="3" width="{(fx1-fx0)*S}" height="{H-6:.0f}" fill="none" stroke="#f2b35d" stroke-width="3" stroke-dasharray="10 8" opacity=".8"/><text x="{X((fx0+fx1)/2)}" y="{H-12:.0f}" font-size="26" font-weight="700" text-anchor="middle" fill="#f2b35d">{esc(label)}</text>')
    # 北・縮尺
    if not small:
        o.append(f'<g font-size="11" fill="#aab1c5"><path d="M{W-24} 30l6-16 6 16-6-4z" fill="#aab1c5"/><text x="{W-18}" y="44" text-anchor="middle">北</text><path d="M14 {H-14}h100" stroke="#aab1c5" stroke-width="2"/><text x="64" y="{H-20}" text-anchor="middle">10 m</text></g>')
    o.append('</svg>')
    return ''.join(o)
