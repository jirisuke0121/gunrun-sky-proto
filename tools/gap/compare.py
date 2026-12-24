# 2 つの結果のフォルダ（sites・sim・recheck）を、場所ごと・入力ごとに比べる。版を変えた・切り替えを足した・本番の部品に替えた、の前後に使う。
#   python3 tools/gap/compare.py <前のフォルダ> [<後のフォルダ>]      後を省くと tools/gap/out
#   RAW=1 … recheck.cjs の見直しを入れずに、走らせたままの結果で比べる（片方に recheck が無い時は、自動でこうなる）
#   LIST=40 … 違った走りを何件まで書き出すか
import sys, os, json, collections
import classify
from classify import load, table

RAW = os.environ.get('RAW') == '1'; LIST = int(os.environ.get('LIST') or 30)
A = os.path.abspath(sys.argv[1]); B = os.path.abspath(sys.argv[2]) if len(sys.argv) > 2 else classify.OUT
# recheck が片方にしか無いと、見直した結果と走らせたままの結果を比べてしまい、同じ走りが「違う」と出る（12/24 夜、抜き取りの確かめで 28 本）。その時は走らせたままで比べる。
if not RAW:
    for n in ('town', 'temple'):
        has = [os.path.exists(os.path.join(d, f'recheck-{n}.json')) for d in (A, B)]
        if all(os.path.exists(os.path.join(d, f'sim-{n}.json')) for d in (A, B)) and has[0] != has[1]:
            RAW = True; print(f'※ {n}：recheck-{n}.json が{"前" if not has[0] else "後"}のフォルダに無いので、走らせたままの結果で比べる（RAW=1 と同じ）')

def read(d, n):
    os.chdir(d)
    if not (os.path.exists(f'sites-{n}.json') and os.path.exists(f'sim-{n}.json')): return None
    raw = json.dumps(json.load(open(f'sites-{n}.json'))['sites'], sort_keys=True)   # load() が場所に結果を書き足す前の地形
    scan, sim, S = load(n); table(S); return raw, sim, S
def why(row): return None if row is None else (row.get('why0') or row.get('why')) if RAW else row.get('why')
def group(m): return m.rstrip('0123456789-') or m   # a15・a-30 → a、r0 → r

total = 0
for n in ('town', 'temple'):
    a, b = read(A, n), read(B, n)
    if not a or not b: print(f'== {n}：結果が片方に無い（前 {bool(a)}・後 {bool(b)}）'); continue
    (sa, ma, SA), (sb, mb, SB) = a, b
    same_scan = sa == sb
    print(f'== {n}：場所 前 {len(SA)}・後 {len(SB)}　地形 {"同じ" if same_scan else "違う（場所の番号が合わないので、下の比べは当てにならない）"}')
    diff = []; count = collections.Counter(); bad = collections.Counter(); slow = collections.Counter(); missing = collections.Counter()
    for i in sorted(set(SA) & set(SB)):
        ra, rb = SA[i].get('sim') or {}, SB[i].get('sim') or {}
        for m in sorted(set(ra) | set(rb)):
            if m not in ra or m not in rb: missing[m] += 1; continue
            if not isinstance(ra[m], dict) or not isinstance(rb[m], dict): continue
            count[m] += 1; wa, wb = why(ra[m]), why(rb[m])
            if wa != wb: bad[m] += 1; diff.append((i, SA[i]['kind'], m, wa, wb, SA[i]['lip']))
            elif isinstance(ra[m].get('time'), (int, float)) and isinstance(rb[m].get('time'), (int, float)) and abs(ra[m]['time'] - rb[m]['time']) > .02: slow[m] += 1
    for k, (va, vb) in enumerate(zip(ma.get('voids') or [], mb.get('voids') or [])):
        if not va or not vb: continue
        for m in sorted(set(va) & set(vb)):
            if not isinstance(va[m], dict) or not isinstance(vb[m], dict) or 'why' not in va[m]: continue
            count['縁:' + m] += 1
            if why(va[m]) != why(vb[m]): bad['縁:' + m] += 1; diff.append((f'v{k}', '何も無い縁', m, why(va[m]), why(vb[m]), va.get('lip')))
    print('   入力ごと（比べた数／結果が違う／結果は同じで時間が 0.02 秒より違う）')
    for m in sorted(count, key=lambda m: (m.startswith('縁'), group(m), m)):
        print(f'     {m:8s} {count[m]:5d} / {bad[m]:4d} / {slow[m]:4d}' + (f'   片方だけ {missing[m]}' if missing[m] else ''))
    for m in sorted(set(missing) - set(count)): print(f'     {m:8s} 片方だけ {missing[m]}')
    ca, cb = collections.Counter(s['cls'] for s in SA.values()), collections.Counter(s['cls'] for s in SB.values())
    moved = [(i, SA[i]['cls'], SA[i]['clsWhy'], SB[i]['cls'], SB[i]['clsWhy']) for i in sorted(set(SA) & set(SB)) if (SA[i]['cls'], SA[i]['clsWhy']) != (SB[i]['cls'], SB[i]['clsWhy'])]
    print('   仕分け 前', dict(sorted(ca.items())), '後', dict(sorted(cb.items())), '　変わった場所', len(moved))
    for i, c0, w0, c1, w1 in moved[:LIST]: print(f'     #{i} {SA[i]["kind"]} {c0}「{w0}」→ {c1}「{w1}」 縁 {SA[i]["lip"]}')
    by = collections.Counter((k, m) for _, k, m, _, _, _ in diff)
    if by: print('   違った走り（種類・入力ごと）', ', '.join(f'{k}/{m} {v}' for (k, m), v in sorted(by.items())))
    for i, k, m, wa, wb, lip in diff[:LIST]: print(f'     #{i} {k} {m}: {wa} → {wb}  縁 {lip}')
    if len(diff) > LIST: print(f'     … ほか {len(diff) - LIST} 件（LIST= で増やす）')
    total += len(diff)
print('違った走りの合計', total)
sys.exit(1 if total else 0)
