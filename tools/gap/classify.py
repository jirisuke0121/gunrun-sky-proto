# 場所ごとの仕分け（地形の種類 × 実際に走らせた結果）。stats.py・report.py が使う。
import json, collections, os
OUT = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')   # 結果は tools/gap/out/（OUT=<フォルダ> で変える。lib.cjs と同じ）
os.makedirs(OUT, exist_ok=True); os.chdir(OUT)

LAND = ('cross', 'level', 'lower', 'up')            # どこかの床に着いた（深い落下・町の外ではない）
FALL = ('deep', 'void')                             # 3.2 m より深く落ちた・9 m 以上落ちた（旧市街では町の外）

AUTO = 'r0'                                         # 案の本体：着く所を決め、走りの速さのまま渡る（仕掛けの道は避ける）
AUTO5 = ('r0', 'r15', 'r-15', 'r30', 'r-30')
ALT5 = ('q0', 'q15', 'q-15', 'q30', 'q-30')         # 比べる相手：ふつうの高さの弧
NOW5 = ('auto', 'a15', 'a-15', 'a30', 'a-30')       # 今の自動（12/22 の決まり）を全員に

def load(n, tag=''):
    scan = json.load(open(f'sites-{n}.json')); sim = json.load(open(f'sim-{n}{tag}.json'))
    S = {s['id']: s for s in scan['sites']}
    for k, row in sim['sites'].items():
        if int(k) in S: S[int(k)]['sim'] = row
    # 「深く落ちた・宙のまま」と出た走りは、踏み切った高さからの落差で見直した結果（recheck.cjs）に置き換える
    if os.path.exists(f'recheck-{n}{tag}.json'):
        for o in json.load(open(f'recheck-{n}{tag}.json')):
            if isinstance(o['id'], int):
                row = S.get(o['id'], {}).get('sim', {}).get(o['m'])
            else:
                row = sim['voids'][int(o['id'][1:])].get(o['m'])
            if row is not None and row.get('why') == o['was']:
                row['why0'] = row['why']; row['why'] = o['fix']; row['worst'] = o['worst']; row['re'] = {k: o.get(k) for k in ('dec', 'worstAt', 'lands', 'end', 'hit')}
    # ジャストの試作（j12・j03）は幅の決まりを見ていない。広い隙間では出さず、ふつうのジャンプになる（設計書 5.4）ので、そこは手で押した結果（e1・lip）に置き換える
    for s in S.values():
        r = s.get('sim')
        if not r or s['kind'] == 'far' or not too_wide(s): continue
        for m, base in (('j12', 'e1'), ('j03', 'lip')):
            if m in r and base in r: r[m] = dict(r[base], wide=True)
    return scan, sim, S

def gadget(w): return isinstance(w, str) and w.startswith('gadget')
def reach(dy, v=6.0, JV=7.2, G=20.0):
    d = JV * JV - 2 * G * dy
    return 0 if d < 0 else v * (JV + d ** .5) / G
WIDE = .5                                          # 走るだけで渡る幅は「人の届く距離 − 0.5 m」まで（tools/zombie-gaps.cjs が追手に跳ばせる幅と同じ物差し）
def too_wide(s): return s['across'] > reach(s['dy']) - WIDE
def W(s, m): return (s.get('sim', {}).get(m) or {}).get('why')

def classify(s):
    """戻り値：(cls, 理由)。G＝走るだけで渡る／B＝走るだけで降りる／Y＝押す／O＝届かない／X＝数えない。"""
    r = s.get('sim')
    if not r or 'none' not in r: return 'X', 'no-sim'
    none, lip = W(s, 'none'), W(s, 'lip')
    if none == 'no-runup' or lip == 'no-runup': return 'X', '助走が取れない'
    if none != 'stay': return 'X', '押さなくても進む（歩ける・登り・仕掛け）'
    kind, drop, a = s['kind'], -s['dy'], W(s, AUTO)
    if a in ('cross', 'level', 'lower', 'up') or gadget(a):
        if gadget(a): return 'G', '走るだけで仕掛けへ届く'
        if kind in ('down', 'drop') or a == 'lower': return 'B', '走るだけで降りる'
        return 'G', '走るだけで渡る'
    if a in FALL: return 'Y', '要確認：案の自動で深く落ちた'
    # 案の自動は止まる所
    plan = W(s, 'plan')
    if gadget(lip) or gadget(plan): return 'Y', '仕掛けを使う（押す）'
    ok = (plan in LAND) if plan else (lip in LAND)
    if ok or lip in LAND:
        if kind == 'up': return 'Y', '上の床（押して渡る）'
        if kind != 'far' and too_wide(s) and not (kind in ('down', 'drop') and drop > 3.05): return 'Y', '広い（追手が跳べない幅。押して渡る）'
        if kind in ('down', 'drop') and drop > 3.05: return 'Y', '3 m より深い（押して降りる）'
        if kind in ('level', 'crack') and s['depth'] < .9: return 'Y', '着く所が狭い（押して渡る）'
        if kind == 'far': return 'Y', '遠い（押せば届く）'
        return 'Y', '押して渡る・降りる'
    return 'O', '届かない'

def table(S):
    out = collections.Counter(); why = collections.Counter()
    for s in S.values():
        c, w = classify(s); s['cls'] = c; s['clsWhy'] = w; out[c] += 1; why[(c, w)] += 1
    return out, why

def tally(L, m):
    c = collections.Counter()
    for s in L:
        r = s['sim'].get(m)
        if not r: continue
        w = r['why']
        if m == 'stand' and r.get('takeSpeed') is None: w = '(止まらず)'
        c[w] += 1
    return c

if __name__ == '__main__':
    for n in ['town', 'temple']:
        scan, sim, S = load(n)
        out, why = table(S)
        print('=====', n, '場所', len(S), dict(out))
        for (c, w), k in sorted(why.items()): print('   ', c, w, k)
        live = [s for s in S.values() if s['cls'] != 'X']
        for kind in ['level', 'up', 'crack', 'down', 'drop', 'far']:
            L = [s for s in live if s['kind'] == kind]
            if not L: continue
            print(f'--- {kind} n={len(L)}')
            for m in ['auto', 'p0', 'q0', 'r0', 'lip', 'plan', 'just', 'justLip', 'j12', 'j03', 'e1', 'e2', 'stand', 'fast', 'a15', 'a-15', 'a30', 'a-30', 'q15', 'q-15', 'q30', 'q-30', 'r15', 'r-15', 'r30', 'r-30']:
                c = tally(L, m)
                if c: print(f'   {m:7s}', dict(c.most_common()))
        V = sim['voids']
        print('--- void n', len(V), '今', dict(collections.Counter(v['auto']['why'] for v in V)), '案A', dict(collections.Counter((v.get('q0') or {}).get('why') for v in V)), '案B', dict(collections.Counter((v.get('r0') or {}).get('why') for v in V)), '押す', dict(collections.Counter(v['press']['why'] for v in V)))
