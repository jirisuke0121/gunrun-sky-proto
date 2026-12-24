# 手で押す 2 通り（lip＝縁の 0.25 m 手前・e1＝1 m 手前）を、走るだけの跳び＋決め技（SAVE=trick QUERY='&gapAuto=1&gapTrick=1'）で走らせた結果を、
# 技なし（sim-*.json）・決め技だけ（trick-*.json。どちらも data/ の 12/24 の結果）と比べる：python3 tools/gap/trick-sum.py <結果のフォルダ> [town|temple]
import json,sys,os,collections
O=sys.argv[1]; B=os.environ.get('BASE','/tmp/gap-base'); load=lambda p:json.load(open(p))
for n in (sys.argv[2:] or ('town','temple')):
    a=load(f'{O}/trick-{n}.json'); rp=f'{O}/recheck-trick-{n}.json'; re={(str(r['id']),r['m']):r for r in load(rp)} if os.path.exists(rp) else {}
    s,t=load(f'{B}/sim-{n}.json'),load(f'{B}/trick-{n}.json'); br={(str(r['id']),r['m']):r['fix'] for r in load(f'{B}/recheck-{n}.json')}; S={str(x['id']):x for x in load(f'{O}/sites-{n}.json')['sites']}; bad=('deep','void','air')
    c=collections.defaultdict(collections.Counter); new=[]; N=0
    for k,row in a['sites'].items():
        for m in ('lip','e1'):
            if m not in row: continue
            N+=1; w=re[(k,m)]['fix'] if (k,m) in re else row[m]['why']; p=s['sites'].get(k,{}).get(m,{}).get('why'); p=br.get((k,m),p) if p in bad else p; q=t['sites'].get(k,{}).get(m,{}).get('why')
            c['技なし'][p]+=1; c['決め技だけ'][q]+=1; c['自動＋決め技'][w]+=1
            if w in bad and p not in bad: new.append((k,m,S[k]['kind'],S[k]['lip'],p,'→',q,'→',w,re.get((k,m),{}).get('worst')))
    print('==',n,N); [print('  ',k,dict(v)) for k,v in c.items()]; print('  技なしでは落ちなかったのに落ちる',len(new))
    for x in new: print('  !',x)
