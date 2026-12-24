# 測った結果を data/ に置く・data/ から広げる（リポジトリに入れるのは data/ だけ。out/ は入れない）。
#   python3 tools/gap/base.py pack [<日付>]              out/（か OUT=）の結果 → data/base-<日付>/*.json.gz・data/stats-<日付>.json・data/sites-<マップ>-<日付>.csv
#   python3 tools/gap/base.py unpack <広げる先> [<日付>]   data/base-<日付>/ → <広げる先>/*.json（compare.py・stats.py・report.py・doc.py は OUT=<広げる先> で読める）
# 日付の既定は 2026-12-24（設計書 docs/GAP_LEAP_2026-12-24.md の数字の元）。先に stats.py を回しておく（stats.json を写す）。
import sys, os, gzip, json, csv, shutil
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, 'data')
NAMES = [f'{k}-{m}.json' for m in ('town', 'temple') for k in ('sites', 'gadgets', 'sim', 'recheck', 'chains', 'walk', 'zcheck', 'brake', 'trick')] + ['falls-old.json', 'jumps-old.json']
COLS = ['none', 'auto', 'a15', 'a-15', 'a30', 'a-30', 'lip', 'plan', 'q0', 'r0', 'r15', 'r-15', 'r30', 'r-30', 'j12', 'j03', 'fast']

def pack(date):
    import classify; from classify import load, table, W   # classify が OUT（既定 out/）へ移る
    base = os.path.join(DATA, f'base-{date}'); os.makedirs(base, exist_ok=True); total = 0
    for name in NAMES:
        if not os.path.exists(name): print('  無い（飛ばす）', name); continue
        raw = open(name, 'rb').read()
        with open(os.path.join(base, name + '.gz'), 'wb') as fh:
            with gzip.GzipFile(filename='', mode='wb', fileobj=fh, compresslevel=9, mtime=0) as z: z.write(raw)   # mtime=0：中身が同じなら、ファイルも同じになる
        total += os.path.getsize(os.path.join(base, name + '.gz'))
    shutil.copy('stats.json', os.path.join(DATA, f'stats-{date}.json'))
    for n in ('town', 'temple'):
        scan, sim, S = load(n); table(S)
        Z = {o['id']: o for o in json.load(open(f'zcheck-{n}.json'))} if os.path.exists(f'zcheck-{n}.json') else {}
        with open(os.path.join(DATA, f'sites-{n}-{date}.csv'), 'w', newline='') as fh:
            w = csv.writer(fh); w.writerow(['id', 'kind', 'cls', 'why', 'lip_x', 'lip_y', 'lip_z', 'dir_deg', 'across', 'depth', 'dy', 'width', 'area'] + COLS + ['r0_turn_deg', 'r0_gap', 'r0_to_x', 'r0_to_y', 'r0_to_z', 'zombie_path', 'direct'])
            for s in sorted(S.values(), key=lambda s: s['id']):
                z = Z.get(s['id'], {}); pl = ((s.get('sim') or {}).get('r0') or {}).get('plan') or {}; to = pl.get('to') or ['', '', '']
                w.writerow([s['id'], s['kind'], s['cls'], s['clsWhy'], *s['lip'], s['k'] * 22.5, s['across'], s['depth'], s['dy'], s['width'], (s.get('sim') or {}).get('area', '')] + [W(s, m) or '' for m in COLS] + [pl.get('deg', ''), pl.get('gap', ''), *to, z.get('zombie', ''), z.get('direct', '')])
    print(f'data/base-{date}/ {total / 1024:.0f} KB・data/stats-{date}.json・data/sites-<マップ>-{date}.csv（元：{classify.OUT}）')

def unpack(dest, date):
    base = os.path.join(DATA, f'base-{date}'); os.makedirs(dest, exist_ok=True); n = 0
    for f in sorted(os.listdir(base)):
        if not f.endswith('.json.gz'): continue
        with gzip.open(os.path.join(base, f), 'rb') as z, open(os.path.join(dest, f[:-3]), 'wb') as out: shutil.copyfileobj(z, out)
        n += 1
    print(f'{n} 個を {dest} へ（data/base-{date}/）')

if __name__ == '__main__':
    a = sys.argv[1:]
    if a[:1] == ['pack']: pack(a[1] if len(a) > 1 else '2026-12-24')
    elif a[:1] == ['unpack'] and len(a) > 1: unpack(os.path.abspath(a[1]), a[2] if len(a) > 2 else '2026-12-24')
    else: print(__doc__ or 'python3 tools/gap/base.py pack [<日付>] ｜ unpack <広げる先> [<日付>]'); sys.exit(2)
