# 連続性の洗い出し：survey.cjs の結果（実ゲームの入力で試した技）をつないで、途切れる所と理由を出す
import json, math, sys, heapq, collections
SRC, TAG = sys.argv[1], sys.argv[2]
D = json.load(open(SRC)); N = D['nodes']; E = D['edges']; P = D['ports']
SP = 6.0; WALK_MAX = 9.0; TURN_MAX = 95; LOST_MAX = 0.45; CAP = 15.0
hd = lambda a, b: math.hypot(a[0]-b[0], a[2]-b[2])
def ang(u, v):
    a = math.hypot(*u); b = math.hypot(*v)
    return 0 if a < 1e-6 or b < 1e-6 else math.degrees(math.acos(max(-1, min(1, (u[0]*v[0]+u[1]*v[1])/(a*b)))))
adj = collections.defaultdict(list)
for a, b, k, *_ in E:
    if k <= 3 and abs(N[a][1]-N[b][1]) <= .45: adj[a].append((b, hd(N[a], N[b])))
grid = collections.defaultdict(list)
for i, n in enumerate(N): grid[(round(n[0]/2), round(n[2]/2))].append(i)
def near(p, tol=.9, r=1.8):
    best, bd = -1, 1e9; gx, gz = round(p[0]/2), round(p[2]/2); R = int(r/2)+1
    for dx in range(-R, R+1):
        for dz in range(-R, R+1):
            for i in grid.get((gx+dx, gz+dz), ()):
                n = N[i]
                if abs(n[1]-p[1]) > tol: continue
                d = hd(n, p)
                if d < bd: bd, best = d, i
    return best if bd <= r else -1
def walk(src, lim):
    dist = {src: 0}; pq = [(0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e9): continue
        for v, w in adj[u]:
            nd = d+w
            if nd <= lim and nd < dist.get(v, 1e9): dist[v] = nd; heapq.heappush(pq, (nd, v))
    return dist
def where(p):
    x, y, z = p[0], p[1], p[2]
    if TAG == 'town':
        ew = '西の端' if x < -45 else '西の町' if x < -22 else '中央' if x < 22 else '東' if x < 50 else '東の端'; ns = '・北' if z < -8 else '・南' if z > 8 else ''
    else:
        ew = '西' if x < -20 else '中央' if x < 20 else '東'; ns = '・北' if z < -10 else '・南' if z > 10 else ''
    return ew+ns
def zone(p): return where(p)
pos = lambda p: '(x %.0f, z %.0f, 高さ %.1f)' % (p[0], p[2], p[1])
T = []
GS = dict(zip=14, bar=7, rope=7, pad=9, barrel=10, tunnel=12, dive=7)
for s in D['sp']:
    if s['kind'] == 'hook' or not s.get('b'): continue
    na = near(s['a'], 3, 5)
    if na < 0: continue
    u = [s['b'][0]-s['a'][0], s['b'][2]-s['a'][2]]; l = math.hypot(*u) or 1
    T.append(dict(cls='G', a=na, A=N[na], B=s['b'], u=[u[0]/l, u[1]/l], ok=True, land=s['b'], T=math.dist(s['a'], s['b'])/GS.get(s['kind'], 8), lost=0, after=0, stopBy='', flow=True, gim=s['kind'], name=s['name'], len=l, dy=s['b'][1]-s['a'][1], early=None, ledge=0, trim=0, stall=0, ds={}, note=''))
GP = list(T)
for p in P:
    if 'crash' in p or 't' not in p: continue
    t = p['t']; a = N[p['a']]; b = N[p['b']]
    d = dict(cls=p['cls'], a=p['a'], A=a, B=b, u=t['u'], ok=t['ok'], land=t['land'], T=t['T'], lost=t['lost'], after=t['after'], stopBy=t['stopBy'], flow=False, gim=None, name=None, len=p['len'], dy=p['dy'], early=p.get('e'), ledge=t['ledge'], trim=t['trim'], stall=t['stall'], ds=t['ds'], note='', leap=p.get('leap', False), hit=t['hit'], jumpAt=t['jumpAt'], end=t['end'], endState=t['endState'], jumped=t['jumped'])
    if t['ok'] and t['gim']:
        kinds = {'swing': ('bar', 'rope'), 'zip': ('zip',)}.get(t['gim'])
        g = min((g for g in GP if kinds and g['gim'] in kinds), key=lambda g: math.dist(g['A'], t['land']), default=None) if kinds else None
        if g and math.dist(g['A'], t['land']) < 9: d.update(land=g['land'], T=t['T']+g['T'], flow=True, note='→'+g['name'], via=g['gim'], u=g['u'])
        else: d.update(ok=False, note='途中で '+t['gim']+' に入る')
    elif t['ok'] and t['ds'].get('falls'):
        d.update(ok=False, note='奈落に落ちて戻される')          # 落下の数が増えた＝床の無い所へ跳んだ（着地は復帰した位置）
    elif t['ok'] and p['cls'] == 'J' and (t['land'][0]-a[0])*t['u'][0] + (t['land'][2]-a[2])*t['u'][1] < 1.0:
        d.update(ok=False, note='前へ進まない')
    elif t['ok']:
        d['kind'] = '登る' if p['cls'] == 'U' else ('跳び移る' if abs(t['land'][1]-a[1]) <= .6 else '跳び降りる' if t['land'][1] < a[1] else '跳び上がる')
        d['flow'] = t['lost'] <= LOST_MAX
    T.append(d)
for i, t in enumerate(T):
    t['id'] = i
    if 'kind' not in t: t['kind'] = t.get('name') or ('登る' if t['cls'] == 'U' else '跳ぶ')
byNode = collections.defaultdict(list)
for t in T: byNode[t['a']].append(t['id'])
def conts(p, lim=16):
    if not p['ok'] or not p['land']: return []
    nl = near(p['land'], 1.2, 2.5)
    if nl < 0: return []
    out = []
    for v, d in walk(nl, lim).items():
        for qi in byNode.get(v, ()):
            q = T[qi]
            if q is p: continue
            vec = [q['A'][0]-p['land'][0], q['A'][2]-p['land'][2]]; s = math.hypot(*vec)
            t1, t2 = (ang(p['u'], vec), ang(vec, q['u'])) if s > 1.2 else (ang(p['u'], q['u']), 0)
            back = q['land'] is not None and hd(q['land'], p['A']) < 3 and abs(q['land'][1]-p['A'][1]) < 1   # 出た所へ戻るだけ
            out.append((qi, d, t1, t2, back))
    return out
C = {t['id']: conts(t) for t in T}
good = lambda c: c[1] <= WALK_MAX and max(c[2], c[3]) <= TURN_MAX and c[2]+c[3] <= 150 and not c[4]
G = {i: [(c[0], c[1]) for c in cs if good(c) and T[c[0]]['flow']] for i, cs in C.items()}
V = {t['id']: (t['T'] if t['flow'] else 0) for t in T}; nxt = {}
for it in range(80):
    ch = 0
    for t in T:
        if not t['flow']: continue
        best, bq = t['T'], None
        for q, d in G[t['id']]:
            v = t['T'] + d/SP + V[q]
            if v > best: best, bq = v, q
        best = min(CAP, best)
        if best > V[t['id']] + 1e-6: V[t['id']] = best; nxt[t['id']] = bq; ch += 1
    if not ch: break
def why(t):
    cs = C[t['id']]
    if not t['land'] or near(t['land'], 1.2, 2.5) < 0: return '網の外', None
    if t['land'][1] < .6 and TAG == 'town' and not [c for c in cs if c[1] <= WALK_MAX]: return '地面に降りて終わる', None
    if not cs: return '行き止まり', None
    near9 = [c for c in cs if c[1] <= WALK_MAX]
    if not near9: m = min(cs, key=lambda c: c[1]); return '次の技まで遠い', m
    al = [c for c in near9 if max(c[2], c[3]) <= TURN_MAX and c[2]+c[3] <= 150 and not c[4]]
    if not al: m = min(near9, key=lambda c: max(c[2], c[3])); return '向き直しが要る', m
    return '次の技が詰まる', min(al, key=lambda c: c[1])
flowT = [t for t in T if t['flow']]
res = dict(tag=TAG, n=len(T))
kinds = collections.Counter(); 
for t in T: kinds[(t['kind'] if t['cls'] != 'G' else '仕掛け', 'つながる速さ' if t['flow'] else '止まる' if t['ok'] else '不成立')] += 1
res['kinds'] = {'/'.join(k): v for k, v in sorted(kinds.items())}
res['V'] = dict(ge10=sum(V[t['id']] >= 10 for t in flowT), v6=sum(6 <= V[t['id']] < 10 for t in flowT), v3=sum(3 <= V[t['id']] < 6 for t in flowT), lt3=sum(V[t['id']] < 3 for t in flowT), n=len(flowT))
zs = collections.defaultdict(lambda: [0, 0, 0])
for t in flowT: z = zs[zone(t['A'])]; z[0] += 1; z[1] += V[t['id']] >= 10; z[2] += V[t['id']] < 3
res['zones'] = {k: v for k, v in sorted(zs.items())}
ends = []
for t in flowT:
    if G[t['id']]: continue
    r, m = why(t); ends.append((t, r, m))
res['endReasons'] = dict(collections.Counter(r for _, r, _ in ends))
res['endReasonsByZone'] = {z: dict(collections.Counter(r for t, r, _ in ends if zone(t['A']) == z)) for z in sorted(set(zone(t['A']) for t, _, _ in ends))}
# 跳び移りの余裕（踏み切りが 1.3 m 早いと）
lp = [t for t in T if t.get('leap') and t['ok'] and t.get('hit') and t['early']]
e_ok = [t for t in lp if t['early']['ok'] and t['early']['hit']]; e_miss = [t for t in lp if not (t['early']['ok'] and t['early']['hit'])]
rec = []
for t in e_miss:
    L = t['early'].get('land')
    if not t['early']['ok'] or not L: rec.append((t, None, None)); continue
    nl = near(L, 1.2, 2.5); best = None
    if nl >= 0:
        for v, d in walk(nl, 24).items():
            for qi in byNode.get(v, ()):
                if T[qi]['flow'] and V[qi] >= 6 and (best is None or d < best): best = d
    rec.append((t, L, best))
res['early'] = dict(tried=len(lp), stillLands=len(e_ok), miss=len(e_miss), missDrop=sorted(round(t['A'][1]-L[1], 1) for t, L, b in rec if L)[len([1 for t, L, b in rec if L])//2] if any(L for _, L, _ in rec) else None,
    recover_le2s=sum(1 for t, L, b in rec if b is not None and b <= 12), recover_2to4s=sum(1 for t, L, b in rec if b is not None and 12 < b <= 24), noRecover=sum(1 for t, L, b in rec if b is None))
print(json.dumps(res, ensure_ascii=False, indent=1))
def chain(i):
    seq = [i]
    while i in nxt and nxt[i] is not None and len(seq) < 30: i = nxt[i]; seq.append(i)
    return seq
print('\n== 長い連続（始まりが別の物） ==')
used = set(); k = 0; chains = []
for i in sorted(V, key=lambda i: -V[i]):
    if not T[i]['flow'] or V[i] < 5: break
    seq = chain(i)
    if set(seq[:5]) & used: continue
    # 15 秒ぶんだけ
    tt = 0; cut = []
    for a, j in enumerate(seq):
        cut.append(j); tt += T[j]['T'] + (dict(G[j]).get(seq[a+1], 0)/SP if a+1 < len(seq) else 0)
        if tt >= CAP: break
    loops = len(cut) - len(set(cut))
    used |= set(seq); k += 1; chains.append(cut)
    print('%.1f 秒%s 技 %d 回（同じ技のくり返し %d）：' % (V[i], '以上' if V[i] >= CAP-.01 else '', len(cut), loops), ' → '.join('%s%s' % (T[j]['kind'], pos(T[j]['A'])) for j in cut))
    if k >= 10: break
print('\n== 流れる技の出口で途切れる：理由ごとの代表（V が小さい＝単発で終わる所） ==')
byR = collections.defaultdict(list)
for t, r, m in ends: byR[r].append((t, m))
for r, lst in sorted(byR.items(), key=lambda kv: -len(kv[1])):
    print(len(lst), r)
    cl = collections.defaultdict(list)
    for t, m in lst: cl[(round(t['land'][0]/10), round(t['land'][2]/10)) if t['land'] else (0, 0)].append((t, m))
    for key, items in sorted(cl.items(), key=lambda kv: -len(kv[1]))[:8]:
        t, m = items[0]; extra = ''
        if m: q = T[m[0]]; extra = ' → いちばん近い次の技：%s %s まで歩き %.1f m・向き %.0f°/%.0f°%s' % (q['kind'], pos(q['A']), m[1], m[2], m[3], '' if q['flow'] else '（%s）' % ('不成立 '+q['note'] if not q['ok'] else '%.2f 秒止まる' % q['lost']))
        print('   %d 本 %s 着地 %s（%s から）%s' % (len(items), where(t['land']), pos(t['land']), t['kind'], extra))
print('\n== 技そのもので止まる（0.45 秒より長い） ==')
sl = sorted([t for t in T if t['ok'] and not t['flow']], key=lambda t: -t['lost'])
print(len(sl), '本。種類：', dict(collections.Counter(t['kind'] for t in sl)))
for t in sl[:22]: print('  %.2f 秒 %s %s %s 高さの差 %+.1f つかむ %.2f 空中で速さを切られる %.2f %s' % (t['lost'], t['kind'], where(t['A']), pos(t['A']), (t['land'][1]-t['A'][1]), t['ledge'], t['trim'], json.dumps(t['ds'])))
print('\n== 不成立 ==')
ng = [t for t in T if not t['ok']]
print(len(ng), dict(collections.Counter((t['cls'], t['note'] or ('跳べる縁が無い' if t['cls'] == 'J' and not t.get('jumped') else '着かない')) for t in ng)))
print('\n== 空中で速さを切られる（着地の補助）が 0.2 秒以上 ==', sum(1 for t in T if t['ok'] and t['trim'] >= .2), '／ 跳ぶ技', sum(1 for t in T if t['cls'] == 'J' and t['ok']))
print('== 着地のあと正面 3.6 m 以内で止まる：', dict(collections.Counter(t['stopBy'] or 'なし' for t in T if t['ok'] and t['cls'] != 'G')))
print('\n== 跳び移り：踏み切りが早いと落ちて、戻りが遠い所 ==')
for t, L, b in sorted(rec, key=lambda x: -(x[2] if x[2] is not None else 99))[:14]:
    print('  ', where(t['A']), pos(t['A']), '→ 落ちる先', pos(L) if L else '？', '戻りの技まで', '%.0f m' % b if b is not None else '24 m 以内に無い')
# 地図の印：途切れのかたまり
cl = collections.defaultdict(list)
for t, r, m in ends:
    if V[t['id']] < 4 and t['land']: cl[(round(t['land'][0]/12), round(t['land'][2]/12))].append((t, r))
marks = []
for key, items in sorted(cl.items(), key=lambda kv: -len(kv[1]))[:12]:
    x = sum(t['land'][0] for t, _ in items)/len(items); z = sum(t['land'][2] for t, _ in items)/len(items); y = sorted(t['land'][1] for t, _ in items)[len(items)//2]
    rs = collections.Counter(r for _, r in items).most_common(2)
    marks.append(dict(x=round(x, 1), z=round(z, 1), y=round(y, 1), n=len(marks)+1, count=len(items), reasons=rs, where=where([x, y, z])))
json.dump(marks, open(TAG+'-marks.json', 'w'), ensure_ascii=False)
print('\n== 地図の印 =='); [print(m) for m in marks]
json.dump(dict(T=T, V=V, nxt=nxt, chains=chains, res=res), open(TAG+'-an.json', 'w'), ensure_ascii=False)

# ===== まっすぐ続く区間（向きを大きく変えず・探し直さずに次の技へ入れる） =====
SW, ST, STS, NOBACK = 7.0, 50, 75, 5.0
def sgood(c): return c[1] <= SW and max(c[2], c[3]) <= ST and c[2]+c[3] <= STS and not c[4]
SG = {i: [(c[0], c[1]) for c in cs if sgood(c) and T[c[0]]['flow']] for i, cs in C.items()}
def best_chain(s, beam=24, depth=18):
    start = (T[s]['T'], [s]); bestc = start; front = [start]
    for _ in range(depth):
        nx = []
        for tt, seq in front:
            p = seq[-1]
            for q, d in SG[p]:
                if q in seq: continue
                A = T[q]['A']
                if any(hd(A, T[j]['A']) < NOBACK and abs(A[1]-T[j]['A'][1]) < 2 for j in seq[:-1]): continue
                nx.append((tt + d/SP + T[q]['T'], seq+[q]))
        if not nx: break
        nx.sort(key=lambda x: -x[0]); front = nx[:beam]
        if front[0][0] > bestc[0]: bestc = front[0]
        if bestc[0] >= 20: break
    return bestc
S = {}; SC = {}
for t in flowT: tt, seq = best_chain(t['id']); S[t['id']] = tt; SC[t['id']] = seq
sres = dict(n=len(flowT), ge10=sum(v >= 10 for v in S.values()), v6=sum(6 <= v < 10 for v in S.values()), v3=sum(3 <= v < 6 for v in S.values()), lt3=sum(v < 3 for v in S.values()), med=sorted(S.values())[len(S)//2], tricksMed=sorted(len(SC[i]) for i in SC)[len(SC)//2])
zs = collections.defaultdict(lambda: [0, 0, 0, 0])
for t in flowT: z = zs[zone(t['A'])]; z[0] += 1; z[1] += S[t['id']] >= 10; z[2] += 6 <= S[t['id']] < 10; z[3] += S[t['id']] < 3
sres['zones'] = dict(sorted(zs.items()))
print('\n===== まっすぐ続く区間 ====='); print(json.dumps(sres, ensure_ascii=False))
def desc(seq): return ' → '.join('%s%s' % (T[j]['kind'], pos(T[j]['A'])) for j in seq)
print('\n== いま一番長くつながる区間（重なりの少ない順に） ==')
used = set(); top = []
for i in sorted(S, key=lambda i: -S[i]):
    seq = SC[i]
    if len(set(seq) & used) > len(seq)*.4: continue
    cells = set((round(T[j]['A'][0]/8), round(T[j]['A'][2]/8)) for j in seq)
    if any(len(cells & c2) > len(cells)*.5 for _, _, c2 in top): continue
    used |= set(seq); top.append((i, seq, cells))
    turns = []
    for a in range(len(seq)-1):
        c = next(c for c in C[seq[a]] if c[0] == seq[a+1]); turns.append(max(c[2], c[3]))
    print('%.1f 秒 技 %d 回・いちばん大きい向き直し %.0f°：%s  …終わり %s' % (S[i], len(seq), max(turns) if turns else 0, desc(seq), pos(T[seq[-1]]['land'])))
    if len(top) >= 10: break
# 継ぎ目：区間の終わりで、あと少しでつながる次の技
print('\n== 継ぎ目（区間の終わり → 惜しい次の技）。直ると何秒の区間になるか ==')
endOf = {}
for i, seq in SC.items():
    e = seq[-1]
    if e not in endOf or S[i] > endOf[e][0]: endOf[e] = (S[i], seq)
joints = []
for e, (tc, seq) in endOf.items():
    if tc < 4: continue
    p = T[e]; cands = []
    for c in C[e]:
        q = T[c[0]]
        if c[0] in seq or c[4] or sgood(c) and q['flow']: continue
        if any(hd(q['A'], T[j]['A']) < NOBACK and abs(q['A'][1]-T[j]['A'][1]) < 2 for j in seq[:-1]): continue
        defect = max(0, c[1]-SW)/3 + max(0, max(c[2], c[3])-ST)/30 + max(0, c[2]+c[3]-STS)/40 + (0 if q['flow'] else 1.0 if q['ok'] else 2.0)
        if defect > 2.2: continue
        gain = S.get(c[0], q['T'] or 0) if q['flow'] else 2.0
        cands.append((defect, -gain, c, q))
    if not cands:
        r, m = why(p); joints.append(dict(e=e, tc=tc, total=tc, q=None, reason='地面に降りて終わる' if p['land'] and p['land'][1] < .6 and TAG == 'town' else '周りに次の技が無い')); continue
    cands.sort(key=lambda x: (x[0] - min(3, -x[1])/6)); defect, ng, c, q = cands[0]
    rs = []
    if c[1] > SW: rs.append('遠い（歩き %.1f m＝%.1f 秒）' % (c[1], c[1]/SP))
    if max(c[2], c[3]) > ST or c[2]+c[3] > STS: rs.append('向き直し（着地の向き → 次の入口 %.0f°、入口 → 技の向き %.0f°）' % (c[2], c[3]))
    if not q['flow']: rs.append('次の技が不成立（%s）' % (q['note'] or '着かない') if not q['ok'] else '次の技で %.2f 秒止まる' % q['lost'])
    joints.append(dict(e=e, tc=tc, total=tc + (-ng), q=c[0], reason='・'.join(rs), d=c[1], t1=c[2], t2=c[3], dy=q['A'][1]-p['land'][1]))
joints.sort(key=lambda j: -j['total']); seenc = []; outj = []
for j in joints:
    L = T[j['e']]['land']; key = (round(L[0]/9), round(L[2]/9))
    if key in seenc: continue
    seenc.append(key); outj.append(j)
    if len(outj) >= 14: break
jm = []
for n, j in enumerate(outj):
    p = T[j['e']]; L = p['land']
    line = '%d. %s %s：ここまで %.1f 秒の区間（%s で着地）' % (n+1, where(L), pos(L), j['tc'], p['kind'])
    if j['q'] is not None: q = T[j['q']]; line += ' → 次 %s %s。%s。直ると %.1f 秒' % (q['kind'], pos(q['A']), j['reason'], j['total'])
    else: line += ' → ' + j['reason']
    print(line); jm.append(dict(x=L[0], z=L[2], n=n+1))
json.dump(jm, open(TAG+'-marks.json', 'w'), ensure_ascii=False)
cnt = collections.Counter()
for j in joints:
    r = j['reason']; cnt['遠い' if r.startswith('遠い') and '向き直し' not in r else '向き直し' if '向き直し' in r and '遠い' not in r and '次の技' not in r else '遠い＋向き直し' if '遠い' in r and '向き直し' in r else '次の技が不成立・止まる' if '次の技' in r else r] += 1
print('\n継ぎ目の理由（4 秒以上の区間の終わり %d か所）：' % len(joints), dict(cnt))
json.dump(dict(T=T, V=V, S=S, SC=SC, chains=[s for _, s, _ in top], res=res, sres=sres, joints=outj), open(TAG+'-an.json', 'w'), ensure_ascii=False)

# 区間ごとの歩く道すじ（通しで走る確認用）
def wpath(src, dst, lim=12):
    dist = {src: 0}; prev = {}; pq = [(0, src)]
    while pq:
        d, u = heapq.heappop(pq)
        if u == dst: break
        if d > dist.get(u, 1e9): continue
        for v, w in adj[u]:
            nd = d+w
            if nd <= lim and nd < dist.get(v, 1e9): dist[v] = nd; prev[v] = u; heapq.heappush(pq, (nd, v))
    if dst not in dist: return []
    out = [dst]
    while out[-1] != src: out.append(prev[out[-1]])
    return [N[i] for i in out[::-1]]
cp = []
for _, seq, _ in top:
    ways = [[]]
    for a in range(len(seq)-1):
        nl = near(T[seq[a]]['land'], 1.2, 2.5); ways.append(wpath(nl, T[seq[a+1]]['a']) if nl >= 0 else [])
    cp.append(ways)
d = json.load(open(TAG+'-an.json')); d['chainPaths'] = cp; json.dump(d, open(TAG+'-an.json', 'w'), ensure_ascii=False)
