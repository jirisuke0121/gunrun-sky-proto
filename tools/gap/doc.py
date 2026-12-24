# 設計書（docs/GAP_LEAP_2026-12-24.md）を作る。数字は stats.json から。 python3 stats.py && python3 doc.py
import json, collections, os
HERE = os.path.dirname(os.path.abspath(__file__))
from classify import load, table, W

ST = json.load(open('stats.json'))
T, P = ST['town'], ST['temple']; F = ST['falls']; J = ST['jumps']
ZERO = {'n': 0, 'land': 0, 'cross': 0, 'lower': 0, 'deep': 0, 'void': 0, 'stay': 0, 'gadget': 0, 'other': 0}
def b(R, kind, m): return R[kind].get(m) or ZERO
def pct(a, n): return 0 if not n else round(a / n * 100)
def pct1(a, n): return 0 if not n else round(a / n * 1000) / 10
def med(R, key, grp='time'):
    v = (R.get(grp) or {}).get(key); return v or {'median': 0, 'n': 0}
def m2(key, grp='time'): return f"{med(T, key, grp)['median']:.2f} 秒（{med(T, key, grp)['n']} か所）", f"{med(P, key, grp)['median']:.2f} 秒（{med(P, key, grp)['n']} か所）"

MODES = [('none', '押さない（自動も切）'), ('auto', '今の自動（12/22 の決まり）'), ('lip', '手で縁（0.25 m 手前）から押す'), ('plan', '手で押す＋着く所を決める（ふつうの高さ）'),
         ('q0', '案 A：走るだけ・ふつうの高さの弧'), ('r0', '**案 B：走るだけ・走りの速さの弧**'), ('j12', 'ジャスト：縁の 1.2 m 手前で押す'), ('j03', 'ジャスト：縁の 0.3 m 手前で押す'), ('fast', '参考：7.5 m/s でふつうに跳ぶ')]
def kind_table(kind, title):
    out = [f'**{title}**（旧市街 {T[kind]["n"]} か所・寺 {P[kind]["n"]} か所。数字は 着いた／下の段へ／深い落下・町の外／止まる／仕掛け）', '', '| 入力 | 旧市街 | 寺 |', '|---|---|---|']
    for m, lab in MODES:
        if m not in T[kind] and m not in P[kind]: continue
        cells = []
        for R in (T, P):
            x = R[kind].get(m)
            cells.append('—' if not x else f"{x['land']}／{x['lower']}／{x['deep'] + x['void']}／{x['stay']}／{x['gadget']}")
        out.append(f'| {lab} | {cells[0]} | {cells[1]} |')
    return '\n'.join(out)

def cls_table():
    rows = ['| 仕分け | 旧市街 | 寺 | 中身 |', '|---|---|---|---|']
    names = [('G', '走るだけで渡る', '同じ高さ（±0.6 m）の床へ、案 B の自動で着いた'), ('B', '走るだけで降りる', '下の床（3 m まで）へ、案 B の自動で着いた'), ('Y', '押して渡る・降りる', '自動は縁で止まる。手で押せば着く'), ('O', '届かない', '手で押しても着かない（仕掛け・回り道の所）'), ('X', '数えない', '押さなくても歩いて進める・助走が取れない')]
    for k, n, d in names: rows.append(f'| {n} | {T["cls"].get(k, 0)} | {P["cls"].get(k, 0)} | {d} |')
    return '\n'.join(rows)
def why_table():
    keys = sorted({k for R in (T, P) for k in R['why'] if k.startswith('Y|')}, key=lambda k: -(T['why'].get(k, 0) + P['why'].get(k, 0)))
    rows = ['| 「押す」の内訳 | 旧市街 | 寺 |', '|---|---|---|']
    for k in keys: rows.append(f'| {k[2:]} | {T["why"].get(k, 0)} | {P["why"].get(k, 0)} |')
    return '\n'.join(rows)

def falls_list(R, key):
    L = R[key]
    if not L: return 'なし'
    out = []
    by = collections.defaultdict(list)
    for o in L: by[o['id']].append(o)
    for sid, items in by.items():
        o = items[0]; dec = (o.get('re') or {}).get('dec') or {}
        to = f"→ 決めた着地点 ({dec.get('tx')}, {dec.get('ty')}, {dec.get('tz')})" if dec else ''
        out.append(f"場所 {sid}（{o['kind']}）縁 ({o['lip'][0]}, {o['lip'][1]}, {o['lip'][2]})・向き k={o['k']}（{o['k'] * 22.5:.0f}°）{to}：入り方 {'・'.join(i['m'] for i in items)}、落差 {max((i.get('worst') or 0) for i in items)} m")
    return '／'.join(out)

def chain_rows(R):
    out = ['| № | 起点 (x, y, z) | 終点 (x, y, z) | 跳ぶ | 時間 | 道のり | 寄せた回数 |', '|---|---|---|---|---|---|---|']
    for c in (R.get('chain') or {}).get('chains', [])[:12]:
        f, t = c['from'], c['to']; out.append(f"| {c['no']} | ({f[0]}, {f[1]}, {f[2]}) | ({t[0]}, {t[1]}, {t[2]}) | {c['jumps']} | {c['sec']} 秒 | {c['m']:.0f} m | {c['turns']} |")
    return '\n'.join(out)
def chain_hist(R):
    c = (R.get('chain') or {}).get('fan30')
    if not c: return '—'
    return f"起点 {c['starts']}：跳んだ回数 0〜6+ の分布 {'・'.join(map(str, c['hist']))}／3 回以上 {c['ge3']}／町の外 {c['void']}／仕掛けで終わり {c['gadget']}"
def walk_rows():
    out = ['| 設定 | 旧市街：跳び／分・止まる・落下・2.5 m 以上低く終わった | 寺：同じ |', '|---|---|---|']
    for lab in T.get('walk', {}):
        cells = []
        for R in (T, P):
            w = R.get('walk', {}).get(lab); cells.append('—' if not w else f"{w['autoPerMin']}・{w['stopped']}%・{w['falls']}・{w['endedLow']}/{w['runs']}")
        out.append(f'| {lab} | {cells[0]} | {cells[1]} |')
    return '\n'.join(out)
CAT = {'A': '同じ高さの床がまっすぐ先にあった', 'B': '下の床がまっすぐ先にあった', 'C': '30° 以内に同じ高さの床', 'C2': '30° 以内に下の床', 'D': '何も無い縁から跳んだ', 'F': '届かない床しか無かった', 'E': '判定できない'}
def falls_rows():
    out = [f"| 落ちた跳びの、踏み切った先 | イージー（{F['easy']['n']}） | ノーマル（{F['normal']['n']}） |", '|---|---|---|']
    for k in ('D', 'F', 'B', 'A', 'C', 'C2', 'E'): out.append(f"| {CAT[k]} | {F['easy']['cat'].get(k, 0)}（{pct(F['easy']['cat'].get(k, 0), F['easy']['n'])}%） | {F['normal']['cat'].get(k, 0)}（{pct(F['normal']['cat'].get(k, 0), F['normal']['n'])}%） |")
    return '\n'.join(out)
JC = [('A1', '同じ高さの隙間を渡る'), ('B1', '下の床へ降りる（3 m まで）'), ('C1', '30° 以内に同じ高さの床'), ('C2', '30° 以内に下の床'), ('A2', '上の床へ渡る'), ('B2', '3 m より深く降りる'), ('M2', '段差の前（登り）'), ('M1', '床の途中（ただ跳ぶ）'), ('D', '何も無い縁から'), ('F', '届かない床へ'), ('E', '判定できない')]
def jumps_rows():
    out = [f"| 地面からのジャンプ（受け付けられた物） | イージー（{J['easy']['n']}） | ノーマル（{J['normal']['n']}） |", '|---|---|---|']
    for k, lab in JC: out.append(f"| {lab} | {J['easy']['cat'].get(k, 0)}（{pct(J['easy']['cat'].get(k, 0), J['easy']['n'])}%） | {J['normal']['cat'].get(k, 0)}（{pct(J['normal']['cat'].get(k, 0), J['normal']['n'])}%） |")
    return '\n'.join(out)
def hot_rows():
    out = ['| 踏み切った所（3 m のます） | 落下 | 先に床なし | 先に床あり |', '|---|---|---|---|']
    for h in F['hot'][:10]:
        c = h['cat']; out.append(f"| {h['area'] or 'その他'} ({h['x']}, {h['y']}, {h['z']}) | {h['n']} | {c.get('D', 0) + c.get('F', 0)} | {sum(v for k, v in c.items() if k in ('A', 'B', 'C', 'C2'))} |")
    return '\n'.join(out)
def band_rows():
    out = ['| 踏み切りの高さ | 旧市街：走るだけ／押す・届かない | 寺：走るだけ／押す・届かない |', '|---|---|---|']
    res = {}
    for n in ('town', 'temple'):
        scan, sim, S = load(n); table(S); band = lambda y: 0 if y < 2 else 1 if y < 7 else 2
        res[n] = collections.Counter((band(s['lip'][1]), s['cls']) for s in S.values() if s['cls'] != 'X')
    for i, lab in enumerate(('地面〜2 m', '2〜7 m', '7 m より上')):
        out.append(f"| {lab} | {res['town'][(i, 'G')] + res['town'][(i, 'B')]}／{res['town'][(i, 'Y')] + res['town'][(i, 'O')]} | {res['temple'][(i, 'G')] + res['temple'][(i, 'B')]}／{res['temple'][(i, 'Y')] + res['temple'][(i, 'O')]} |")
    return '\n'.join(out)

lvA, lvB, lvN, lvL = [(b(T, 'level', m), b(P, 'level', m)) for m in ('q0', 'r0', 'auto', 'lip')]
dl_t, dp_t, dl_p, dp_p = b(T, 'down', 'lip'), b(T, 'down', 'plan'), b(P, 'down', 'lip'), b(P, 'down', 'plan')
nofloor = {g: pct(F[g]['cat'].get('D', 0) + F[g]['cat'].get('F', 0), F[g]['n']) for g in ('easy', 'normal')}
jauto = {g: pct(sum(J[g]['cat'].get(k, 0) for k in ('A1', 'B1', 'C1', 'C2')), J[g]['n']) for g in ('easy', 'normal')}
Z = {n: ST[n].get('zombie') for n in ('town', 'temple')}
arcT = (T.get('p2') or {}).get('arcs') or {}; arcP = (P.get('p2') or {}).get('arcs') or {}
GN = {'swing': '鉄棒', 'rope': 'ロープ', 'zip': 'ジップ', 'ladder': 'はしご', 'wallrun': '壁走り', 'hold': '取っ手', 'hook': 'フック', 'tunnel': '塔の中', 'launch': '打ち上げ'}
def gnames(d): return '・'.join(f"{GN.get(k.split(':')[1], k)} {v}" for k, v in sorted(d.items(), key=lambda kv: -kv[1])) or 'なし'
def skipn(R): sk = (R.get('p2') or {}).get('skipped') or {}; return sum(sk.get(k, 0) for k in ('bar', 'rope', 'zip', 'hold', 'ladder'))
skipT, skipP = skipn(T), skipn(P)
brake = T.get('lipTakeSpeed') or {}
def zlist():
    out = []
    for n, R in (('旧市街', T), ('寺', P)):
        for o in (R.get('zombie') or {}).get('list20', []):
            out.append(f"- {n} 場所 {o['id']}（{o['kind']}）縁 ({o['lip'][0]}, {o['lip'][1]}, {o['lip'][2]})・向き {o['k'] * 22.5:.0f}°・幅 {o['across']} m・高さの差 {o['dy']} m：追手の道のり {o['zombie'] if o['zombie'] is not None else '行けない'}（直線 {o['direct']} m）")
    return '\n'.join(out) or '（なし）'
zsec = '（未計測）'
if Z['town'] and Z['temple']:
    zsec = f"""`node tools/gap/zcheck.cjs`（`tools/zombie-gaps.cjs` と同じ物差し：追手の道のりが 直線 × 2.2 ＋ 3 ＋ 回り道 より長ければ「追手は跳べない」）。

| 走るだけで渡る・降りる所（G・B）のうち | 旧市街 | 寺 |
|---|---|---|
| 経路の点が取れた所 | {Z['town']['n']} | {Z['temple']['n']} |
| 追手の回り道が 8 m 超 | {Z['town']['far8']} | {Z['temple']['far8']} |
| 追手の回り道が 20 m 超（`zombie-gaps.cjs` の既定の線） | {Z['town']['far20']} | {Z['temple']['far20']} |
| 追手は行けない | {Z['town']['none']} | {Z['temple']['none']} |

回り道の長い所は、**押さない人が走るだけで追手を置いていける所**になる。今も手で跳べば同じだが、自動にすると全員が通る。幅の決まり（5.1：人の届く距離 − 0.5 m まで）を入れた後に残った、回り道 20 m 超の所：

{zlist()}

既定にする前に、`node tools/zombie-gaps.cjs` で確かめて、`zombie-gaps.js` の組に足すか、走るだけの跳びから外す（8 章 STEP 2 の完了条件）。"""

# 決め技（docs/GAP_TRICK_2026-12-24.md）の出る形に当てた数。着く所は、案 B がまっすぐ入って決めた物（sim の r0 の plan）。
def trick_counts(n):
    scan, sim, S = load(n); table(S)
    G = [s for s in S.values() if s['cls'] == 'G']; B = [s for s in S.values() if s['cls'] == 'B']
    plan = lambda s: (s['sim'].get('r0') or {}).get('plan') or {}
    narrow = sum(1 for s in S.values() if s.get('clsWhy', '').startswith('着く所が狭い'))
    return {'G': len(G), 'wide': sum(1 for s in G if plan(s).get('gap', s['across']) >= 2.5), 'B': len(B), 'drop': sum(1 for s in B if plan(s).get('dy', s['dy']) <= -1.5), 'narrow': narrow}
TK = {n: trick_counts(n) for n in ('town', 'temple')}
# 決め技 ①（低い前宙。宙の時間が 0.5 秒未満なら大股＝gap-trick.js の gapFirst）の出し分けを、着く点までの距離で数える。
#   ① の場所＝「走るだけで渡る・降りる」から、④（落差 1.5 m 以上・着いた先 2.0 m 以上）③（奥行き 1.3 m 未満）②（隙間 2.5 m 以上・着いた先 2.5 m 以上）の形を除いた物。横幅は見ていない（奥行きだけ）。
OUTV, MINT = 7.5, .5
def first_counts(n):
    scan, sim, S = load(n); table(S)
    plan = lambda s: (s['sim'].get('r0') or {}).get('plan') or {}
    first = []
    for s in S.values():
        if s['cls'] not in ('G', 'B'): continue
        pl = plan(s); D = pl.get('D')
        if D is None: continue
        gap, dy, depth = pl.get('gap', s['across']), pl.get('dy', s['dy']), s['depth']
        if (dy <= -1.5 and depth >= 2.0) or depth < 1.3 or (gap >= 2.5 and depth >= 2.5): continue
        first.append((D, gap, depth))
    need = OUTV * MINT
    row = lambda p: (sum(1 for D, g, d in first if p + D >= need - 1e-9), sum(1 for D, g, d in first if p + max(D, min(need - p, g + d - .35)) >= need - 1e-9))
    return {'n': len(first), 'p03': row(.3), 'p12': row(1.2), 'p23': row(2.28)}
FK = {n: first_counts(n) for n in ('town', 'temple')}
def first_row(label, key): return f"| {label} | 旧市街 {FK['town'][key][0]}/{FK['town']['n']}・寺 {FK['temple'][key][0]}/{FK['temple']['n']} | {FK['town'][key][1]}/{FK['town']['n']}・{FK['temple'][key][1]}/{FK['temple']['n']} |"

# 本物の決め技（main の ?gapTrick=1）で、手で押す 2 通りを全部の場所で走らせた結果（trick-<マップ>.json）を、技なし（sim-<マップ>.json）と比べる。
LANDED, FELL = ('cross', 'level', 'lower', 'up'), ('deep', 'void')
def trick_cmp(n):
    scan, sim, S = load(n); tr = json.load(open(f'trick-{n}.json'))['sites']; out = {}
    for m in ('lip', 'e1'):
        c = collections.Counter(); dt = []; worse = []
        for sid, s_ in S.items():
            a = (s_.get('sim') or {}).get(m); b = (tr.get(str(sid)) or {}).get(m)
            if not isinstance(a, dict) or not isinstance(b, dict) or 'why' not in a or 'why' not in b or a['why'] == 'no-runup': continue
            wa, wb = a.get('why0') or a['why'], b['why']; c['n'] += 1
            ka = 'land' if wa in LANDED else 'fall' if wa in FELL else 'other'; kb = 'land' if wb in LANDED else 'fall' if wb in FELL else 'other'
            c[ka + '0'] += 1; c[kb + '1'] += 1
            same_t = isinstance(a.get('time'), (int, float)) and isinstance(b.get('time'), (int, float))
            if wa != wb or same_t and abs(a['time'] - b['time']) > .02 or a.get('landAlong') != b.get('landAlong'): c['changed'] += 1
            if wa == 'cross' and wb == 'cross' and same_t and abs(a['time'] - b['time']) > .02: dt.append(a['time'] - b['time'])
            if ka == 'fall' and kb == 'land': c['saved'] += 1
            if ka != 'fall' and kb == 'fall': c['worse'] += 1; worse.append((sid, s_['kind'], wa, wb, s_['lip']))
            if wa == 'cross' and wb != 'cross': c['lost'] += 1
            if wa != 'cross' and wb == 'cross': c['won'] += 1
        dt.sort(); out[m] = dict(c, median=dt[len(dt) // 2] if dt else 0, timed=len(dt), worseList=worse)
    return out
TC = {n: trick_cmp(n) for n in ('town', 'temple')}
NEWMAIN = "旧市街 2,238 本・寺 1,988 本で、12/24 の結果と違った走りは、どちらの版も 0 本（既定の遊びは同じ）。"   # 0ad2df2・fc6e17d で走らせ直した結果（手で書く）
TRICK_VER = 'fc6e17d'   # 4.12 の決め技を走らせた版
TRICK_NOTE = "1 つ前の版 `0ad2df2`（決め技 STEP 2〜4）でも全部走らせていて、結果の言葉は 1 本も違わない。着くまでの時間だけ違う走りが 旧市街 1・寺 8 本（`fc6e17d` で、着く点の高さを着く点そのものの床で読むようになった所）。"   # 手で書く
def trick_table():
    hd = ['| | 旧市街：縁の 0.25 m 手前で押す | 旧市街：1 m 手前で押す | 寺：0.25 m 手前 | 寺：1 m 手前 |', '|---|---|---|---|---|']
    cells = lambda f: ' | '.join(f(TC[n][m]) for n in ('town', 'temple') for m in ('lip', 'e1'))
    return '\n'.join(hd + [
        '| 走らせた場所 | ' + cells(lambda x: str(x['n'])) + ' |',
        '| 結果・着いた所・時間のどれかが変わった（技が出た目安） | ' + cells(lambda x: str(x.get('changed', 0))) + ' |',
        '| どこかの床に着いた（技なし → 技あり） | ' + cells(lambda x: f"{x.get('land0', 0)} → {x.get('land1', 0)}") + ' |',
        '| 深い落下・町の外（技なし → 技あり） | ' + cells(lambda x: f"{x.get('fall0', 0)} → {x.get('fall1', 0)}") + ' |',
        '| 　うち、技なしでは落ちなかったのに落ちた | ' + cells(lambda x: str(x.get('worse', 0))) + ' |',
        '| 　技なしでは落ちたのに着いた | ' + cells(lambda x: str(x.get('saved', 0))) + ' |',
        '| 決めた床に着いた所で、技ありの方が速い（中央値） | ' + cells(lambda x: f"{x['median']:.2f} 秒（{x['timed']} か所）") + ' |'])
def worse_list():
    L = [(n, m, w) for n in ('town', 'temple') for m in ('lip', 'e1') for w in TC[n][m]['worseList']]
    if not L: return 'なし'
    return '／'.join(f"{'旧市街' if n == 'town' else '寺'} 場所 {w[0]}（{w[1]}・縁 ({w[4][0]}, {w[4][1]}, {w[4][2]})）{'0.25 m' if m == 'lip' else '1 m'} 手前：{w[2]} → {w[3]}" for n, m, w in L)

# 15 時に本人へ出した数字（版 d6e6a57・直す前の道具）。測り直しの前後を並べるためだけに残す。
OLD = {'town': {'cls': {'Y': 359, 'X': 366, 'G': 142, 'B': 218, 'O': 62}, 'counted': 781, 'lvN': 138, 'auto': 40, 'r0': 100, 'lip': 122, 'j12': [125, 136], 'falls': [12, 6, 0], 'runs': 4557, 'qr': 0.084, 'qrDown': 0.283, 'rj': 0.15, 'ge3': 35}, 'temple': {'cls': {'X': 216, 'G': 178, 'B': 237, 'Y': 254, 'O': 54}, 'counted': 723, 'lvN': 205, 'auto': 106, 'r0': 167, 'lip': 197, 'j12': [196, 198], 'falls': [20, 0, 0], 'runs': 4250, 'qr': 0.0, 'qrDown': 0.283, 'rj': 0.166, 'ge3': 80}}
def now_pick(R):
    lv = R['level']
    return {'cls': R['cls'], 'counted': R['counted'], 'lvN': lv['n'], 'auto': lv['auto']['land'], 'r0': lv['r0']['land'], 'lip': lv['lip']['land'],
            'j12': [lv['j12']['land'], lv['j12']['n']], 'falls': [len(R['nowFalls']), len(R['altFalls']), len(R['newFalls'])], 'runs': R['newRuns'],
            'qr': R['time']['q0-r0']['median'], 'qrDown': R['timeDown']['q0-r0']['median'], 'rj': R['time']['r0-j12']['median'], 'ge3': R['chain']['fan30']['ge3'],
            'walk': [R['walk']['切']['stopped'], R['walk']['案：30°まで寄せる']['stopped']]}
OLD['town']['walk'], OLD['temple']['walk'] = [27.7, 27.3], [25.7, 20.7]     # 押さない人の模型：止まっている時間（切 → 案：30°）。15 時の寺は、途中から追手が 1 体いた数字（下の WALK_NOTE）
NEW = {'town': now_pick(T), 'temple': now_pick(P)}
def cmp_rows():
    cls = lambda d: '・'.join(f"{k} {d['cls'].get(k, 0)}" for k in 'GBYOX')
    rows = [('仕分け（G 走るだけで渡る／B 走るだけで降りる／Y 押す／O 届かない／X 数えない）', cls),
            ('同じ高さの隙間：今の自動で着いた', lambda d: f"{d['auto']}/{d['lvN']}"), ('　〃　案 B（走るだけ）', lambda d: f"{d['r0']}/{d['lvN']}"),
            ('　〃　手で縁から押す', lambda d: f"{d['lip']}/{d['lvN']}"), ('　〃　ジャスト（1.2 m 手前で押す）', lambda d: f"{d['j12'][0]}/{d['j12'][1]}"),
            ('深い落下・町の外（今の自動を全員に／案 A／案 B）', lambda d: '／'.join(map(str, d['falls'])) + f"（{d['runs']:,} 本ずつ）"),
            ('案 A より案 B が速い（同じ高さ・降りる）', lambda d: f"{d['qr']:.2f} 秒・{d['qrDown']:.2f} 秒"), ('案 B よりジャストが速い（同じ高さ）', lambda d: f"{d['rj']:.2f} 秒"),
            ('前を押すだけで 3 回以上続く起点', lambda d: str(d['ge3'])),
            ('押さない人の模型：止まっている時間（切 → 案：30°）', lambda d: f"{d['walk'][0]}% → {d['walk'][1]}%")]
    out = ['| | 旧市街：15 時 | 旧市街：測り直し | 寺：15 時 | 寺：測り直し |', '|---|---|---|---|---|']
    for label, f in rows:
        a, b, c, d = f(OLD['town']), f(NEW['town']), f(OLD['temple']), f(NEW['temple'])
        out.append(f"| {label} | {a} | {'同じ' if a == b else '**' + b + '**'} | {c} | {'同じ' if c == d else '**' + d + '**'} |")
    return '\n'.join(out)
VER = os.environ.get('GAP_VER') or '06f9f39'      # 測った main の版
# 行き先が直前で消えた時に止まれるか（brake.cjs）
def brake_test(n):
    rows = json.load(open(f'brake-{n}.json')); c = collections.Counter()
    for r in rows:
        for x in r['d'].values(): c['fell' if x['why'] not in ('stay', 'walked') else 'stop' if x['endAlong'] <= 1 else 'on'] += 1
    return len(rows), c
_bt, _bp = brake_test('town'), brake_test('temple')
BRAKE = f"旧市街 {_bt[0]}・寺 {_bp[0]} か所で {sum(_bt[1].values()) + sum(_bp[1].values()):,} 本、落ちた走りは {_bt[1]['fell'] + _bp[1]['fell']}（縁で止まった {_bt[1]['stop'] + _bp[1]['stop']:,}・縁に沿って先へ進んだ {_bt[1]['on'] + _bp[1]['on']}）"
# 同じ結果になるかを確かめた記録（12/24 夕。手で書く：道具を直したら、確かめ直して書き直す）
REPEAT_NOTE = "通しの測定（旧市街 21,810 本・寺 20,122 本）と、別の回に走らせた抜き取り（寺の 0〜119 番＝3,024 本／寺の 300〜339・700〜739 番と旧市街の 300〜339・900〜939 番＝2,912 本）を突き合わせて、違った走りは 0 本。抜き取りは、走らせる順番が違う・別の測定と同時に走らせた・ページを開き直す間隔が違う。"
MINS = 60
REMEASURE = f"""**数字は 12/24 夕に測り直した物（main の版 `{VER}`。乗り越えの技が既定になった後）。** 15 時に本人へ出した数字は、版 `d6e6a57` を、直す前の道具で測った物だった。

- **直す前の道具は、走らせる順番で結果が変わった。** 寺の何も無い縁（354 本 × 4 入力）を、縁だけで走らせた時と、通し（939 か所の後）で走らせた時で、1,416 本中 105 本が違った（同じ版・同じ道具）。
- 見つけた原因（1 つずつには切り分けていない）：道具の「縁のブレーキを切る印」が前の走りから残る（これだけ直すと、寺の 3,024 本中 5 本・旧市街の 1,240 本中 0 本が変わった）／走りの間も実時間の時計が進む（機械の混み具合で変わる）／前の走りの世界（武器箱・扉・体の覚え）が残る。
- **押さない人の模型（4.8）は、追手が 1 体いる数字だった。** 直す前の道具では、同じ所を回った走者に `camp-rush.js` の「小さい輪の先回り」が追手を 1 体落とし（追手が 0 体でも落とす）、それが後の歩きにも残って、止まった走者を動かしていた。main `0ad2df2` の寺・「切」・20 回の歩きで確かめた：直す前の道具は 11 回めから追手が 1 体いて、止まっている時間は 3 回走らせて 35.0%・32.0%・31.1%（毎回違う）。同じ道具で追手を毎コマ消すと 45.4%、直した道具も 45.4%。旧市街の 20 回では追手は出ず、直す前も後も 24.3%。**15 時に出した「寺では止まっている時間が減る（26% → 21%）」は取り下げる**（下の表と 4.8）。直した道具は走りごとに追手を消す。歩きの模型は、戻り・輪の先回りも切って開く（`walk.cjs`、12/24 夜。切る前と後で、4.8 の表の数字は 1 つも変わらない）。
- **直した**（`tools/gap/lib.cjs`・`page.js`）：仮想の時計（`tools/loop-bot/steady.cjs` と同じ物）・走りごとにゲーム自身の「最初から」を通す・乱数は毎回同じ列・拾い物（DASH の輪・ジャンプ弾・武器箱）は出さない・道具の覚えは走りごとに消す。
- **直した後は、1 本も違わない**ことを確かめた：{REPEAT_NOTE}
- **乗り越えの技（12/24 昼から既定）の影響**：技あり・なし（`QUERY='&vault=0'`）を、5 か所に 1 つの抜き取りで比べた（旧市街 230・寺 188 か所と何も無い縁＝8,380 本）。手で押す入力・今の自動は、結果が 1 本も変わらない。試作の走るだけの跳び（案 A・B）だけ、旧市街 2・寺 2 か所で「決めた床に着く → 手前の段に乗り上げる」に変わった（14 本）。試作の踏み切りは、ジャンプを押したのと同じ合図（`jumpBuf`）を立てるので、段差の手前では乗り越えの技が出る。**本番は、走るだけの跳びの踏み切りを「押した」に数えない**（5.7）。
- **測った後に main が `0ad2df2`（決め技の STEP 2〜4）→ `fc6e17d`（決め技の押す間合いを易しく。どちらも既定は切）へ進んだ。** それぞれの版で、10 か所に 1 つを既定のまま走らせ直した：{NEWMAIN}
- 15 時の数字との違い（太字が変わった所）：

{cmp_rows()}

- 本人の決め 5 つ（9 章）の根拠になった向き（着く所を決めると渡れる所が増える・案 B は案 A より速い・案 B の深い落下は今の自動より少ない）は、測り直しても同じ。変わったのは、押さない人の模型の「寺では止まっている時間が減る」だけ（取り下げ）。
"""

DOC = f"""# 跳び移り：着く所を決めて跳ぶ（走るだけで渡る・縁の手前で押すと決め技）（2026-12-24、設計と測定）

**12/24 夜に STEP 1〜5 を作り（13 章）、12/25 に既定にした（14 章。本人「規定にする。ランキング上げない。3メートルのまま」）。`?gapAuto=0` で前。**1〜12 章は、作る前の設計と測定（その時の言い方のまま）。本人の決めは 9 章（12/24「上記で良い」＝5 つとも、おすすめのとおり）。測定の道具は `tools/gap/`（10 章）、図と一覧のページは `python3 tools/gap/report.py` で作れる。

**決め技の設計書（`docs/GAP_TRICK_2026-12-24.md`）との分担**

| | 決め技の設計書 | この文書 |
|---|---|---|
| 扱う物 | 縁の手前で**押した**時の技（4 つの動き・技の間は噛まれない・7.5 m/s まで） | **押さなくても**跳ぶ「走るだけの跳び」（着く所の決め方・弧）／両マップの全部の場所の測定 |
| コード | `gap-trick.js`・`flow-vault.js`・`vault-switch.js` の `gap`（`?gapTrick=1`）。あちらの STEP 4 まで main に入っている（12/24 18:45、`0ad2df2`。`?gapTrick=1` なら、縁の手前で押すと出る。既定は切）。19:36 に、少し遅い押し（自動ジャンプが跳んで 0.2 秒以内の押しで、その跳びを決め技に切り替える）とスマホのジャンプボタンの光が入った（`fc6e17d`、あちらの 18 章）。**22:22 に既定になった**（本人の判断。`?gapTrick=0` で前。あちらの 20 章） | `gap-trick.js` の `planRun`・`gap-auto.js`・`gap-show.js`・`vault-switch.js` の `auto`（`?gapAuto=1`。既定は切） |
| つなぎ目 | 隙間の読み方と着く所は `gap-trick.js` の `planGap`（あちらの 17 章） | 走るだけの跳びは `planGap` を元に作る（5.1）。決め技との違いは 5.4 の表 |

この文書の「**ジャスト**」は、決め技が main に入る前に測った試作（縁の手前で押して、速さだけ足した跳び。噛まれない時間と技の絵は入っていない）のこと。本物の決め技を同じ場所で走らせた結果は 4.12。

{REMEASURE}

## 1. 本人の案

「初心者の操作性の問題。移動でさジャンプで飛び移りとかあるけど、それって移動先がある場合は自動で、その先にジャンプでいいのでは？（なので基本手動でジャンプしない限りは落ちない。）その上で随所でタイミングよくジャンプすると決め技とか早くなったりすればいいのでは？」「両方のマップや至る箇所踏まえた上で設計を検討したい。演出などもアドバイスあれば」

実プレイ（Y8、12/10〜24、キーボード）：イージー 167 ランで落下 245 回・ノーマル 236 ランで 163 回。落下の 8 割強は、ジャンプが受け付けられてから 2.6 秒以内（イージー 204/245・ノーマル 137/163）。

## 2. 結論

1. **案は成り立つ。効くのは「自動で跳ぶ」ことより、着く所を先に決めて、そこに着く弧で跳ぶこと。** ふつうのジャンプ（6.0 m/s × 0.72 秒）は 4.3 m 飛ぶので、狭い屋根を跳び越える（AGENTS.md 6 章「ジャンプの失敗の大半は跳び越え」と同じ）。今の自動（12/22）が渡れるのは、同じ高さの隙間の 旧市街 {lvN[0]['land']}/{lvN[0]['n']}・寺 {lvN[1]['land']}/{lvN[1]['n']}。着く所を決めると {lvB[0]['land']}/{lvB[0]['n']}・{lvB[1]['land']}/{lvB[1]['n']}。
2. **手で跳ぶ時にも効く。** 手で縁から下の床へ跳ぶと、旧市街は {pct(dl_t['deep'] + dl_t['void'], dl_t['n'])}%（{dl_t['deep'] + dl_t['void']}/{dl_t['n']}）が町の外か 3.2 m より深い落下。着く所を決めると {pct1(dp_t['deep'] + dp_t['void'], dp_t['n'])}%（{dp_t['deep'] + dp_t['void']}/{dp_t['n']}）。寺は {dl_p['deep'] + dl_p['void']}/{dl_p['n']} → {dp_p['deep'] + dp_p['void']}/{dp_p['n']}。
3. **走るだけの跳びは、速さを落とさない弧にする（案 B）。** 着く点に合わせて上向きの速さを下げ、水平は走りの 6.0 m/s のまま。ふつうの高さでゆっくり跳ぶ形（案 A）より、同じ高さで {m2('q0-r0')[0]}、降りる跳びで {m2('q0-r0', 'timeDown')[0]} 速い。
4. **縁の手前で押す跳び（試作の「ジャスト」。本番は決め技）は、案 B の走るだけより 1 回 {med(T, 'r0-j12')['median']:.2f} 秒（寺 {med(P, 'r0-j12')['median']:.2f} 秒）速い。** 7.5 m/s まで・遠くへは飛ばない。乗り越えの技（`flow-vault.js`）と同じ上限・同じスイッチ。技の動きと「技の間は噛まれない」は、決め技の設計書が決めている。**本物の決め技（12/24 夜に main へ入った。`?gapTrick=1`）を同じ場所で走らせると、手で縁の近くから押すふつうのジャンプより {TC['town']['lip']['median']:.2f}・{TC['temple']['lip']['median']:.2f} 秒速く、技のせいで深く落ちた所は 0**（4.12）。
5. **自動の跳びで深く落ちる回数は、試作で 旧市街 {len(T['newFalls'])}/{T['newRuns']:,}・寺 {len(P['newFalls'])}/{P['newRuns']:,}**（全部の場所 × 5 つの入り方 ＋ 何も無い縁）。今の自動を全員に入れた場合は {len(T['nowFalls'])}/{T['nowRuns']:,}・{len(P['nowFalls'])}/{P['nowRuns']:,}。
6. **自動では防げない落下が半分ある。** 実プレイの落下の {nofloor['easy']}%（イージー）・{nofloor['normal']}%（ノーマル）は、先に床が無い（か届かない）縁からの跳び。ここは `easy-help.js` の `keep`（押しても町の外へ落ちない）の守備範囲。
7. 決めることは 5 つ → 12/24 に本人が決めた（9 章）。残りは、既定にする時のランキングの版。

## 3. 言葉

- **縁**：踏み切る側の床の端。**着く床**：その先の床。**着く点**：着く床の縁から 0.35〜1 m 中（奥行きの半分）。
- **走るだけの跳び**：ジャンプを押さずに、走って縁に来たら出る跳び（今の「隙間の自動ジャンプ」の後継）。
- **ジャスト**：走っていて、縁の手前でジャンプを押した跳びの**試作**（測ったのは、縁の 1.2 m 手前と 0.3 m 手前で押す 2 通り）。本番では**決め技**（`docs/GAP_TRICK_2026-12-24.md`）として出る（5.4）。
- **仕分け**（図の色）：

{cls_table()}

{why_table()}

「何も無い縁」は、縁から外へ向く線（縁の点 × 16 方向のうち、縁の外向きから 30° 以内）のうち、届く床が無い物：旧市街 {T['raysVoid']:,}/{T['rays']:,} 本（{pct(T['raysVoid'], T['rays'])}%）・寺 {P['raysVoid']:,}/{P['rays']:,} 本（{pct(P['raysVoid'], P['rays'])}%）。

## 4. 測ったこと

実ゲームのページを自動操作のブラウザで開き、追手のいない町で、床・当たり・物理をそのまま使って走らせた（`tools/gap/page.js`）。「案」は測るための試作で、エンジンの外から毎コマ速さを直している。

### 4.1 地形

経路の点のうち縁の点から 16 方向へ線を引き、縁（床が切れる所。歩ける段 −0.45〜+0.42 m はたどる）と、その先 9.6 m までの床を調べた。同じ縁・同じ着く床の線を 1 つの「場所」にまとめた：旧市街 {T['sites']:,} か所・寺 {P['sites']:,} か所。うち、押さなくても歩いて進める所・助走が取れない所を除いた {T['counted']}・{P['counted']} か所を数えた。

### 4.2 同じ場所を、入力を変えて走らせた

場所ごとに代表の 1 本を、縁の 3 m 手前から前を押して走らせた。

{kind_table('level', '同じ高さの隙間（±0.6 m）')}

{kind_table('up', '上の床（+0.6 m より上。届く物）')}

{kind_table('down3', '下の床・3 m まで')}

{kind_table('downDeep', '下の床・3 m より深い')}

{kind_table('far', '遠い（走りの速さの計算では届かない。縁をつかんで登れば着く物を含む）')}

読み方：
- 「今の自動」は跳び越える弧を出さないので、狭い屋根では跳ばない（止まる）。
- 「手で縁から押す」は、縁のブレーキで速さが落ちてから跳ぶ所が多い（旧市街の同じ高さ：踏み切りが 5.5 m/s 未満 {brake.get('ブレーキ', 0) + brake.get('止', 0)}/{sum(brake.values())} か所）。それでも下の床へは跳び越える。
- 「7.5 m/s でふつうに跳ぶ」は跳び越えが増える。**押した時も、速さだけ足さず、着く点に合わせた線で飛ばす。**
- ジャストを縁の 1.2 m 手前で押すと、真下に近い床（縁から 0.6 m 以内に始まる床）へは着けない（自分の床に当たる）。5.4 の「縁まで待つ」で扱う。
- ジャストの試作は、場所の代表の着地点へそのまま跳ぶ簡易版（弧が通るか・仕掛け・梁を見ていない）。旧市街の同じ高さで深い落下・町の外が {b(T, 'level', 'j12')['deep'] + b(T, 'level', 'j12')['void']} 回出ている。本実装は走るだけの跳びと同じ確かめを通す。

### 4.3 斜めから入ったとき（同じ高さの隙間。±15°・±30° ずらして走らせた）

| | 旧市街：今の自動 → 案 B | 寺：今の自動 → 案 B |
|---|---|---|
| ±15° | {T['angle']['now15']['land']}/{T['angle']['now15']['n']} → {T['angle']['new15']['land']}/{T['angle']['new15']['n']} | {P['angle']['now15']['land']}/{P['angle']['now15']['n']} → {P['angle']['new15']['land']}/{P['angle']['new15']['n']} |
| ±30° | {T['angle']['now30']['land']}/{T['angle']['now30']['n']} → {T['angle']['new30']['land']}/{T['angle']['new30']['n']} | {P['angle']['now30']['land']}/{P['angle']['now30']['n']} → {P['angle']['new30']['land']}/{P['angle']['new30']['n']} |

### 4.4 深い落下（踏み切った所から 3.2 m より深く落ちた・町の外）

場所の縁ではなく、**実際に踏み切った所からの落差**で数える（`tools/gap/recheck.cjs`。段を歩いて降りてから跳んだ走りを、落下と数えないため）。

| | 旧市街 | 寺 |
|---|---|---|
| 今の自動（12/22）を全員に | {len(T['nowFalls'])}/{T['nowRuns']:,} | {len(P['nowFalls'])}/{P['nowRuns']:,} |
| 案 A（ふつうの高さの弧。仕掛け・梁の決まりなし） | {len(T['altFalls'])}/{T['altRuns']:,} | {len(P['altFalls'])}/{P['altRuns']:,} |
| **案 B（走りの速さの弧＋仕掛け・梁・幅の決まり）** | **{len(T['newFalls'])}/{T['newRuns']:,}** | **{len(P['newFalls'])}/{P['newRuns']:,}** |

案 B で残った物：

- 旧市街：{falls_list(T, 'newFalls')}
- 寺：{falls_list(P, 'newFalls')}

試作の途中で外れた所と直し方（どれも 5 章の決まりに入れた）：
- **着く点が、走りの速さでは届かない奥に置かれた**（旧市街 (-48.6, 3.6, 0.5) → (-49.8, 2.8, -4.4)。3.6 m 下の地面へ）。→ 着く点は、走りの速さで届く所より奥に置かない。届かなければ跳ばない。
- **着く床の上を梁がまたいでいる**（旧市街・西の塔の中段：着く台 (-35〜-33.5, 10.4, -3.3〜-1.3) の 2.4 m 上を、梁 (-37.5〜-33.5, 12.8〜13.1, -2.6〜-2.0) が通る）。エンジンは空中でも前の縁をつかんで登るので、梁へ登ってから 9〜12 m 落ちた（決まりを入れる前の案 A で 4 回・案 B で 4 回）。→ 弧の途中（着く点の手前）で、足より 0.5〜2.1 m 上に別の縁がある道は跳ばない（`ledgeOnPath`）。入れても、渡れる数は変わらなかった（旧市街の 216 か所で同じ結果）。
- **ロープ・鉄棒に勝手に乗る**（4.5）。
- **追手が跳べない幅の隙間も、走るだけで渡っていた**（4.10）。`tools/zombie-gaps.cjs` は「人の届く距離 − 0.5 m」までを人の跳びと数え、その幅だけ追手に跳ばせている。着く所を決めると、その先の 0.5 m（同じ高さで 3.82〜4.3 m）もいつでも渡れてしまう。→ 走るだけの跳びは「人の届く距離 − 0.5 m」まで。それより広い隙間は今までどおり、押してぎりぎりで渡る所（追手は来ない＝腕のごほうび）。

### 4.5 仕掛けに勝手に乗る

走るだけの跳びが、復帰ロープ（`rope-stations.js`。跳ぶ位置から半径 3.4 m・足の高さ +0.3〜+3.5 m で、跳んでいればつかむ）や鉄棒に乗った回数（全部の場所 × 5 つの入り方）：

| | 旧市街 | 寺 |
|---|---|---|
| 今の自動（12/22）を全員に | {gnames(T['gadgets']['now'])} | {gnames(P['gadgets']['now'])} |
| 案 A（決まりなし） | {gnames(T['gadgets']['alt'])} | {gnames(P['gadgets']['alt'])} |
| 案 B（道の上に仕掛けがあれば跳ばない） | {gnames(T['gadgets']['new'])} | {gnames(P['gadgets']['new'])} |

ロープは、押さないと離せない（最長 9 秒で離れて、町の外へ飛ぶ回があった）。**走るだけの跳びは、仕掛けの前では出さない**（`flow-vault.js` の `gimmick` と同じ考え。ロープを足す）。AGENTS.md 2 章の「途切れの主因…ジャンプが鉄棒・ジップに吸われること」と同じ問題。鉄棒は、エンジンの手が届く範囲（`parkour-swing.js`：支点まで 2.15＋0.85 m・横は幅の半分＋0.45 m・支点が足より 0.5 m 以上高い）を弧が通るかで見る。案 B に残っている はしご・壁走りは、着いた後に走って入った物（跳びのせいではない）。

別の作り方：`parkour-swing.js` は、かわしの技が飛ぶ間は鉄棒をつかまない（`skyAutoDodge.flying`。12/10「着地点を決めて飛んでいる」）。走るだけの跳びも同じ扱い（飛ぶ間は鉄棒・ロープ・ジップをつかまない）にすれば、仕掛けの前でも渡れる。その場合「仕掛けは押した時だけ使う」になる。試作は「出さない」方で測った（見送った向きは旧市街 {skipT}・寺 {skipP} 回分）。どちらにするかは STEP 2 で決める。

### 4.6 時間（同じ場所で、両方とも渡れた物の差の中央値。縁の 2.2 m 手前から、着く床に乗るまで）

| 同じ高さの隙間 | 旧市街 | 寺 |
|---|---|---|
| 手で縁から押す − 1 m 手前で押す（縁のブレーキの分） | {m2('lip-e1')[0]} | {m2('lip-e1')[1]} |
| 案 A − 案 B | {m2('q0-r0')[0]} | {m2('q0-r0')[1]} |
| 手で縁から押す − 案 B | {m2('lip-r0')[0]} | {m2('lip-r0')[1]} |
| **案 B − ジャスト（1.2 m 手前で押す）** | **{m2('r0-j12')[0]}** | **{m2('r0-j12')[1]}** |
| 案 B − ジャスト（0.3 m 手前で押す） | {m2('r0-j03')[0]} | {m2('r0-j03')[1]} |
| 案 A − ジャスト（1.2 m 手前） | {m2('q0-j12')[0]} | {m2('q0-j12')[1]} |

| 下の床（3 m まで） | 旧市街 | 寺 |
|---|---|---|
| 案 A − 案 B | {m2('q0-r0', 'timeDown')[0]} | {m2('q0-r0', 'timeDown')[1]} |
| 手で縁から押す − 案 B | {m2('lip-r0', 'timeDown')[0]} | {m2('lip-r0', 'timeDown')[1]} |
| 案 B − ジャスト（1.2 m 手前） | {m2('r0-j12', 'timeDown')[0]} | {m2('r0-j12', 'timeDown')[1]} |
| 案 B − ジャスト（0.3 m 手前） | {m2('r0-j03', 'timeDown')[0]} | {m2('r0-j03', 'timeDown')[1]} |

- 降りる跳びの時間は、ほぼ「落ちる時間」で決まる。縁の所で押すジャストは、空中では速くならない（試作の 0.3 m 手前の押しは、縁のブレーキで約 3.5 m/s まで落ちた後なので少し遅い）。降りる跳びのジャストのごほうびは、**着いた後の速さ（7.5 m/s）と体の動き**にする。
- ジャストの試作は、着いた後の速さの余韻（約 0.6 秒）を数えていない。
- **追手との速さの関係**：追手はイージー 5.4・ノーマル 6.4・ハード 7.4 m/s（人は 6.0。`docs/FALLS_AND_CHASE_2026-11-11.md`）。ジャストの 7.5 m/s はノーマルの追手より速い。4.7 の区間でジャストを続ければ、ノーマルでも走って引き離せる（2 章の「連続パルクール → 振り切る解放感」）。逆に、区間が輪になる所では「回るだけで持つ」恐れがある（8 章 STEP 3 で `tools/loop-bot/` を回す）。

### 4.7 前を押すだけで続く区間

場所の縁の手前から、前だけ押して 12 秒走らせた（案 B・30° まで寄せる。`tools/gap/chains.cjs`）。

- 旧市街：{chain_hist(T)}
- 寺：{chain_hist(P)}

3 回以上、間が 2.6 秒以内で続いた区間（重なる物は長い方）。**決め技を続けて決めるリズム区間の候補**（AGENTS.md 2 章「10〜15 秒、次々とつなげられる区間が欲しい」）：

旧市街

{chain_rows(T)}

寺

{chain_rows(P)}

### 4.8 押さない人の模型

`tools/auto-jump-walk.cjs` と同じ歩き方（前を押し続け、0.7〜2.2 秒ごとに向きを変える。20 秒 × 60 回、同じ乱数）。

{walk_rows()}

跳ぶ回数は増える。**止まっている時間は、どちらのマップでもほとんど変わらない**（「切」→「案：30°」で 旧市街 {T['walk']['切']['stopped']}% → {T['walk']['案：30°まで寄せる']['stopped']}%・寺 {P['walk']['切']['stopped']}% → {P['walk']['案：30°まで寄せる']['stopped']}%。7 つの設定の差は 旧市街 {max(w['stopped'] for w in T['walk'].values()) - min(w['stopped'] for w in T['walk'].values()):.1f}・寺 {max(w['stopped'] for w in P['walk'].values()) - min(w['stopped'] for w in P['walk'].values()):.1f} ポイントの中で、案が今の自動より止まらないとは言えない）。この模型が止まるのは、壁と、行き先の無い縁（縁の外を向いたまま立つ）が中心。**「止まらない」まで求めるなら、向きを変える側（道が光る・地形）の話になる。**

15 時に出した「寺では止まっている時間が減る（26% → 21%）」は、追手が 1 体いる数字だったので取り下げた（冒頭の「測り直し」）。

### 4.9 実プレイを地形に当てる

Y8（11 月の版の地図）の、イージー・ノーマルの落下 {F['total']} 回。踏み切った位置（`lastGround`）と飛んだ向きから、その先の床を調べた（`tools/gap/falls.cjs`。地図は当時の形に戻して測った）。

{falls_rows()}

- 押した所から縁まで：イージーの {pct(F['easy']['lipDist']['le03'], F['easy']['lipDist']['n'])}%・ノーマルの {pct(F['normal']['lipDist']['le03'], F['normal']['lipDist']['n'])}% が 0.3 m 以内（縁のブレーキで止められてから押している）。
- 「同じ高さの床がまっすぐ先にあった」のに落ちた {F['easy']['A'] + F['normal']['A']} 回のうち、早押しで届かなかったのは {F['easy']['early'] + F['normal']['early']} 回。早押しの持ち越しで救えるのは落下の 5% ほど。

よく落ちている所：

{hot_rows()}

受け付けられた地面からのジャンプ {J['total']} 回（12/22〜23）も、同じように当てた（`tools/gap/jumps.cjs`）：

{jumps_rows()}

上の 4 行（イージー {jauto['easy']}%・ノーマル {jauto['normal']}%）は、案なら押さなくて済む跳び。

### 4.10 追手も渡れるか

{zsec}

### 4.11 高さ別

{band_rows()}

寺の高い所は、ほとんどが「押す」のまま。AGENTS.md 2 章の「高台は跳び移りの技術が要る」の線は残る（12 章に、言い方の直しの案）。

### 4.12 本物の決め技を、同じ場所で走らせた（12/24 夜、main `{TRICK_VER}`・`?gapTrick=1`）

決め技（`gap-trick.js` の `planGap`）が main に入った後、この文書の場所の一覧で、手で押す 2 通り（縁の 0.25 m 手前・1 m 手前）を、技あり（`QUERY='&gapTrick=1' ONLY=lip,e1 node tools/gap/sim.cjs`）で全部走らせて、技なし（4.2 の結果）と比べた。追手なし・代表の 1 本ずつ。技なしは 4.2 の結果（版 `{VER}`。既定の遊びは `{TRICK_VER}` と同じ＝冒頭）。{TRICK_NOTE}技が出たかは記録していない（結果・着いた所・時間のどれかが変わった走りを、出た目安にした）。

{trick_table()}

- 技なしでは落ちなかったのに、技ありで深く落ちた・町の外へ出た所：{worse_list()}
- 手で押す 2 通りだけ。少し遅い押し（自動ジャンプが跳んだ後の押し。あちらの 18 章）は、こちらでは走らせていない。
- 読み方：決め技の設計書の測定（`tools/gap/scan.cjs`。足場の点 × 8 方向から 300 か所ずつ・押し方 3 通りで落下 0）とは、場所の選び方と押す所が違う。こちらは「縁の点 × 16 方向から、同じ縁・同じ着く床をまとめた場所の代表」を、縁の決まった手前で押している。

## 5. 仕様（案）

### 5.1 着く所の決め方（走るだけの跳び）

試作は `tools/gap/page.js` の `target`・`propose2`・`arcFor`・`gadgetOnPath`・`ledgeOnPath`・`after2`。**12/24 18:45 に、決め技の `planGap`（`gap-trick.js`。隙間を読んで、着く所と技を決める純関数。世界と決まりの組 `R` を引数に取る）が main に入った。走るだけの跳びは、新しいファイルを作る前に、`planGap` を元に作れないかを先に見る**（隙間の読み方を 2 つ持たないため。違う所は 5.4 の表）。下は、試作の決まりを擬似コードにした物。

```js
// 走っている向き（速さの向き）から、0・±10・±20・±30° の順に探す
for (const deg of [0, 10, -10, 20, -20, 30, -30]) {{
  const d = rotate(heading, deg);
  const lip = 縁を探す(pos, d, look);            // 歩ける段（-0.45〜+0.42 m）はたどる。look：1.25 m（決め技の planGap は 速さ × 0.38 秒）
  if (!lip) continue;
  const floor = 行き先の床(lip, d);              // 届く床のうち、同じ高さ（±0.6 m）を先に。無ければ一番高い床
  if (!floor) continue;
  const dy = floor.y - lip.y;
  if (dy > 0.6 || dy < -3.05) continue;         // 上の床・3 m より深い床へは出さない
  if (dy < -0.6 && Math.abs(deg) > 15) continue; // 下の床へは、ほぼまっすぐの時だけ
  if (floor.depth < (dy >= -0.6 ? 0.9 : 0.6)) continue;   // 着く所の奥行き
  if (floor.near < 0.6 && dy > -0.45) continue;  // 浅い割れ目は歩いて越える
  const Tn = (7.2 + Math.sqrt(7.2 * 7.2 - 40 * dy)) / 20;                       // ふつうのジャンプが飛ぶ時間
  if (floor.near > 6.0 * Tn - 0.5) continue;     // 追手も跳ぶ幅まで（人の届く距離 − 0.5 m。同じ高さなら 3.82 m）。それより広い隙間は、押して渡る
  const vRun = Math.max(speed, 6.0);
  const D = Math.min(floor.near + clamp(floor.depth / 2, 0.35, 1), vRun * Tn);    // 縁から着く点まで。走りの速さを超えない
  if (D < floor.near + 0.3) continue;            // 届かない → 出さない
  const arc = 弧(D, dy, vRun);                   // 5.2
  if (!体が通る(lip, d, arc)) {{ ふつうの高さの弧でも試す。だめなら continue; }}
  if (仕掛けが道の上(lip, d, D, arc)) continue;   // 5.5
  if (途中に別の縁(lip, d, arc, floor.y, D)) continue;  // 5.5
  score = (dy >= -0.6 ? 0 : 100) + Math.abs(deg); // 同じ高さを先に、次に向きの近さ
}}
```

### 5.2 弧

```js
function 弧(D, dy, v) {{   // D：着く点までの水平距離、dy：着く床 − 踏み切り、v：出したい水平の速さ（重力 20・ジャンプ 7.2）
  const Tn = (7.2 + Math.sqrt(7.2 * 7.2 - 40 * dy)) / 20;                 // ふつうのジャンプの時間（これより高くは跳ばない）
  const lo = Math.max(3, Math.sqrt(40 * (Math.max(0, dy) + 0.2)));        // いちばん低い弧の上向きの速さ（頂点 0.23 m、上の床なら +0.2 m の余裕）
  const Tlo = (lo + Math.sqrt(lo * lo - 40 * dy)) / 20;
  const T = Math.min(Tn, Math.max(D / v, Tlo));
  return {{ T, vy: (dy + 10 * T * T) / T, vh: D / T }};
}}
```

| 例（同じ高さ） | 水平 | 上向き | 時間 | 頂点 |
|---|---|---|---|---|
| ふつうのジャンプ | 6.0 m/s | 7.2 m/s | 0.72 秒（4.32 m） | 1.30 m |
| 走るだけ：着く点まで 3.5 m | 6.0 | 5.8 | 0.58 秒 | 0.85 m |
| 走るだけ：着く点まで 2.4 m | 6.0 | 4.0 | 0.40 秒 | 0.40 m |
| 走るだけ：着く点まで 1.5 m | 5.0 | 3.0 | 0.30 秒 | 0.23 m |
| 試作のジャスト：1.2 m 手前で押す・着く点まで 4.7 m | 7.5 | 6.3 | 0.63 秒 | 0.98 m |

- 踏み切った後は毎コマ、決めた点へ向かう水平の速さに直す（今の着地補助 `edge-assist.js` を、踏み切りから働かせる形）。上向きは踏み切りの 1 回だけ。
- 試作の全跳びのうち、低い弧が通らず、ふつうの高さの弧に替えたのは 旧市街 {arcT.get('high', 0)}/{sum(arcT.values())}・寺 {arcP.get('high', 0)}/{sum(arcP.values())}。
- 計画をやめる時：着いた／状態が normal でなくなった（よじ登り・フック・ジップ・鉄棒・壁走り・ロープ・取っ手）／入力が決めた向きから 60° より外れた（今の着地補助と同じ決まり）／決めた時間 ＋ 0.3 秒を過ぎた。やめた後は素の物理。

### 5.3 走るだけの跳び

- **全操作・全難易度**（今はかんたん操作のカメラだけ）。操作設定に「自動で跳び移る：入／切」を置く（既定は入）。入門・練習場は今までどおり出さない（8 章 STEP 5 で教え方ごと直す）。
- 出る時：地面・立っている（しゃがみ・スライディング中は出ない）・走りの 80%（4.8 m/s）以上・進む向きと体の向きがそろっている・ジャンプを押していない・5.1 の行き先がある。
- 行き先がある間は、縁のブレーキをかけない（今の `skyFlow.armed` と同じ）。縁まで 0.25 m（2〜3 コマ）で踏み切る。向きは、選んだ向きへ直す（30° まで）。
- **行き先が直前で消えても、縁から落ちない**（行き先は毎コマ決め直してよい。消えたら、ふつうに縁で止まる）。縁のブレーキは速さを 1 コマで抑える（`edge-assist.js` の `steer`）。何も無い縁で、縁の 0.1〜1.6 m 手前までブレーキを切ってから戻す 9 通りを走らせた：{BRAKE}（`tools/gap/brake.cjs`）。
- 待ち時間は置かない。前の跳びが着くまで次を出さないだけ（試作は 0.15 秒。0.6 秒にすると、梁が続く所で 1 回ごとに止まる）。
- **降りたい・渡りたくない時**：止まる・歩く（スティックを半分）・しゃがむ。止まって押せば、その場の小さい跳び。操作は足さない。
- **出さない所は今までどおり縁で止まる**：上の床・3 m より深い所・着く所が狭い所・広い隙間（追手が跳べない幅）・遠い所・何も無い縁。押せば今までどおり跳ぶ。

### 5.4 縁の手前で押す跳び＝決め技（`docs/GAP_TRICK_2026-12-24.md`。12/24 18:45 に main へ入った）

決め技は、あちらの設計書と `gap-trick.js` の `planGap`・`flow-vault.js` の `lookGap` が決めている（`?gapTrick=1`。既定は切）。この文書では決めない。要点：

- 技：① 低い前宙（宙 0.5 秒以上・着いた先に床 1.2 m 以上。短い跳びは大股）／② 飛び込み前転／③ プレシジョン（細い足場。着いて 0.12 秒止まる）／④ 前宙で降りる（段差）。
- 得：宙と、着いてから技の動きが終わるまで（0.10〜0.40 秒）噛まれない・入った速さ＋1.5 m/s で 7.5 m/s まで（③ は上乗せなし）。
- 押す所：床の上・4.5 m/s 以上・縁まで 0.38 秒以内（6 m/s で約 2.3 m）。速さと向きは、直近 0.25 秒のいちばん速かった時。段の技（乗り越え）が先。
- 出さない所：壁走りに入る壁の横・ロープ・ジップ・鉄棒・着く所に追手の経路の点が無い・かわしの合図・追手が前 1.9 m 以内／着く所の 0.9 m 以内。**自動ジャンプの押しでは出ない**（`flow-feel.js` の `autoPress`）。
- **少し遅い押し**（12/24 19:36、`flow-vault.js` の `late`。あちらの 18 章。本人の実機「タイミング合わせるの難しい」：押し 22 回のうち 7 回は、自動ジャンプが縁の 0.25 m 手前で先に跳んでいた）：自動ジャンプが跳んでから 0.2 秒以内に自分で押すと、その跳びを、今の放物線のまま決め技に切り替える（宙の残り時間は同じ・控えた着地点へ 7.5 m/s 以下で届く時だけ）。スマホは、今押せば出る間だけジャンプボタンが光る。**走るだけの跳びを全員に入れると、縁の近くで押す人には「自動が先に跳ぶ」が毎回起きるので、この口が決め技の入口の 1 つになる**（縁の約 2.3〜0.25 m 手前で押す人は今までどおり。5.7・8 章 STEP 3）。

**走るだけの跳び（この文書）との違い**（どちらも、行ける所は増やさない）

| | 決め技（main の `planGap`・`GAP_LOOK`） | 走るだけの跳び（この文書の試作） |
|---|---|---|
| 向き | 走っている向きだけ。縁が斜めなら出さない（左右 0.26 m で、縁までの距離の差が 0.5 m より大きい） | 左右 30° まで探して寄せる（下の床へは 15° まで） |
| 縁を見る距離 | 速さ × 0.38 秒（約 2.3 m） | 1.25 m。踏み切るのは縁の 0.25 m 手前 |
| 同じ高さと数える幅 | 0.35 m 下〜0.5 m 上 | ±0.6 m |
| 下の床 | 3.3 m まで（1.5 m 以上は ④） | 3.05 m まで |
| 隙間の幅 | ふつうのジャンプの届く距離 − 0.2 m（同じ高さで 4.12 m） | − 0.5 m（3.82 m。追手に跳ばせている幅と同じ） |
| 狭い切れ目 | 0.4 m 未満は隙間でない | 0.6 m 未満は跳ばない（歩いて越える） |
| 着く床の奥行き | 0.5 m 以上（1.3 m 未満は ③） | 0.9 m 以上（降りる時 0.6 m） |
| 着く点 | 押した所から、ふつうのジャンプの距離（平らなら約 4.3 m）。床が足りなければ手前へ。向こうの縁から 0.5 m（① は 0.4 m）は先 | 着く床の縁から 0.35〜1 m（奥行きの半分） |
| 速さ | 入った速さ ＋1.5 m/s・7.5 m/s まで | 走りの速さのまま（6.0 m/s） |
| 途中の当たり | 飛ぶ線のどこでも体が当たらない | 途中の別の縁（梁）と仕掛けを避ける（5.5） |

- **同じ高さで 3.82〜4.12 m の隙間は、押した人だけが渡れる所のまま**：追手に跳ばせている幅は 3.82 m まで（`tools/zombie-gaps.cjs`）。今も、縁の近くで押したふつうのジャンプなら届く幅で、決め技でも渡れる（遠くから押すと出ない＝縁の近くで押す）。走るだけの跳びは出さない。
- 着く点が違うのは、狙いが違うため：走るだけの跳びは、狭い屋根を跳び越えない手前寄り。決め技は、1 回転できる奥。**手前寄りの点を決め技に使うと、① の低い前宙の出番が減る**：① の形の 旧市街 {FK['town']['n']}・寺 {FK['temple']['n']} か所（「走るだけで渡る・降りる」から ②③④ の形を除いた物。着く床の横幅は見ていない）で、縁の 1.2 m 手前で押して宙 0.5 秒以上になるのは {FK['town']['p12'][0]}・{FK['temple']['p12'][0]} か所、床が続く所は奥へ着かせると {FK['town']['p12'][1]}・{FK['temple']['p12'][1]} か所（地形から数えただけ）。決め技の着く点は、今のまま（奥）がよい。
- この文書の仕分けで見た、技の形：「走るだけで渡る」旧市街 {TK['town']['G']}・寺 {TK['temple']['G']} か所（うち隙間 2.5 m 以上＝② の形は {TK['town']['wide']}・{TK['temple']['wide']}）／「走るだけで降りる」{TK['town']['B']}・{TK['temple']['B']} か所（うち落差 1.5 m 以上＝④ の形は {TK['town']['drop']}・{TK['temple']['drop']}）。
- ③：走るだけの跳びは、奥行き 0.9 m（降りる時 0.6 m）以上で出す。それより狭い「着く所が狭い（押して渡る）」{TK['town']['narrow']}・{TK['temple']['narrow']} か所は、押した時だけ＝③ の出番（あちらの 13 章「奥行き 1.3 m 未満の足場を、自動ジャンプで跳ばせるか」への答え）。
- ④：走るだけで降りるのは 3 m まで（9 章の 3）。同じ縁で、押すと ④・押さないと、ふつうの姿勢で降りる。
- **走るだけの跳びが出た直後の押し**：今は `skyFlow.autoFresh`（0.3 秒）が、その押しを捨てる。走るだけの跳びの後 0.10 秒以内の押しを、残りの距離で決め技に替える案（後の段階。今の `lookGap` は床の上でしか出ない）。
- 押す順番（同じボタン）：① かわしの合図 → かわし（`parry.js`）② 段差の手前 → 乗り越えの技 ③ 隙間の手前 → 決め技 ④ ふつうのジャンプ（main の作りのまま）。
- 連続に数える（`flow-feel.js` の `MOVES`）のは決め技だけ。走るだけの跳びは「意図した技」ではないので数えない。
- **この文書の「ジャスト」の数字（4.2・4.6）の読み方**：決め技が入る前に、速さだけ足して測った試作（`min(7.5, max(入った速さ, 6.0) + 1.5)`・5.2 の弧・着く点は 5.1）。押した所は縁の 1.2 m 手前と 0.3 m 手前。本物の決め技の結果は 4.12。

### 5.5 出さない時（走るだけの跳びも決め技も）

- **仕掛けが道の上にある**：鉄棒・ジップの乗り口・はしご・取っ手・爆風樽・復帰ロープ・壁走りに入る壁の横。決め技のために、main の `flow-vault.js` の `gimmick()` が 12/24 夜に広げた見方（先へ 2.2 m・横 1 m・上 4.4 m まで）を、走るだけの跳びにも使う。試作は、復帰ロープを「`SKY_ROPE_STATIONS.STATIONS` の跳ぶ位置から半径 `GRAB.r`＋0.2 m・高さ `parkY - dyLow`〜`parkY + dyHigh` を、弧が通るか」で見た。
- **途中に別の縁がある**：弧の途中（着く点の 0.2 m 手前まで）、体の 0.35・0.6 m 前で、足より 0.5〜2.1 m 上に、着く床と違う高さの上面がある（4.4 の梁）。
- **追手**：着く点の 0.9 m 以内に追手がいる（`flow-vault.js` の `chaser` の `landing`）。決め技は、かわしの合図が出ている・追手が前 1.9 m 以内でも出さない（かわしが先。決め技の設計書 3 章と同じ）。走るだけの跳びは、前の追手では止めない（止めると縁で追いつかれる）— ここは追手を入れて測っていない。
- 寺の「人だけつかめない縁」（`skyNoGrab`）を着く床に使ってよいかは、試作では見ていない（STEP 1 で、乗り越えの技と同じ扱いにするかを決める）。

### 5.6 手で押した跳び（決め技の窓の外）

- 今までどおりの弾道＋今の着地補助。**ふつうの弾道で着く床がある時は何もしない。**
- 弾道の先が隙間で、5.1 の行き先がある時だけ、走るだけの跳びと同じ弧に替える（早押し・止まってからの押しの救い。後の段階）。
- 何も無い縁からの跳び：イージーは `keep` が今のまま。ノーマルにも入れる（60 秒を越えるまで。9 章の 5・8 章 STEP 4）。

### 5.7 ほかの仕組みとの関係

| 仕組み | どうする |
|---|---|
| `flow-feel.js` の隙間の自動ジャンプ（12/22） | `?gapAuto=1` の時は新しい方が出す。`skyFlow.armed`・`autoFresh`・`stats.autoJumps` は同じ意味で残す |
| `edge-assist.js` の縁のブレーキ | 行き先がある間は効かせない（今と同じ）。行き先が無い縁は今のまま止める |
| `edge-assist.js` の着地補助 | 計画がある間は働かせない（二重に直さない）。計画をやめたら戻す |
| `flow-vault.js`（乗り越えの技）・`gap-trick.js`（決め技） | 決め技も `flow-vault.js` が人を動かす（同じ口）。スイッチは `vault-switch.js` の `gap`、上限は同じ `LEAP.boost`・`cap`。段差（乗り越えの技）が先。走るだけの跳びの口は `step(dt)` の隣。**走るだけの跳びの踏み切りは、乗り越えの技・決め技の「押した」に数えない**（`flow-vault.js` の受け口は `c.jumpBuf > 0` を見る。試作は `jumpBuf` を立てて跳ぶので、段差の手前で乗り越えの技が出た＝冒頭の「測り直し」） |
| `parry.js`（かわし） | かわしが先。走るだけの跳びの直後 0.3 秒の押しは、今の自動ジャンプと同じ扱い：0.2 秒までは決め技への切り替え（`flow-vault.js` の `late`）を試し、切り替わらなければ捨てる（空中の蹴りに数えない） |
| 少し遅い押し（`flow-vault.js` の `late`・`pending`） | 走るだけの跳びが踏み切る瞬間に、決め技の計画を控える（`pending`）。直後 0.2 秒の押しで `late` を呼ぶ（今は `flow-feel.js` の自動ジャンプだけが呼ぶ）。**`late` は「今の放物線のまま、控えた着地点へ」飛ばすので、宙の時間が短い低い弧（5.2）では、奥の着地点へ 7.5 m/s 以下で届かず、切り替わらない所が出るはず（未測定。計算では、幅 2 m の隙間・奥行きの深い床で、跳んで 0.1 秒後に押すと 8.4 m/s が要る＝切り替わらない。幅 3 m なら 6.1 m/s で切り替わる）**。控える計画を走るだけの跳びの着く点にする（着く所は同じ・着いた後の速さと噛まれない時間だけ付く）か、切り替える時に弧を替えるかを、STEP 3 で測って決める |
| `easy-help.js` の `keep`・光る道 | そのまま。跳ぶ前に着く床の縁を光らせるのは、光る道と同じ見た目（6 章） |
| `fall-save.js`（命綱） | そのまま |
| `zombie-gaps.js` | 走るだけで渡れる所は、追手も跳べること（4.10）。`node tools/zombie-gaps.cjs` を回す |
| `rule-flags.js` | `gapAuto` を RULE に足す（URL に付けたランは `channel:dev`。`gapTrick` は登録済み）。演出だけの切り替えは LOOK |
| `telemetry-probe.js` | 走るだけの跳びは `jumpAccepted(t, 'gap_auto')`・`stats.gapAuto`。決め技は `gap_tuck` など（`'gap_'` ＋ 技の名前）・`stats.gapTricks`（`flow-vault.js` が出している）。出した後、D1 の `diagnostics.jumps[].source` で使われ方と落下を 4.9 と比べる |
| 記録・ゴースト・再生 | 人の動きを毎コマ直す処理なので、再生が位置で動くことを `?ownerReplay` で確かめる |
| 操作設定・コツ・入門 | 設定に入／切。コツ（`tips-demos.js`）の「跳び移り」の図と `steps`、入門の文は STEP 5 で一緒に直す（AGENTS.md 1 章の決まり）。文言を足したら訳も |
| `ranked-rules.js` | 走るだけの跳びは、速さ（6.0 m/s）も届く範囲も変えない。決め技は 7.5 m/s・技の間は噛まれない。版は、既定にする時に本人が決める（9 章） |

### 5.8 数字（試作の値。変える時は `tools/gap/sim.cjs` で測り直す）

| 名前 | 値 | 意味 |
|---|---|---|
| `fan` | 0・±10・±20・±30° | 探す向き（`easy-help.js` の `keep` の `TURNS` と同じ） |
| 幅 | 人の届く距離 − 0.5 m まで（同じ高さ 3.82 m・1 m 下 4.5 m・3 m 下 5.6 m） | 追手も跳ぶ幅（`tools/zombie-gaps.cjs` と同じ物差し） |
| `up` / `down` | +0.6 m / 3.05 m | 走るだけで行く高さの差（今の自動は −3〜+0.6） |
| `lowFan` | 15° | 下の床は、ほぼまっすぐの時だけ |
| `minDepth` | 0.9 m（同じ高さ）・0.6 m（下） | 着く所の奥行き |
| 着く点 | 床の縁から 0.35〜1.0 m（奥行きの半分） | |
| `look` | 1.25 m（走るだけ）・速さ × `LEAP.lead`（決め技。0.38 秒＝約 2.3 m） | 縁を探す距離 |
| 出る速さ | 走りの 80%（4.8 m/s）以上 | 走るだけの条件（今の自動と同じ） |
| `vyMin` | 3.0 m/s | いちばん低い弧 |
| 決め技の窓 | `flow-vault.js` の `LEAP.lead`（0.38 秒） | 決め技の設計書 3 章。この文書の測定は、縁の 1.2 m・0.3 m 手前で押した 2 通り |
| `boost` / `cap` | +1.5 / 7.5 m/s | 乗り越えの技と同じ物を使う |
| 割れ目 | 0.6 m 未満 | 跳ばない（歩いて越える） |

## 6. 演出（本人「演出などもアドバイスあれば」）

守る線：点にならない数字は画面に出さない（12/13）・視野はつないだ数では広げない・かわしの橙／赤と色を分ける。**体の動きは決め技の設計書で決まった**（4 技・姿勢 6 つ。本人「キャラのモーションってこれ以上増やせないの？」）ので、ここは絵以外。

1. **跳ぶ前：着く床の縁を細く光らせる。** 行き先が決まった瞬間（縁の 1.25 m 手前）から、着く床の手前の縁に細い線。イージーの「道が光る」（`easy-help.js` の `glow`）と同じ見た目。どこへ跳ぶかが先に分かり、勝手に動かされた感じが減る。全難易度で出すかは実機で決める（ハードは切、でもよい）。**決め技の設計書 7 章は、同じ「着地先の縁の光」を ② の届かない隙間の合図（走って押せば届く）に使う。同じ見た目に 2 つの意味を持たせない**：走るだけの行き先と ② の合図は、色か形を分ける（実機で決める）。
2. **決め技の合図：踏み切る縁の線を、押せる間（縁まで 0.38 秒）だけ明るくする。** スマホのジャンプボタンの光は、12/24 19:36 に入った（`#tJump.gap-ready`。今押せば出る間だけ・滑れる斜面のボタンと同じ色。あちらの 18 章。親指で隠れないかは本人の実機待ち）。残りは縁の線（PC にはヒントが無い）。色は白〜水色。
3. **決まった時の音**：乗り越えの技と同じ踏み切り＋風を切る音（`flow-vault.js` の `begin`）。続けて決める（2.6 秒以内）たびに、音を半音ずつ上げる（4 回で 1 巡）。画面に数字・「PERFECT」は出さない。
4. **体の動き**：決め技の 4 技（`docs/GAP_TRICK_2026-12-24.md` の 4・5・8 章。① は低い前宙＝16 章）。この文書の前の案（今ある形の並べ替え：前宙・大またぎ・ひねり）は取り下げ。
5. **カメラ**：足さない。7.5 m/s の間は、疾走感のカメラ（`rush-feel.js`）が「走りより速い分だけ」視野を開く。首巻き（`runner-scarf.js`）も速さで伸びる。
6. **着いた時**：足元の小さい砂ぼこり＋はっきりした足音 1 回。止まらない。
7. **走るだけの跳びは地味に**：ふつうのジャンプの姿勢・音のまま、何も足さない。差が、押す理由になる（本人「自動ジャンプだとただのジャンプだけど、決め技だとその間無敵＋ちょっと早い」）。
8. **追手で見せる**：決め技の後 0.6 秒、後ろの追手のうなり声を少し遠くする（音だけ。位置の情報は変えない範囲で）。隙間で追手が遅れるのが分かる。やるなら最後。
9. **教え方**：本番中の 1 行（`skyEntry.coach`）に「縁の手前でジャンプ → 速く渡る」を 1 つ。走るだけの跳びが 3 回出た後に出す。コツ（`tips-demos.js`）に 1 項目。練習場に、4.7 のリズム区間と同じ形の梁の列を 1 本。

## 7. マップ別（基準は共通。違いだけ）

- **旧市街**：縁の {pct(T['raysVoid'], T['rays'])}% が何も無い（町の外周と、下の通路の上）。走るだけの跳びだけでは落下は半分しか減らない（4.9）。`keep` と一緒に考える。ロープ 2 本（(-34, -22)・(-53, 0)）・鉄棒 13 本が道の上にある。西の塔の中段（4.4）。
- **寺**：地面がどこにもあり、町の外へは落ちない（実プレイの落下 0）。深い落下は 3.2 m 以上の段の飛び降り。今の自動を全員に入れると {len(P['nowFalls'])} 回（斜めから入った時に、3.5〜6.9 m の段を飛び降りる）。案 B は {len(P['newFalls'])} 回。高い所（7 m より上）は「押す」が残る（4.11）。前を押すだけで続く区間は寺の方が多い（4.7）。

## 8. 段階（STEP）と完了条件

決め技の設計書の STEP と並べた順番。どれも既定は切のまま進め、既定にするのは最後（本人の実機の後）。

| 順 | 中身 | どの設計書の STEP | 切り替え | 状態 |
|---|---|---|---|---|
| 1 | 道具と設計書を入れる | この文書 STEP 0 | — | 済み（12/24） |
| 2 | 決め技の動きと絵 | 決め技 STEP 1 | `?gapTrick=1` | 済み（12/24。① は低い前宙に替わった） |
| 3 | 着く所を決める部品 | この文書 STEP 1 | 何も動かさない | 済み（12/24 夜。13 章） |
| 4 | 走るだけの跳び | この文書 STEP 2 | `?gapAuto=1` | 済み（12/24 夜。13 章。既定は切） |
| 5 | 決め技の出る条件・噛まれない・速さ・③ | 決め技 STEP 2〜4 | `?gapTrick=1` | 済み（12/24 18:45。22:22 から既定）。この文書 STEP 3 の確かめも済み（13 章） |
| 6 | `keep` をノーマルにも | この文書 STEP 4 | `?help=glow,keep,keep60`・`?gapAuto=1` | 済み（12/24 夜。13 章。既定は切） |
| 7 | 演出と教え方 | この文書 STEP 5 | `?gapAuto=1` の中（光だけ外すのは `?gapShow=0`） | 6 章の 1・2・3・5・6・7 と本番中の 1 行・操作設定の入／切。入門と練習場の文・8（うなり声）はまだ（13 章） |
| 8 | ② の届かない隙間 | 決め技 STEP 5 | `?gapFar=1` | |
| 9 | 本人の実機 → 既定にする | 決め技 STEP 6・この文書 STEP 6 | | |

5 は先に済んだ（着く所は `planGap` が決めている）。3 は、その `planGap` を元にする（5.1）。6 はほかと独立。

**STEP 0：道具を入れる**（この文書と `tools/gap/`）— 済み（12/24）
- 完了：main の版 `{VER}`（`0ad2df2`・`fc6e17d` でも、抜き取りで同じ）で `sites.cjs`・`sim.cjs`・`recheck.cjs` を回した結果が、リポジトリに置いた 12/24 の結果（`tools/gap/data/base-2026-12-24/`。場所は 旧市街 {T['sites']:,}・寺 {P['sites']:,}）と **1 本も違わない**（`python3 tools/gap/base.py unpack /tmp/gap-base && python3 tools/gap/compare.py /tmp/gap-base`）。12/24 に確かめたのは抜き取りの走らせ直し（5,936 本で 0 本。冒頭）で、通しの 2 回めは回していない。地図・跳び方を変えた後は、違った所を説明できること。

**STEP 1：着く所を決める部品**（決め技の `planGap` を元に、走るだけの跳びの決まり＝5.4 の表の右の列で呼べる形にする。別のファイルに分けるかは、その時に決める。まだ何も動かさない）
- 完了：`tools/gap/sim.cjs` に本物の部品を使う入力を足し、全場所で「出す／出さない」と着く点が試作（`r*`）と合う（違う所は理由つきの一覧）。決め技の側は前と同じ（`bench/gap-trick.test.cjs`・`bench/gap-trick-browser.cjs`・`node tools/gap/scan.cjs`）。単体の検査に、5.2 の表の数字。

**STEP 2：走るだけの跳び**（`?gapAuto=1`、RULE）
- 完了（両マップ）：
  1. 全部の場所 × 5 つの入り方 ＋ 何も無い縁で、**深い落下・町の外が 0**（`sim.cjs` → `recheck.cjs`）。
  2. ロープに乗る 0。ジップ・鉄棒は試作以下（旧市街 {gnames({k: v for k, v in T['gadgets']['new'].items() if k in ('gadget:zip', 'gadget:swing')})}・寺 {gnames({k: v for k, v in P['gadgets']['new'].items() if k in ('gadget:zip', 'gadget:swing')})}）。
  3. 同じ高さの隙間で着いた数が、試作（旧市街 {lvB[0]['land']}/{lvB[0]['n']}・寺 {lvB[1]['land']}/{lvB[1]['n']}）から 3 以上減らない。
  4. 押さない人の模型（`walk.cjs`）で落下 0。
  5. 追手：`node tools/zombie-gaps.cjs`（人だけ跳べる隙間が増えない）・4.10 の一覧を片づける・`tools/chase-respite.cjs`・`tools/loop-bot/steady.cjs`（輪で持つ時間が延びない）。
  6. 今ある検査：`bench/flow-feel-browser.cjs`・`bench/landing-assist-browser.cjs`・`bench/easy-keep-browser.cjs`・`bench/jump-keep-browser.cjs`・`bench/fall-save-browser.cjs`・`bench/parry-press-browser.cjs`・`tools/auto-jump-walk.cjs`・`tools/run-snags.cjs`・`bench/rule-flags.test.cjs`。
- `?gapAuto=0`（と URL なし）は、前と 1 コマも変わらないこと（`node tools/device-fps/same-build.cjs <前の版のフォルダ>` で「違うコマ なし」）。

**STEP 3：決め技と合わせて確かめる**（`?gapAuto=1&gapTrick=1`）
- 完了：
  1. 走るだけの跳びの踏み切りで、決め技・乗り越えの技が出ない（5.7。今の自動ジャンプは `flow-feel.js` の `autoPress` で断っている。走るだけの跳びも同じ受け口に入れる）。跳んだ直後 0.2 秒の押しでは、決め技に切り替わる（`late`。5.7 の「少し遅い押し」の行：低い弧で切り替わる所の数を `LATE=1 node tools/gap/scan.cjs` と同じ測り方で数え、控える計画をどちらにするか決める）。
  2. この文書の場所の一覧で、決め技あり・なしの手押しを比べ直す（4.12 と同じ測り方）：技なしでは落ちなかったのに落ちる所が 0（12/24 夜の結果は 4.12）。
  3. 同じ高さの隙間で、決め技が走るだけの跳びより速い（試作のジャストは、中央値で 旧市街 {med(T, 'r0-j12')['median']:.2f} 秒・寺 {med(P, 'r0-j12')['median']:.2f} 秒）。
  4. 乗り越えの技・決め技の検査（`bench/flow-vault-browser.cjs`・`bench/gap-trick-browser.cjs`・`tools/vault/race.cjs`・`tools/vault/scan.cjs`・`node tools/gap/scan.cjs`）が前と同じ・かわしが先（`bench/parry-browser.cjs`）。
  5. **輪**：4.7 の区間をつないで元へ戻れる輪を、`tools/loop-bot/` の走者（Shift は押さない・`steady.cjs`）に、走るだけの跳び＋決め技で回らせ、ノーマルで持つ時間が今より延びないこと（7.5 m/s はノーマルの追手 6.4 m/s より速く、技の間は噛まれない。決め技だけの溝の輪は、あちらの 17 章で 15.0 → 13.5 秒。延びるなら `camp-rush.js` の先回りの対象に入れるか、その区間の決め技を見直す）。

**STEP 4：`keep` をノーマルにも**（9 章の 5。`easy-help.js`）
- 中身：`keep`（ふつうのジャンプで町の外へ落ちない）が効く人を、光る道（`glowOn`）と同じ線にする＝イージーと、ノーマルで 60 秒を越えるまで（`skyNightSteps.goal() === 60`）。
- 完了：`bench/easy-keep-browser.cjs`・`bench/jump-keep-browser.cjs`。ノーマルで 60 秒を越えた人・ハード以上は、前と 1 コマも変わらない。出した後 1 週間、ノーマルの落下（4.9：先に床が無いか届かない縁からの跳びが {nofloor['normal']}%）を D1 で比べる。
- 順位の対象（ノーマル）の決まりが変わる。版は本人が決める（9 章）。

**STEP 5：演出と教え方**（LOOK）
- 完了：6 章の 1〜3・5〜9（体の動きは決め技の設計書）。操作設定の「自動で跳び移る：入／切」。`bench/tip-cards-browser.cjs`・訳。入門と練習場の文。

**STEP 6：本人の実機 → 既定にする**
- 版（9 章）・`foundation-runtime.js` の `BUILD`・Y8 の zip・`python3 size_check.sh`・`python3 tools/version-check.py`・AGENTS.md（12 章）。出した後 1 週間、D1 の `gap_auto`／`gap_tuck` など／落下を 4.9 と比べる（D1 の読み取りは 1 日 500 万行まで。索引で範囲を切って読む）。

## 9. 決まったこと（12/24、本人「上記で良い」）

| | 決め | 中身 |
|---|---|---|
| 1 | 走るだけの跳びは、全難易度・全操作に入れる | 操作設定で切れる（既定は入）。行ける所も速さも増えない |
| 2 | 弧は案 B | 走りの速さのまま低く（案 A より、降りる跳びで 1 回 {med(T, 'q0-r0', 'timeDown')['median']:.2f} 秒速い） |
| 3 | 走るだけで降りるのは 3 m まで | 今の自動と同じ。実機で「勝手に降ろされる」と感じたら 1.1 m（その時に本人が決める） |
| 4 | 縁の手前で押す跳び（決め技）を入れる | 乗り越えの技と同じスイッチ・同じ上限（7.5 m/s）。AGENTS.md 3 章「技で加速しない」の例外に足す（既定にする時） |
| 5 | `keep`（押しても町の外へ落ちない）をノーマルにも | 60 秒を越えるまで（光る道と同じ線） |

4 の今の形：12/24 18:45 に、押すと出る所まで main に入った（`vault-switch.js` の `gap`＝`?gapTrick=1` のときだけ・既定は切）。本人が実機で見てから、既定にする（＝乗り越えの技と一緒に入／切）。

**まだ決めていないこと**

- ランキングの版：走るだけの跳び（押さない人が渡れるようになる）・決め技（7.5 m/s・技の間は噛まれない）・ノーマルの `keep`。既定にする時に本人が決める。上げるなら Worker が先（AGENTS.md 1 章）。
- 着く床の縁を光らせる合図を、どの難易度で出すか。② の届かない隙間の合図と、どう見分けるか（6 章の 1）。
- 決め技の ② の届かない隙間（`?gapFar=1`。決め技の設計書 7・13 章）。

## 10. 道具（`tools/gap/`）

実ゲームのページを開いて測る。1 マップ 約 {MINS} 分（2 コアで 2 マップ並べられる）。**同じ版なら、いつ・どの順番で・何回走らせても同じ結果になる**（仮想の時計・走りごとにゲームを最初から。冒頭の「測り直し」）。

```
node tools/gap/sites.cjs town                  # 1) 地形：縁と行き先 → out/sites-town.json（寺は temple）
node tools/gap/gadgets.cjs town                #    仕掛けと場所の名前（図に使う）
node tools/gap/sim.cjs town                    # 2) 入力を変えて走らせる → out/sim-town.json
node tools/gap/recheck.cjs town                # 3) 深い落下を、踏み切った所からの落差で見直す
node tools/gap/chains.cjs town                 # 4) 前を押すだけで続く区間
node tools/gap/walk.cjs town 60                # 5) 押さない人の模型
node tools/gap/zcheck.cjs town                 # 6) 追手も渡れるか
node tools/gap/brake.cjs town                  # 7) 行き先が直前で消えても、縁で止まれるか（5.3）
SAVE=trick QUERY='&gapTrick=1' ONLY=lip,e1 node tools/gap/sim.cjs town   # 8) 本物の決め技で、手で押す 2 通り → out/trick-town.json（4.12）
node tools/gap/falls.cjs && node tools/gap/jumps.cjs   # 実プレイ（data/*.txt）を当時の地図に当てる
python3 tools/gap/stats.py && python3 tools/gap/report.py && python3 tools/gap/doc.py   # 集計・図のページ（out/pub/）・この文書（out/。`doc.py <置く所>` で場所を変える）
```

- `page.js`：ページの中で動く部品（床の読み取り・縁と行き先・走らせ方・試作 `P2`）。**試作は測るための写しで、本番のコードではない。**
- 走らせた結果の言葉：`cross` 決めた床に着いた／`level` 同じ高さの別の床／`lower` 3.2 m までの下の床／`up` 上の床／`deep` 3.2 m より深い／`void` 町の外（9 m 以上）／`stay` 縁で止まった／`gadget:*` 仕掛け／`walked` 歩いて越えた。
- 本番の部品ができたら、`sim.cjs` の `r*` を本物に差し替えて同じ表を出す。
- 同じフォルダの `scan.cjs` は、決め技の測定の道具（決め技の設計書 17 章）。この文書の地形の洗い出しは `sites.cjs`。
- `QUERY='&vault=0' node tools/gap/sim.cjs town`：URL に切り替えを足す（全部の道具に効く）。`OUT=<フォルダ>`：結果の置き場所を変える（前の結果と比べる時）。`FROM=500 LIMIT=20`：500 番めから 20 か所だけ。
- `python3 tools/gap/compare.py <前のフォルダ> [<後のフォルダ>]`：2 つの結果を、場所ごと・入力ごとに比べる。12/24 の結果は `tools/gap/data/base-2026-12-24/`（`python3 tools/gap/base.py unpack <フォルダ>` で広げる）。足場・仕掛け・跳び方を変えた後は、これと比べて「違った走り」を全部読む。
- 同じフォルダの `shots.cjs`・`spots.json` は、決め技の連続写真の道具（`docs/GAP_TRICK_2026-12-24.md` の 15 章）。

## 11. 確かめていないこと

- **追手を入れていない。** 逃げ切りやすさ・輪・追いつかれ方は STEP 2 で測る。走るだけの跳びが、前に追手がいる時にどうするか（5.5）も未定。
- 人のプレイではない。場所ごとに代表の 1 本・5 つの入り方だけ。壁沿い・曲がりながらの入り方は見ていない。
- 実プレイは Y8 の 11 月の版・キーボードが約 9 割。スマホの親指での押す間合いは未確認。
- 決め技の窓（0.38 秒）・低い弧の見た目・酔い・「勝手に動かされる」感じは、実機でしか分からない。
- ジャストの試作は簡易版（4.2。速さだけ）。本物の決め技で走らせたのは、手で縁の 0.25 m・1 m 手前から押す 2 通りだけ（4.12）。縁の 1 m より手前（0.17〜0.38 秒）の押し・少し遅い押し（跳んだ後 0.2 秒）・斜めの入り方・追手がいる時の噛まれない時間は、こちらでは測っていない（決め技の設計書 17 章の測定は、別の場所の選び方）。
- 決め技を続けた時の追手との間合い（7.5 m/s はノーマルの追手より速い・技の間は噛まれない）・輪で持つか。
- 鉄棒の当たりの取り方が甘い（4.5）。
- 入門・練習場・固定カメラ（`?cameraTrial=fixed`）・一人称は見ていない。

## 12. AGENTS.md に足す文（案。既定にした時）

12/24 に、設計の段階の案内（この文書と `tools/gap/` の場所・本人の決め）を AGENTS.md 2 章に足した。下は、既定にした時に差し替える文。

2 章に：

> **跳び移り**（`gap-trick.js` の `planGap` を元にした部品、`docs/GAP_LEAP_2026-12-24.md`。本人「移動先がある場合は自動で」「タイミングよくジャンプすると決め技とか早くなったり」）：走って縁に来ると、着く所を先に決めて、そこに着く弧で跳ぶ（同じ高さ〜3 m 下・左右 30° まで・速さは走りのまま）。縁の手前で押すと決め技（`gap-trick.js`。届く隙間は増やさない・7.5 m/s まで・技の間は噛まれない）。上の床・3 m より深い所・狭い所・遠い所・仕掛けの前・途中に梁がある道は、押さないと跳ばない。**足場・仕掛けを足したら `tools/gap/` を回して、深い落下 0・仕掛けに勝手に乗らない・追手も跳べる、を見る。**

2 章の「下から簡単に登れる箇所は最小限。高台は跳び移りの技術が要る代わりに、ゾンビを撃ち落とせる。」は、次の言い方に：

> 下から簡単に登れる箇所は最小限。高台へは、押して渡る・降りる跳び（上の床・遠い床・深い段）と仕掛けの技術が要る代わりに、ゾンビを撃ち落とせる。同じ高さの隙間は、走るだけで渡れる（追手も跳ぶ）。

3 章の「例外は、段差の手前で押す乗り越えの技だけ」に、「と、隙間の手前で押す決め技」を足す（決め技の設計書 2 章と同じ）。
"""
import sys
_out = sys.argv[1] if len(sys.argv) > 1 else 'GAP_LEAP_2026-12-24.md'   # 13 章（作った物の記録）は手で書いた物：今あるファイルから引き継ぐ
_have = open(os.path.join(HERE, '..', '..', 'docs', 'GAP_LEAP_2026-12-24.md'), encoding='utf8').read() if os.path.exists(os.path.join(HERE, '..', '..', 'docs', 'GAP_LEAP_2026-12-24.md')) else ''
_k = _have.find('\n## 13. '); DOC += _have[_k:] if _k >= 0 else ''
open(_out, 'w').write(DOC)   # 例：python3 tools/gap/doc.py ../../../docs/GAP_LEAP_2026-12-24.md（out/ から見た道）
print('GAP_LEAP_2026-12-24.md', len(DOC), '字', DOC.count('\n'), '行')
json.dump({'ver': VER, 'new': NEW, 'old': OLD, 'first': FK, 'trick': TK, 'trickCmp': TC, 'brake': {'town': [_bt[0], dict(_bt[1])], 'temple': [_bp[0], dict(_bp[1])]}}, open('doc-facts.json', 'w'), ensure_ascii=False)   # README・AGENTS.md に写す数字（手で写し間違えないため）
