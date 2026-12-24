# ページ（index.html）を作る。 python3 stats.py && python3 report.py
import json, math, html, collections, os, re
from classify import load, table, W, gadget
import figs, arcfig

ST = json.load(open('stats.json'))
esc = html.escape
def pct(a, b): return 0 if not b else round(a / b * 100)
def pct1(a, b): return 0 if not b else round(a / b * 1000) / 10

BOX = {'town': {'all': (-72, -37, 64, 27), 'parts': [('西', (-71.5, -37, -23.5, 27)), ('中央', (-27.5, -37, 20.5, 27)), ('東', (16.5, -37, 64.5, 27))]},
       'temple': {'all': (-61, -31, 59, 31), 'parts': [('西', (-61, -31, -19, 31)), ('中央', (-21, -31, 21, 31)), ('東', (17, -31, 59, 31))]}}
TEMPLE_LABELS = [('西僧房', -44, -18), ('講堂', 0, -21), ('金堂', 0, 0), ('中門', 0, 15.5), ('五重塔', 30, 0), ('東僧房', 48, 9), ('鐘楼', -26, 5.5), ('鳥居の列', 28.5, -21), ('経蔵', -50.5, 14), ('弁天堂', -32, 18), ('登廊', 42, -5), ('奥の院', 50.5, -25.5), ('回廊', 19.5, 12), ('回廊', -19.5, -12)]
MAPNAME = {'town': '旧市街', 'temple': 'お寺'}
TOWN_AREAS = None

def near_label(n, x, z, gad):
    L = TEMPLE_LABELS if n == 'temple' else [(a['name'], a['x'], a['z']) for a in gad['areas'] if a['n'] >= 12 and a['name'] not in ('建物の中', '下の通路')]
    return min(L, key=lambda a: math.hypot(a[1] - x, a[2] - z))[0]

maps = {}
for n in ('town', 'temple'):
    scan, sim, S = load(n); table(S)
    gad = json.load(open(f'gadgets-{n}.json'))
    if n == 'temple': gad['areas'] = [{'name': a, 'n': 99, 'x': x, 'z': z, 'y': 0} for a, x, z in TEMPLE_LABELS]
    chains = (ST[n].get('chain') or {}).get('chains', [])[:10]
    falls = ST['falls']['hot'][:12] if n == 'town' else None
    full = BOX[n]['all']; frames = [(b[0], b[2], lab) for lab, b in BOX[n]['parts']]
    svgs = {'all': figs.draw(scan, S, full, gadgets=gad, small=True, title=f'{MAPNAME[n]} 全体', frames=frames)}
    for lab, b in BOX[n]['parts']:
        svgs[lab] = figs.draw(scan, S, b, gadgets=gad, chains=chains, falls=falls, title=f'{MAPNAME[n]} {lab}')
    band = lambda y: 0 if y < 2 else 1 if y < 7 else 2
    bands = collections.Counter((band(s['lip'][1]), s['cls']) for s in S.values() if s['cls'] != 'X')
    maps[n] = {'svgs': svgs, 'S': S, 'chains': chains, 'gad': gad, 'bands': bands}

T, P = ST['town'], ST['temple']
import collections as _c
def _trick_saved():
    L, F = ('cross', 'level', 'lower', 'up'), ('deep', 'void'); tot = 0
    for n_ in ('town', 'temple'):
        sim_, tr_ = json.load(open(f'sim-{n_}.json'))['sites'], json.load(open(f'trick-{n_}.json'))['sites']
        for sid, row in tr_.items():
            for m in ('lip', 'e1'):
                a, b = (sim_.get(sid) or {}).get(m), row.get(m)
                if isinstance(a, dict) and isinstance(b, dict) and a.get('why') in F and b.get('why') in L: tot += 1
    return tot
TRICK_SAVED = _trick_saved()   # 決め技なしでは深く落ちた・町の外へ出た走りのうち、決め技ありで床に着いた数（設計書 4.12）
REMEASURE = "跳び移りの数字の違いは小さく、このページの数字では多くが 1〜3・いちばん大きい物で 5 です（お寺の「走るだけで渡る」178 → 179 か所・「走るだけで降りる」237 → 239 か所、旧市街の下の床の表 304 → 309 か所など）。決めた 5 つの根拠は変わりません。<b>大きく変わったのは「押さない人の模型」だけです。</b>最初に出した「お寺では止まっている時間が 26% → 21% に減る」は、測っている途中から追手が 1 体出ていたための数字でした。追手のいない状態で測り直すと 39% → 37% で、ほとんど変わりません。この点は取り下げます。"   # 測り直しで、最初に出した数字から何が変わったか（手で書く。設計書の冒頭の表と同じ中身）
ZERO = {'n': 0, 'land': 0, 'cross': 0, 'lower': 0, 'deep': 0, 'void': 0, 'stay': 0, 'gadget': 0}
def b(R, kind, m): return R[kind].get(m) or ZERO
def cl(R, k): return R['cls'].get(k, 0)
def med(R, key, grp='time'):
    v = (R.get(grp) or {}).get(key); return v or {'median': 0, 'n': 0}

def cards(n, R):
    out = []
    for k, lab in (('G', '走るだけで渡る'), ('B', '走るだけで降りる'), ('Y', '押して渡る・降りる'), ('O', '届かない')):
        out.append(f'<div class="card c-{k}"><span class="num">{cl(R, k)}</span><span class="lab">{lab}</span></div>')
    out.append(f'<div class="card c-R"><span class="num">{pct(R["raysVoid"], R["rays"])}<small>%</small></span><span class="lab">何も無い縁</span></div>')
    return f'<h3>{MAPNAME[n]}</h3><div class="cards">{"".join(out)}</div><p class="note">数えた場所 {R["counted"]}（踏み切りの縁およそ 1 m 幅と、着く床の組）。右端は、縁から外へ向く線 {R["rays"]:,} 本のうち、届く床が無い割合。</p>'

def row(label, cells): return '<tr><th>' + label + '</th>' + ''.join(f'<td>{c}</td>' for c in cells) + '</tr>'
def bar(a, n, cls='', note='', noteBad=False): return f'<span class="bar {cls}"><i style="width:{pct(a, n)}%"></i></span><span class="v">{a}<small>/{n}</small></span>' + (f'<small class="sub{" bad" if noteBad else ""}">{note}</small>' if note else '')
def bad(v): return f'<span class="{"bad" if v else "zero"}">{v}</span>'
def two(head, rows, n1='', n2=''):
    return '<table class="t two"><thead><tr><th>{}</th><th>旧市街{}</th><th>お寺{}</th></tr></thead><tbody>{}</tbody></table>'.format(head, n1, n2, ''.join(rows))

def level_table():
    rows = []
    for lab, m in (('今の自動の跳び', 'auto'), ('手で縁から跳ぶ', 'lip'), ('案：走るだけ', 'r0'), ('案：ジャスト', 'j12'), ('参考：7.5 m/s で<br>ふつうに跳ぶ', 'fast')):
        cells = []
        for R in (T, P):
            x = b(R, 'level', m); f = x['deep'] + x['void']; cells.append(bar(x['land'], x['n'], 'g', f'下の段へ {x["lower"]}・深い落下 {f}', bool(f)))
        rows.append(row(lab, cells))
    return two('渡れた数', rows, f'（{T["level"]["n"]}）', f'（{P["level"]["n"]}）')

def down_table():
    rows = []
    for lab, m in (('手で縁から跳ぶ', 'lip'), ('着く所を決めて跳ぶ', 'plan')):
        cells = []
        for R, far in ((T, '町の外'), (P, '9 m 以上')):
            x = b(R, 'down', m); f = x['deep'] + x['void']; cells.append(bar(x['land'] + x['lower'] + x['gadget'], x['n'], 'b', f'深い落下 {x["deep"]}・{far} {x["void"]}', bool(f)))
        rows.append(row(lab, cells))
    return two('着いた数', rows, f'（{T["down"]["n"]}）', f'（{P["down"]["n"]}）')

def angle_table():
    rows = []
    for lab, k in (('15° ずれて入る', '15'), ('30° ずれて入る', '30')):
        for who, key, cls in (('今の自動', 'now', ''), ('案', 'new', 'g')):
            rows.append(row(f'{lab}<small class="sub">{who}</small>', [bar(R['angle'][key + k]['land'], R['angle'][key + k]['n'], cls) for R in (T, P)]))
    return two('渡れた数', rows)

def falls_table():
    rows = []
    for lab, key in (('今の自動（12/22）を<br>全員に入れた場合', 'now'), ('案：走るだけ', 'new')):
        rows.append(row(lab, [f'<span class="v">{bad(len(R[key + "Falls"]))}<small> / {R[key + "Runs"]:,}</small></span>' for R in (T, P)]))
    return two('深く落ちた回数', rows)

def band_table():
    rows = []
    for i, lab in enumerate(('地面〜2 m', '2〜7 m', '7 m より上')):
        cells = []
        for n in ('town', 'temple'):
            c = maps[n]['bands']; auto = c[(i, 'G')] + c[(i, 'B')]; press = c[(i, 'Y')] + c[(i, 'O')]
            cells.append(bar(auto, auto + press, 'g', f'押す・届かない {press}'))
        rows.append(row(lab, cells))
    return two('走るだけで行ける数', rows)

def area_at(n, x, y, z):
    if n == 'temple': return near_label(n, x, z, maps[n]['gad'])
    best, bd = None, 5.0
    for s in maps[n]['S'].values():
        a = (s.get('sim') or {}).get('area')
        if not a or a == 'その他': continue
        d = math.hypot(s['lip'][0] - x, s['lip'][2] - z) + abs(s['lip'][1] - y)
        if d < bd: bd, best = d, a
    if best: return best
    return ('西' if x < -25 else '中央' if x < 18 else '東') + '側'

def chain_table(n):
    ch = maps[n]['chains']
    if not ch: return '<p class="note">3 回以上続く区間は見つかりませんでした。</p>'
    rows = []
    for c in ch:
        f, t = c['from'], c['to']; a, z = area_at(n, *f), area_at(n, *t)
        where = a if a == z else f'{a} → {z}'
        hh = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')
        rows.append(f'<tr><td class="no"><b>{c["no"]}</b></td><td>{esc(where)}<small>（{f[0]:.0f}, {f[2]:.0f}）高さ {hh(f[1])} m →（{t[0]:.0f}, {t[2]:.0f}）高さ {hh(t[1])} m</small></td><td class="r">{c["jumps"]} 回<small>{c["sec"]:.0f} 秒・{c["m"]:.0f} m</small></td></tr>')
    return '<table class="t list"><thead><tr><th>№</th><th>起点 → 終点（地図の x, z）</th><th class="r">続けて跳ぶ</th></tr></thead><tbody>' + ''.join(rows) + '</tbody></table>'

CAT = {'A': '同じ高さの床がまっすぐ先にあった', 'B': '下の床がまっすぐ先にあった', 'C': '30° 以内に同じ高さの床があった', 'C2': '30° 以内に下の床があった', 'D': '何も無い縁から跳んだ', 'F': '届かない床しか無かった', 'E': '判定できない'}
def falls_block():
    F = ST['falls']; rows = []
    for key in ('D', 'F', 'B', 'A', 'C', 'C2', 'E'):
        rows.append(row(CAT[key], [bar(F[g]['cat'].get(key, 0), F[g]['n'], 'r' if key in ('D', 'F') else 'g' if key != 'E' else '') for g in ('easy', 'normal')]))
    t1 = '<table class="t two"><thead><tr><th>落ちた跳びの、踏み切った先</th><th>イージー（{}）</th><th>ノーマル（{}）</th></tr></thead><tbody>{}</tbody></table>'.format(F['easy']['n'], F['normal']['n'], ''.join(rows))
    hot = []
    for h in F['hot'][:8]:
        c = h['cat']; void = c.get('D', 0) + c.get('F', 0); floor = sum(v for k, v in c.items() if k in ('A', 'B', 'C', 'C2'))
        name = h['area'] if h['area'] and h['area'] != 'その他' else area_at('town', h['x'], h['y'], h['z'])
        hot.append(f'<tr><td>{esc(name)}<small>（{h["x"]:.0f}, {h["z"]:.0f}）高さ {h["y"]} m</small></td><td class="r">{h["n"]} 回<small>先に床なし {void}・あり {floor}</small></td></tr>')
    t2 = '<table class="t list"><thead><tr><th>踏み切った所（3 m のます）</th><th class="r">落下</th></tr></thead><tbody>' + ''.join(hot) + '</tbody></table>'
    return t1, t2

JC = [('A1', '同じ高さの隙間を渡る', 'g'), ('B1', '下の床へ降りる（3 m まで）', 'b'), ('C1', '30° 以内に同じ高さの床', 'g'), ('C2', '30° 以内に下の床', 'b'), ('A2', '上の床へ渡る', 'y'), ('B2', '3 m より深く降りる', 'y'), ('M2', '段差の前（登り）', ''), ('M1', '床の途中（ただ跳ぶ）', ''), ('D', '何も無い縁から', 'r'), ('F', '届かない床へ', 'r'), ('E', '判定できない', '')]
def jumps_block():
    J = ST['jumps']; rows = []
    for key, lab, cls in JC:
        rows.append(row(lab, [bar(J[g]['cat'].get(key, 0), J[g]['n'], cls) for g in ('easy', 'normal')]))
    auto = {g: sum(J[g]['cat'].get(k, 0) for k in ('A1', 'B1', 'C1', 'C2')) for g in ('easy', 'normal')}
    return '<table class="t two"><thead><tr><th>地面からのジャンプ</th><th>イージー（{}）</th><th>ノーマル（{}）</th></tr></thead><tbody>{}</tbody></table>'.format(J['easy']['n'], J['normal']['n'], ''.join(rows)), auto

def walk_table():
    rows = []
    for lab in T.get('walk', {}):
        cells = []
        for R in (T, P):
            w = R.get('walk', {}).get(lab)
            cells.append(f'<span class="v">{w["autoPerMin"]}<small> 回／分</small></span><small class="sub">止まる {w["stopped"]}%・落下 {w["falls"]}</small>' if w else '–')
        rows.append(row(esc(lab).replace('（', '<small class="sub">（').replace('）', '）</small>') if '（' in lab else esc(lab), cells))
    return two('自動で跳んだ回数', rows)

FILE = {'all': 'all', '西': 'west', '中央': 'mid', '東': 'east'}
os.makedirs('pub/maps', exist_ok=True)
def mapimg(n, key, alt):
    m = maps[n]; name = f'maps/{n}-{FILE[key]}.svg'; open('pub/' + name, 'w').write(m['svgs'][key])
    w, h = re.search(r'viewBox="0 0 (\d+) (\d+)"', m['svgs'][key]).groups()
    return f'<img class="mapimg" src="{name}" width="{w}" height="{h}" alt="{alt}" loading="lazy">'
def mapsec(n):
    out = [f'<figure class="map"><div class="mapbox">{mapimg(n, "all", MAPNAME[n] + " 全体の地図")}</div><figcaption>{MAPNAME[n]} 全体。点線の枠が、下の 3 枚。</figcaption></figure>']
    for lab, _ in BOX[n]['parts']:
        out.append(f'<figure class="map"><div class="mapbar"><b>{MAPNAME[n]}・{lab}</b><button type="button" class="zoom" aria-pressed="false">大きくする</button></div><div class="mapbox">{mapimg(n, lab, MAPNAME[n] + "・" + lab + "の地図。縁の仕分けを色の線で描いている")}</div></figure>')
    return ''.join(out)

# ---- 文に入れる数字
lv = {k: (b(T, 'level', k), b(P, 'level', k)) for k in ('auto', 'r0', 'lip', 'j12')}
dl_t, dp_t = b(T, 'down', 'lip'), b(T, 'down', 'plan'); dl_p, dp_p = b(P, 'down', 'lip'), b(P, 'down', 'plan')
tj, pj = med(T, 'r0-j12'), med(P, 'r0-j12'); ta, pa = med(T, 'q0-r0'), med(P, 'q0-r0'); taj = med(T, 'q0-j12')
tdn, pdn = med(T, 'q0-r0', 'timeDown'), med(P, 'q0-r0', 'timeDown')
F = ST['falls']; J = ST['jumps']
nofloor = {g: pct(F[g]['cat'].get('D', 0) + F[g]['cat'].get('F', 0), F[g]['n']) for g in ('easy', 'normal')}
jt, jauto = jumps_block(); ft1, ft2 = falls_block()
newfalls = len(T['newFalls']) + len(P['newFalls']); newruns = T['newRuns'] + P['newRuns']
nowfalls = len(T['nowFalls']) + len(P['nowFalls'])
rope_alt = T['gadgets']['alt'].get('gadget:rope', 0) + P['gadgets']['alt'].get('gadget:rope', 0)
arc, arcinfo = arcfig.arc_svg()
ch_t = (T.get('chain') or {}).get('fan30', {}); ch_p = (P.get('chain') or {}).get('fan30', {})
best_t = (maps['town']['chains'] or [{}])[0]; best_p = (maps['temple']['chains'] or [{}])[0]
Z = {n: ST[n].get('zombie') for n in ('town', 'temple')}
OFFK, NOWK, NEWK = '切', '今（12/22 の決まりを全員に）', '案：30°まで寄せる'
def wk(R, k): return (R.get('walk') or {}).get(k) or {'autoPerMin': 0, 'stopped': 0, 'falls': 0}

CSS = r'''
:root{--bg:#0f1524;--panel:#171f33;--line:#2a3550;--ink:#ece7d9;--dim:#a6aec4;--dawn:#f2b35d;--G:#35d39a;--B:#4aa3ff;--Y:#ffd35a;--O:#ff8a3d;--R:#d0607a;
 --disp:"Shippori Mincho B1","Hiragino Mincho ProN","Yu Mincho",serif;--body:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic UI",system-ui,sans-serif;color-scheme:dark}
/* 夜の屋上の地図帳：紺の地に、仕分けの 5 色だけを光らせる。1 段組み・地図は枠いっぱい。 */
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.75 var(--body);font-feature-settings:"palt"}
main{max-width:720px;margin:0 auto;padding:28px 16px 64px}
h1,h2{font-family:var(--disp);font-weight:800;text-wrap:balance;line-height:1.3;margin:0}
h1{font-size:30px;letter-spacing:.02em}h2{font-size:21px;margin:44px 0 12px;padding-top:18px;border-top:1px solid var(--line)}
h3{font-size:16px;margin:26px 0 8px;color:var(--dawn)}
p{margin:10px 0}small{color:var(--dim);font-size:.82em}b{font-weight:700}figure{margin:16px 0 0}
.eyebrow{color:var(--dawn);font-size:13px;letter-spacing:.12em;margin:0 0 6px}
.lead{color:var(--dim);margin:10px 0 0}.note,figcaption{color:var(--dim);font-size:13px;line-height:1.65}figcaption{margin-top:6px}
.c-G{--c:var(--G)}.c-B{--c:var(--B)}.c-Y{--c:var(--Y)}.c-O{--c:var(--O)}.c-R{--c:var(--R)}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
'''
CSS_KEY = r'''
ol.key{margin:14px 0 0;padding:0;list-style:none;display:grid;gap:10px}
ol.key li{background:var(--panel);border:1px solid var(--line);border-left:3px solid var(--dawn);border-radius:6px;padding:12px 14px}
ol.key b.n{font-family:var(--disp);color:var(--dawn);font-size:19px;margin-right:6px}
figure.arc svg{display:block;width:100%;max-width:560px;height:auto;border:1px solid var(--line);border-radius:6px}
'''
CSS_NUM = r'''
.cards{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:8px 0 6px}
.card{background:var(--panel);border:1px solid var(--line);border-top:3px solid var(--c);border-radius:6px;padding:9px 6px 8px;text-align:center;display:flex;flex-direction:column;gap:2px;min-width:0}
.card .num{font:800 24px/1.1 var(--disp);font-variant-numeric:tabular-nums;color:var(--c)}.card .num small{font-size:13px;color:var(--c)}
.card .lab{font-size:11px;line-height:1.35;color:var(--dim)}
@media(max-width:520px){.cards{grid-template-columns:repeat(6,1fr)}.card{grid-column:span 2}.card:nth-child(-n+2){grid-column:span 3}}
table.t{width:100%;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums;margin:10px 0}
.t th,.t td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
.t thead th{color:var(--dim);font-weight:600;font-size:12px;white-space:nowrap}
.t tbody th{font-weight:600;line-height:1.4}.t.two tbody th{width:38%}.t.two td{width:31%;white-space:nowrap}
.t td.r,.t th.r{text-align:right;white-space:nowrap}.t td.no{width:34px}.t td.no b{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#fff;color:#0f1524;font-size:12px}
.t.list td small,.t small.sub{display:block;font-weight:400;line-height:1.45}
.bar{display:inline-block;width:38px;height:7px;background:#263049;border-radius:4px;vertical-align:middle;margin-right:6px;overflow:hidden}
.bar i{display:block;height:100%;background:var(--dim)}.bar.g i{background:var(--G)}.bar.b i{background:var(--B)}.bar.y i{background:var(--Y)}.bar.r i{background:var(--R)}
.v{white-space:nowrap}.bad{color:var(--R);font-weight:700}small.bad{font-weight:600}.zero{color:var(--dim)}
'''
CSS_MAP = r'''
.legend{position:sticky;top:0;z-index:5;background:#0f1524f2;border-bottom:1px solid var(--line);margin:0 -16px;padding:8px 16px;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.legend::-webkit-scrollbar{display:none}
.legend label{flex:none;display:inline-flex;align-items:center;gap:6px;font-size:12.5px;padding:5px 10px;border:1px solid var(--line);border-radius:999px;background:var(--panel);cursor:pointer;user-select:none;white-space:nowrap}
.legend input{position:absolute;opacity:0;pointer-events:none}.legend i{width:14px;height:4px;border-radius:2px;background:var(--c)}
.legend label:has(input:not(:checked)){opacity:.4;text-decoration:line-through}.legend label:has(input:focus-visible){outline:2px solid var(--dawn);outline-offset:2px}
main:not(.live) .legend label{cursor:default}
figure.map{margin:14px 0 0}.mapbox{overflow:auto;border:1px solid var(--line);border-radius:6px;background:#0c111d;-webkit-overflow-scrolling:touch;max-height:86vh}
.mapbox svg,.mapbox img{display:block;width:100%;height:auto}.mapbox.big svg,.mapbox.big img{width:230%;max-width:none}
.mapbar{display:flex;justify-content:space-between;align-items:center;margin:0 0 6px}
button.zoom{font:inherit;font-size:12.5px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:5px 12px;cursor:pointer}
button.zoom:focus-visible{outline:2px solid var(--dawn);outline-offset:2px}button.zoom[aria-pressed=true]{border-color:var(--dawn);color:var(--dawn)}
.marks{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12.5px;color:var(--dim);margin:8px 0 0}.marks span{display:inline-flex;align-items:center;gap:6px}
.marks i{display:inline-block}
.hide-G .lip-G,.hide-G .hop-G,.hide-B .lip-B,.hide-Y .lip-Y,.hide-Y .hop-Y,.hide-O .lip-O,.hide-R .lip-R{display:none}
'''
CSS_END = r'''
ul.spec{margin:8px 0;padding-left:1.2em}ul.spec li{margin:7px 0}
.ask{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:4px 14px;margin:10px 0}
.ask h3{margin:12px 0 4px}.ask p{margin:4px 0 12px}
code{font:13px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:#1d2740;padding:1px 5px;border-radius:4px}
'''

SHORT = {'G': '走るだけで渡る', 'B': '走るだけで降りる', 'Y': '押す', 'O': '届かない', 'R': '何も無い'}
legend = ''.join(f'<label class="c-{k}"><input type="checkbox" checked data-k="{k}"><i></i>{SHORT[k]}</label>' for k in 'GBYOR')
marks = ('<div class="marks"><span><i style="width:22px;height:0;border-top:2px dashed #c79bff"></i>ジップ</span><span><i style="width:9px;height:9px;background:#c79bff;transform:rotate(45deg)"></i>フック</span>'
         '<span><i style="width:12px;height:4px;border-radius:2px;background:#ff7ad9"></i>鉄棒</span><span><i style="width:12px;height:5px;background:#d9b38c"></i>はしご</span>'
         '<span><i style="width:14px;height:14px;border-radius:50%;border:1.6px dashed #c79bff"></i>ロープをつかむ範囲</span>'
         '<span><i style="width:16px;height:16px;border-radius:50%;background:#fff"></i>続く区間の起点</span><span><i style="width:14px;height:14px;border-radius:50%;border:2px solid #ff5470"></i>実プレイの落下（回数）</span></div>')

zline = ''
if Z['town'] and Z['temple']:
    zline = f'<li><b>追手も渡れるか。</b>走るだけで渡る・降りる所のうち、追手が大回り（20 m 超）になるのは 旧市街 {Z["town"]["far20"]}/{Z["town"]["n"]}・お寺 {Z["temple"]["far20"]}/{Z["temple"]["n"]} か所。既定にする前に <code>tools/zombie-gaps.cjs</code> で確かめ直す所です。</li>'

H = f'''<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>跳び移りの仕分け図</title>
<meta name="claude:search" content="空中回廊（ゾンビから逃げるパルクールゲーム）の旧市街とお寺の地図に、屋根の縁を色分けした図と一覧。走るだけで渡れる縁、押して渡る縁、届かない縁、何も無い縁を、実際にゲームを走らせて測った数と一緒に見られる。色の札をタップして色を絞り、地図を大きくして読む。跳び移りの自動化と、縁の手前で押す決め技の設計、演出の案、決まったことをまとめた、紺色の夜の地図帳ふうの報告ページ。">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@800&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body><main>
<p class="eyebrow">空中回廊 ｜ 2026-12-24 実ゲームで測定</p>
<h1>跳び移りの仕分け図</h1>
<p class="lead">旧市街とお寺の縁を全部たどり、同じ所を「押さない・今の自動・手で押す・案」で走らせて分けました。ゲーム本体はまだ変えていません。決めること 5 つは 12/24 に決まりました（下の「決まったこと」）。数字は 12/24 の夕方に測り直した物です（下の「測り方」）。</p>

<style>{CSS_KEY}</style>
<ol class="key">
<li><b class="n">1</b>案は成り立ちます。効くのは<b>着く所を先に決めて跳ぶ</b>こと。ふつうのジャンプは 4.3 m 飛ぶので、狭い屋根を跳び越えます。今の自動が渡れるのは、同じ高さの隙間の 旧市街 {lv['auto'][0]['land']}/{lv['auto'][0]['n']}・お寺 {lv['auto'][1]['land']}/{lv['auto'][1]['n']}。着く所を決めると {lv['r0'][0]['land']}/{lv['r0'][0]['n']}・{lv['r0'][1]['land']}/{lv['r0'][1]['n']}。</li>
<li><b class="n">2</b>手で縁から下の床へ跳ぶと、旧市街は {pct(dl_t['deep'] + dl_t['void'], dl_t['n'])}% が「町の外」か「3 m より深い落下」。着く所を決めると {pct1(dp_t['deep'] + dp_t['void'], dp_t['n'])}%。</li>
<li><b class="n">3</b>縁の手前で押す跳び（試作の「ジャスト」。本番は決め技）は、走るだけの跳びより 1 回 {tj['median']:.2f} 秒速い（旧市街 {tj['n']} か所の中央値。お寺 {pj['median']:.2f} 秒）。5 回続けば約 {tj['median'] * 5:.1f} 秒。</li>
<li><b class="n">4</b>実プレイの落下の {nofloor['easy']}%（イージー）は、先に床が無いか、届かない縁からの跳びでした。自動の跳びでは防げません。「押しても町の外へ落ちない」の守備範囲です。</li>
</ol>

<figure class="arc">{arc}<figcaption>横から見た図（エンジンの数字のまま：走り 6.0 m/s・ジャンプ 7.2 m/s）。走るだけ＝着く点へ、速さを落とさず低く跳ぶ。ジャスト（決め技の試作）＝手前で押して 7.5 m/s。</figcaption></figure>

<style>{CSS_NUM}</style>
<h2>数字</h2>
{cards('town', T)}
{cards('temple', P)}

<h3>同じ高さの隙間を、まっすぐ走って渡れるか</h3>
{level_table()}
<p class="note">「深い落下」は、3.2 m より深く落ちた・町の外へ落ちた数。残りは、縁で止まる・仕掛けに届くなど。7.5 m/s でふつうに跳ぶと跳び越えが増えるので、ジャストは速さだけ足さず、着く点に合わせて弧を低くします。ジャストの試作は簡易版なので、深い落下が残っています（本番は、走るだけの跳びと同じ確かめを通します）。</p>

<h3>下の床へ跳ぶとき</h3>
{down_table()}

<h3>斜めから入ったとき（同じ高さの隙間）</h3>
{angle_table()}
<p class="note">案は、進む向きの左右 30° まで探して、近い床へ向きを寄せます（イージーの「押しても落ちない」と同じ角度）。</p>

<h3>勝手に跳んで、深く落ちないか</h3>
{falls_table()}
<p class="note">全部の場所 × 5 つの入り方（まっすぐ・±15°・±30°）と、何も無い縁。踏み切った所から 3.2 m より深く落ちたら数えました。</p>

<h3>高さ別：どこが「押す」所か</h3>
{band_table()}
<p class="note">お寺の高い所は、ほとんどが押して渡る所のままです（高台は技術が要る、の線は残ります）。</p>

<style>{CSS_MAP}</style>
<h2>地図</h2>
<p>縁から外へ向く短い線が、その縁の仕分けです。下の色の札をタップすると、その色を消せます（札は横に送れます）。</p>
<div class="legend" id="legend">{legend}</div>
{marks}
<h3>旧市街</h3>
{mapsec('town')}
<h3>お寺</h3>
{mapsec('temple')}

<h2>前を押すだけで続く区間</h2>
<p>案の自動で、前だけ押して走らせ、3 回以上続けて跳べた区間です（旧市街 {ch_t.get('ge3', 0)}/{ch_t.get('starts', 0)}・お寺 {ch_p.get('ge3', 0)}/{ch_p.get('starts', 0)} の起点）。地図の白い丸の番号と同じ。決め技を続けて決めるリズム区間の候補です。</p>
<h3>旧市街</h3>
{chain_table('town')}
<h3>お寺</h3>
{chain_table('temple')}

<h2>実プレイ（Y8、12/19〜23）で見ると</h2>
<p>イージーとノーマルの落下 {F['total']} 回を、踏み切った位置と飛んだ向きから地図に当てました。</p>
{ft1}
<h3>よく落ちている所（旧市街）</h3>
{ft2}
<h3>地面からのジャンプは、何のためだったか</h3>
{jt}
<p class="note">上の 4 行（イージー {pct(jauto['easy'], J['easy']['n'])}%・ノーマル {pct(jauto['normal'], J['normal']['n'])}%）は、案なら押さなくても済む跳びです。縁へ向かう跳びの {pct(J['lipDist']['le03'], J['lipDist']['n'])}% は、縁の 0.3 m 以内で押されていました（縁のブレーキで止まってから押すため）。</p>

<style>{CSS_END}</style>
<h2>作りの要点</h2>
<ul class="spec">
<li><b>着く所を先に決める。</b>縁の先の床を探し、着く点（床の縁から 0.35〜1 m 中）を決めて、そこに着く弧で踏み切る。</li>
<li><b>走るだけの跳び。</b>全操作・全難易度。同じ高さ（上 0.6 m まで）と、下 3 m までの床。左右 30° まで探す。速さは走りのまま（6.0 m/s）で、弧を低くして合わせる。</li>
<li><b>自動では跳ばない所。</b>着く所の奥行きが 0.9 m 未満・上の床・3 m より深い所・遠い所。押せば今までどおり跳ぶ。</li>
<li><b>追手も跳べる幅まで。</b>走るだけで渡るのは、同じ高さなら 3.8 m まで（追手に跳ばせている幅と同じ物差し）。それより広い隙間は、押してぎりぎりで渡る所のまま。追手は来ないので、腕のごほうびが残ります。</li>
<li><b>縁の手前で押すと決め技。</b>走っていて、縁の手前（0.38 秒以内・約 2.3 m）で押す。7.5 m/s まで・技の間は噛まれない。届く隙間は増やさず、走るだけの跳びより奥へ着く（1 回転できる距離）。乗り越えの技と同じ上限・同じスイッチ。技は 4 つ（低い前宙・飛び込み前転・プレシジョン・前宙で降りる）で、12/24 の夜に、試す URL（<code>?gapTrick=1</code>）で押すと出る所までゲームに入りました。自動が先に跳んだ直後（0.2 秒以内）に押しても決め技に切り替わる形と、スマホのジャンプボタンの光も、同じ夜に入っています。この図の「ジャスト」は、その前に速さだけ足して測った試作です。</li>
<li><b>入った決め技を、同じ場所で走らせました。</b>手で縁の近くから押す 2 通りを、技あり・なしで全部の場所で比べると、技ありは 0.15〜0.17 秒速く、技のせいで深く落ちた所は 0 でした（技なしでは落ちた {TRICK_SAVED} 本が、着けるようになりました）。</li>
<li><b>仕掛けの前では跳ばない。</b>鉄棒・ジップ・はしご・取っ手・ロープが道の上にあれば、走るだけの跳びも決め技も出さない。入れないと、押さない人がロープに勝手に乗ります（試作で {rope_alt} 回 → 0 回）。</li>
<li><b>途中に梁がある道は跳ばない。</b>エンジンは空中でも前の縁をつかんで登るので、着く床の上を梁がまたぐ所（旧市街・西の塔の中段）で、登った先から 9〜12 m 落ちました。この決まりで 0 回に。</li>
<li><b>降りたい時。</b>走っていれば渡る・降りる。止まって押せば、その場の小さい跳び。操作は足さない。</li>
<li><b>合格の線。</b>走るだけの跳びで「3.2 m より深く落ちる・町の外」が 0。試作は {newruns:,} 回で {newfalls} 回（今の自動を全員に入れると {nowfalls} 回）。</li>
{zline}
</ul>

<h2>演出</h2>
<ul class="spec">
<li><b>跳ぶ前。</b>行き先が決まったら、着く床の縁を細く光らせる（イージーの「道が光る」と同じ見た目）。どこへ跳ぶかが先に分かる。</li>
<li><b>決め技の合図。</b>押せる間（縁まで 0.38 秒）だけ、踏み切る縁の線を明るくする。スマホはジャンプボタンも同時に光らせる。色はかわしの橙・赤と分ける。</li>
<li><b>決まった時。</b>風を切る音＋踏み切りの音（乗り越えの技と同じ）。続けて決めると音が半音ずつ上がる。数字や「PERFECT」は出さない。</li>
<li><b>体。</b>決め技の 4 つの動き（低い前宙・飛び込み前転・プレシジョン・前宙で降りる）。別の設計で決まり、試す URL のときだけ出ます。</li>
<li><b>カメラ。</b>7.5 m/s の間だけ視野が開く（今の疾走感のカメラがそのまま効く）。新しいカメラは足さない。</li>
<li><b>走るだけの跳びは地味に。</b>ふつうのジャンプの姿勢・音のまま。差が、押す理由になる。</li>
</ul>

<h2>決まったこと（12/24）</h2>
<div class="ask"><h3>1. 走るだけの跳びは、全難易度・全操作に入れる</h3><p>速さは走りのまま（6.0 m/s）で、届く範囲も走りの速さで届く所まで。操作設定に「自動で跳び移る：切」を置く。</p></div>
<div class="ask"><h3>2. 走りの速さのまま、低く跳ぶ</h3><p>ふつうの高さでゆっくり跳ぶ形より、降りる跳びで 1 回 {tdn['median']:.2f} 秒速い。押した時（試作のジャスト）との差は {tj['median']:.2f} 秒。</p></div>
<div class="ask"><h3>3. 走るだけで降りるのは 3 m まで</h3><p>今のかんたん操作と同じ。実機で「勝手に降ろされる」と感じたら 1.1 m に下げる（その時に決める）。</p></div>
<div class="ask"><h3>4. 縁の手前で押す決め技を入れる</h3><p>乗り越えの技と同じスイッチ・同じ上限（7.5 m/s）。今は試す URL（<code>?gapTrick=1</code>）のときだけ出ます。実機で見てから既定に。</p></div>
<div class="ask"><h3>5. 「押しても町の外へ落ちない」をノーマルにも</h3><p>60 秒を越えるまで（道が光る補助と同じ線）。ノーマルの落下の {nofloor['normal']}% が、先に床が無いか届かない縁からの跳びです。</p></div>
<p class="note">まだ決めていないこと：ランキングの版（既定にする時）。着く床の縁を光らせる合図を、どの難易度で出すか。</p>

<h2>測り方と、確かめていないこと</h2>
<ul class="spec">
<li>縁の点から 16 方向へ線を引いて行き先の床を調べ、場所ごとに代表の 1 本を実ゲームの物理で走らせました（旧市街 {T['sites']:,}・お寺 {P['sites']:,} か所）。人のプレイではありません。</li>
<li>「案」は測るための試作で、ゲーム本体には入れていません。数字は実装で少し動きます。</li>
<li><b>12/24 の夕方に測り直しました。</b>最初に出した数字は、測るたびに 1% ほど結果が変わる道具で測った物でした。同じ版なら何回測っても 1 本も違わないように道具を直し、今の版（乗り越えの技が既定になった後）で全部を走らせ直しています。{REMEASURE}</li>
<li>追手のいない町で測っています。逃げ切りやすさがどう変わるかは、まだ測っていません。</li>
<li>決め技を続けると 7.5 m/s を保てて、技の間は噛まれません。ノーマルの追手（6.4 m/s）より速いので、続く区間で引き離せる反面、輪になる所を回るだけで持たないかを、入れる前に測ります。</li>
<li>押さない人の模型（でたらめに曲がる）では、跳ぶ回数は増えます（旧市街 {wk(T, NOWK)['autoPerMin']} → {wk(T, NEWK)['autoPerMin']} 回／分）。止まっている時間は、どちらのマップでもほとんど変わりません（旧市街 {wk(T, OFFK)['stopped']:.0f}% → {wk(T, NEWK)['stopped']:.0f}%・お寺 {wk(P, OFFK)['stopped']:.0f}% → {wk(P, NEWK)['stopped']:.0f}%）。この模型が止まるのは、壁と行き先の無い縁が中心だからです。</li>
<li>実プレイは Y8 の 11 月の版（PC のキーボードが約 9 割）。今の版の地図とは少し違います。</li>
<li>実機での押す間合い・気持ちよさ・酔いは、まだ見ていません。</li>
</ul>
{walk_table()}
<p class="note">上の表：前を押し続けて 0.7〜2.2 秒ごとに向きを変える模型、20 秒 × 60 回。「止まる」は動いていない時間の割合。</p>
</main>
<script>
// 地図は maps/*.svg。img のままでも読めるが、SVG の中身に差し替えると、色の札でその色の線を消せる。
const main = document.querySelector('main');
for (const img of document.querySelectorAll('img.mapimg')) {{
  img.loading = 'eager';
  fetch(img.getAttribute('src')).then(r => r.ok ? r.text() : Promise.reject(r.status)).then(text => {{
    const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    if (svg.nodeName !== 'svg') return;
    img.replaceWith(document.importNode(svg, true)); main.classList.add('live');
  }}).catch(() => {{}});
}}
document.getElementById('legend').addEventListener('change', e => {{
  const k = e.target.dataset.k; if (k) main.classList.toggle('hide-' + k, !e.target.checked);
}});
for (const button of document.querySelectorAll('button.zoom')) button.addEventListener('click', () => {{
  const box = button.closest('figure').querySelector('.mapbox'), on = box.classList.toggle('big');
  button.setAttribute('aria-pressed', on); button.textContent = on ? '戻す' : '大きくする';
  if (on) {{ box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; box.scrollTop = (box.scrollHeight - box.clientHeight) / 3; }}
}});
</script>
</body></html>'''
open('pub/index.html', 'w').write(H)
print('pub/index.html', len(H), '字', '地図', sorted(os.listdir('pub/maps')), sum(os.path.getsize('pub/maps/' + f) for f in os.listdir('pub/maps')) // 1024, 'KB')
