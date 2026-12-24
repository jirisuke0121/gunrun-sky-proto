# 数字をまとめる（ページと設計書の両方がこれを読む）。 python3 stats.py → stats.json
import json, collections, statistics as st, math, os
from classify import load, table, tally, W, gadget, LAND, FALL, AUTO, AUTO5, ALT5, NOW5

def pct(a, b): return 0 if not b else round(a / b * 100)

def site_stats(n):
    scan, sim, S = load(n); out, why = table(S)
    live = [s for s in S.values() if s['cls'] != 'X']
    R = {'sites': len(S), 'counted': len(live), 'cls': dict(out), 'why': {f'{c}|{w}': k for (c, w), k in why.items()}}
    rays = scan['rays']; nat = [r for r in rays if r[4] <= 30]
    R['rays'] = len(nat); R['raysVoid'] = sum(1 for r in nat if not r[5]); R['raysReach'] = sum(1 for r in nat if r[5] and r[9])
    R['lipPoints'] = len({(r[0], r[2]) for r in nat})
    def block(L, modes):
        o = {'n': len(L)}
        for m in modes:
            c = tally(L, m)
            if not c: continue
            n_ = sum(v for k, v in c.items() if k not in ('no-runup',))
            o[m] = {'n': n_, 'cross': c['cross'], 'land': sum(c[k] for k in ('cross', 'level', 'up')), 'lower': c['lower'], 'deep': c['deep'], 'void': c['void'], 'stay': c['stay'],
                    'gadget': sum(v for k, v in c.items() if gadget(k)), 'other': sum(v for k, v in c.items() if k in ('air', 'walk', 'walked', 'low', 'high', 'error', '(止まらず)')), 'raw': dict(c)}
        return o
    M = ['auto', 'q0', 'r0', 'lip', 'plan', 'just', 'justLip', 'j12', 'j03', 'e1', 'e2', 'stand', 'fast', 'a15', 'a-15', 'a30', 'a-30', 'q15', 'q-15', 'q30', 'q-30', 'r15', 'r-15', 'r30', 'r-30']
    lev = [s for s in live if s['kind'] in ('level', 'crack')]; up = [s for s in live if s['kind'] == 'up']
    dn = [s for s in live if s['kind'] in ('down', 'drop')]; far = [s for s in live if s['kind'] == 'far']
    R['level'] = block(lev, M); R['up'] = block(up, M); R['down'] = block(dn, M); R['far'] = block(far, M)
    dn3 = [s for s in dn if -s['dy'] <= 3.05]; R['down3'] = block(dn3, M); R['downDeep'] = block([s for s in dn if -s['dy'] > 3.05], M)
    # 入り方がずれたとき（±15°・±30°）：今の自動と案
    def ang(L, a, b):
        ca, cb = tally(L, a), tally(L, b); n_ = sum(v for k, v in ca.items() if k != 'no-runup') + sum(v for k, v in cb.items() if k != 'no-runup')
        good = sum(ca[k] + cb[k] for k in ('cross', 'level', 'up')); bad = sum(ca[k] + cb[k] for k in ('deep', 'void'))
        return {'n': n_, 'land': good, 'fall': bad}
    R['angle'] = {'now15': ang(lev, 'a15', 'a-15'), 'now30': ang(lev, 'a30', 'a-30'), 'new15': ang(lev, 'r15', 'r-15'), 'new30': ang(lev, 'r30', 'r-30'), 'alt15': ang(lev, 'q15', 'q-15'), 'alt30': ang(lev, 'q30', 'q-30')}
    # 時間の差（同じ所で、両方とも渡れた物）
    def med(m1, m2, L):
        d = [s['sim'][m1]['time'] - s['sim'][m2]['time'] for s in L if s['sim'].get(m1, {}).get('time') is not None and s['sim'].get(m2, {}).get('time') is not None and W(s, m1) == 'cross' and W(s, m2) == 'cross']
        return {'median': round(st.median(d), 3), 'n': len(d)} if d else None
    R['time'] = {f'{a}-{b}': med(a, b, lev) for a, b in [('lip', 'e1'), ('lip', 'plan'), ('plan', 'just'), ('lip', 'just'), ('auto', 'lip'), ('justLip', 'just'), ('q0', 'just'), ('q0', 'r0'), ('r0', 'j12'), ('q0', 'j12'), ('r0', 'j03'), ('j03', 'j12'), ('lip', 'r0'), ('auto', 'r0')]}
    R['timeDown'] = {f'{a}-{b}': med(a, b, [s for s in live if s['kind'] in ('down', 'drop') and -s['dy'] <= 3.05]) for a, b in [('q0', 'r0'), ('r0', 'j12'), ('r0', 'j03'), ('lip', 'r0')]}
    R['lipTakeSpeed'] = dict(collections.Counter('止' if (s['sim']['lip'].get('takeSpeed') or 0) < 1 else 'ブレーキ' if s['sim']['lip'].get('takeSpeed') < 5.5 else '走' for s in lev if s['sim']['lip'].get('takeSpeed') is not None))
    # 何も無い縁
    V = sim['voids']; R['void'] = {'n': len(V), 'now': dict(collections.Counter(v['auto']['why'] for v in V)), 'new': dict(collections.Counter((v.get(AUTO) or {}).get('why') for v in V)), 'alt': dict(collections.Counter((v.get('q0') or {}).get('why') for v in V)), 'press': dict(collections.Counter(v['press']['why'] for v in V))}
    # 自動の跳びで、踏み切った所から 3.2 m より深く落ちた・町の外（全部の場所 × 5 つの入り方 ＋ 何も無い縁）
    def falls(modes, vm):
        bad = []; runs = 0
        for s in S.values():
            for m in modes:
                w = W(s, m)
                if w not in (None, 'no-runup'): runs += 1
                if w in FALL or w == 'air': bad.append({'id': s['id'], 'cls': s['cls'], 'kind': s['kind'], 'm': m, 'why': w, 'lip': s['lip'], 'k': s['k'], 'worst': s['sim'][m].get('worst'), 're': s['sim'][m].get('re')})
        for i, v in enumerate(V):
            w = (v.get(vm) or {}).get('why')
            if w not in (None, 'no-runup'): runs += 1
            if w in FALL or w == 'air': bad.append({'id': f'v{i}', 'cls': 'R', 'kind': 'void', 'm': vm, 'why': w, 'lip': v['lip'], 'k': v['k'], 'worst': v[vm].get('worst'), 're': v[vm].get('re')})
        return bad, runs
    R['newFalls'], R['newRuns'] = falls(AUTO5, AUTO); R['altFalls'], R['altRuns'] = falls(ALT5, 'q0'); R['nowFalls'], R['nowRuns'] = falls(NOW5, 'auto')
    def gad(modes): return dict(collections.Counter(W(s, m) for s in S.values() for m in modes if gadget(W(s, m))))
    R['gadgets'] = {'new': gad(AUTO5), 'alt': gad(ALT5), 'now': gad(NOW5)}
    R['p2'] = sim.get('p2')
    # 追手も渡れるか（zcheck.cjs）。走るだけで渡る・降りる所（G・B）だけ見る
    if os.path.exists(f'zcheck-{n}.json'):
        zs = [o for o in json.load(open(f'zcheck-{n}.json')) if o['id'] in S and S[o['id']]['cls'] in ('G', 'B') and o['A'] >= 0 and o['B'] >= 0]
        far = lambda o, d: o.get('zombie') is None or o['zombie'] > o['direct'] * 2.2 + 3 + d
        R['zombie'] = {'n': len(zs), 'far8': sum(1 for o in zs if far(o, 8)), 'far20': sum(1 for o in zs if far(o, 20)), 'none': sum(1 for o in zs if o.get('zombie') is None),
                       'list20': [{'id': o['id'], 'lip': S[o['id']]['lip'], 'k': S[o['id']]['k'], 'cls': S[o['id']]['cls'], 'kind': S[o['id']]['kind'], 'across': S[o['id']]['across'], 'dy': S[o['id']]['dy'], 'zombie': o.get('zombie'), 'direct': o['direct']} for o in zs if far(o, 20)]}
    return R, scan, sim, S

def falls_stats():
    R = json.load(open('falls-old.json')); o = {}
    for g in ('easy', 'normal'):
        sub = [r for r in R if r['grp'].startswith(g)]; c = collections.Counter(r['cat'][:2].rstrip(':') for r in sub)
        o[g] = {'n': len(sub), 'cat': dict(c)}
        lip = [r for r in sub if r.get('straight') and r['straight'].get('s') is not None]
        o[g]['lipDist'] = {'n': len(lip), 'le03': sum(1 for r in lip if r['straight']['s'] <= .3), 'le1': sum(1 for r in lip if .3 < r['straight']['s'] <= 1), 'le2': sum(1 for r in lip if 1 < r['straight']['s'] <= 2), 'gt2': sum(1 for r in lip if r['straight']['s'] > 2)}
        o[g]['early'] = sum(1 for r in sub if r['cat'].startswith('A') and r['straight'].get('early')); o[g]['A'] = sum(1 for r in sub if r['cat'].startswith('A'))
    # 落ちている所（3 m のます）
    cells = collections.defaultdict(list)
    for r in R: cells[(round(r['L'][0] / 3) * 3, round(r['L'][1]), round(r['L'][2] / 3) * 3)].append(r)
    hot = []
    for k, L in sorted(cells.items(), key=lambda kv: -len(kv[1]))[:14]:
        c = collections.Counter(r['cat'][:2].rstrip(':') for r in L)
        hot.append({'x': round(st.mean(r['L'][0] for r in L), 1), 'y': k[1], 'z': round(st.mean(r['L'][2] for r in L), 1), 'n': len(L), 'area': collections.Counter(r.get('area', '') for r in L).most_common(1)[0][0], 'cat': dict(c)})
    o['hot'] = hot; o['total'] = len(R)
    return o

def jumps_stats():
    R = json.load(open('jumps-old.json')); o = {'total': len(R)}
    for g in ('easy', 'normal'):
        sub = [r for r in R if r['grp'] == g]; o[g] = {'n': len(sub), 'cat': dict(collections.Counter(r['cat'].split(':')[0] for r in sub))}
    lip = [r for r in R if r.get('s') is not None and r['cat'][0] in 'ABCDF']
    o['lipDist'] = {'n': len(lip), 'le03': sum(1 for r in lip if r['s'] <= .3), 'le1': sum(1 for r in lip if .3 < r['s'] <= 1), 'le18': sum(1 for r in lip if 1 < r['s'] <= 1.8), 'gt18': sum(1 for r in lip if r['s'] > 1.8)}
    return o

def chain_stats(n, S):
    C = json.load(open(f'chains-{n}.json')); o = {}
    for key in ('fan30', 'fan0'):
        L = C[key]; h = [0] * 7
        for r in L: h[min(6, r['jumps'])] += 1
        o[key] = {'starts': len(L), 'hist': h, 'void': sum(1 for r in L if r['end'] == 'void'), 'gadget': sum(1 for r in L if r['end'].startswith('gadget')), 'ge3': sum(h[3:])}
    # つながる区間：3 回以上、間が 2.6 秒以内で続く物。重なる物は長い方を残す。
    picks = []
    for r in sorted(C['fan30'], key=lambda r: (-r['jumps'], -r['metres'])):
        hops = r['hops']
        if len(hops) < 3: continue
        run = [hops[0]]
        best = []
        for a, b in zip(hops, hops[1:]):
            if (b['t'] - a['t']) / 60 <= 2.6: run.append(b)
            else:
                if len(run) > len(best): best = run
                run = [b]
        if len(run) > len(best): best = run
        if len(best) < 3: continue
        pts = [[h['from'][0], h['from'][2]] for h in best] + ([[best[-1]['to'][0], best[-1]['to'][2]]] if best[-1].get('to') else [])
        if any(sum(1 for p in pts[:-1] if any(math.hypot(p[0] - q[0], p[1] - q[1]) < 2.2 for q in c['pts'])) >= 2 for c in picks): continue
        sec = round((best[-1]['t'] - best[0]['t']) / 60 + .7, 1); dist = round(sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:])), 0)
        picks.append({'id': r['id'], 'jumps': len(best), 'sec': sec, 'm': dist, 'pts': pts, 'y0': best[0]['from'][1], 'y1': (best[-1].get('to') or best[-1]['from'])[1], 'end': r['end'], 'turns': sum(1 for h in best if h['deg']), 'from': best[0]['from'], 'to': best[-1].get('to') or best[-1]['from'], 'area': S[r['id']]['sim'].get('area', '') if r['id'] in S else ''})
    picks.sort(key=lambda c: (-c['jumps'], -c['m']))
    for i, c in enumerate(picks): c['no'] = i + 1
    o['chains'] = picks
    return o

if __name__ == '__main__':
    out = {}
    for n in ('town', 'temple'):
        R, scan, sim, S = site_stats(n)
        if os.path.exists(f'chains-{n}.json'): R['chain'] = chain_stats(n, S)
        if os.path.exists(f'walk-{n}.json'): R['walk'] = json.load(open(f'walk-{n}.json'))
        out[n] = R
    out['falls'] = falls_stats(); out['jumps'] = jumps_stats()
    json.dump(out, open('stats.json', 'w'), ensure_ascii=False, indent=1)
    for n in ('town', 'temple'):
        R = out[n]; print('=====', n, 'counted', R['counted'], R['cls'], 'rays', R['rays'], 'void', R['raysVoid'])
        for k in ('level', 'up', 'down3', 'downDeep', 'far'):
            b = R[k]; print(' ', k, b['n'], {m: (v['land'], v['lower'], v['deep'], v['void'], v['stay'], v['gadget'], v['n']) for m, v in b.items() if m in ('auto', 'q0', 'r0', 'lip', 'plan', 'just', 'j12', 'j03', 'fast')})
        print('  angle', R['angle']); print('  time', R['time']); print('  timeDown', R['timeDown'])
        print('  案B 落下', len(R['newFalls']), '/', R['newRuns'], ' 案A', len(R['altFalls']), '/', R['altRuns'], ' 今', len(R['nowFalls']), '/', R['nowRuns'], ' 仕掛け', R['gadgets'], R['p2'])
        for b in R['newFalls'][:30]: print('     ', {k: v for k, v in b.items() if k != 're'}, (b.get('re') or {}).get('dec'))
        print('  void', R['void'])
        if 'chain' in R: print('  chain', {k: v for k, v in R['chain'].items() if k != 'chains'}, [(c['no'], c['jumps'], c['sec'], c['m'], c['area']) for c in R['chain']['chains'][:12]])
        if 'walk' in R:
            for k, v in R['walk'].items(): print('  walk', k, v)
    print('falls', {k: v for k, v in out['falls'].items() if k != 'hot'}); print('jumps', out['jumps'])
