# 本物の走るだけの跳び（SAVE=auto QUERY='&gapAuto=1' の sim.cjs → recheck.cjs）の結果をまとめて、試作（data/ の 12/24 の結果）と比べる。
#   python3 tools/gap/auto-sum.py <結果のフォルダ> [auto] [town|temple]     比べる元は BASE=<フォルダ>（base.py unpack で広げた物）
import json,sys,os,collections
O=sys.argv[1]; P=sys.argv[2] if len(sys.argv)>2 else 'auto'; BASE=os.environ.get('BASE','/tmp/gap-base')
for n in (sys.argv[3:] or ('town','temple')):
    a=json.load(open(f'{O}/{P}-{n}.json')); re={(str(r['id']),r['m']):r for r in json.load(open(f'{O}/recheck-{P}-{n}.json'))}; S={str(s['id']):s for s in json.load(open(f'{O}/sites-{n}.json'))['sites']}
    base=json.load(open(f'{BASE}/sim-{n}.json'))
    c=collections.Counter(); lv=[0,0,0]; dn=[0,0,0]; bad=[]; g=collections.Counter(); N=0
    for k,row in a['sites'].items():
        for m,r in row.items():
            if not m.startswith('g'): continue
            w=re[(k,m)]['fix'] if (k,m) in re else r['why']; N+=1; c[w]+=1
            if w in('deep','void','air'): bad.append((k,S[k]['kind'],m,w,re[(k,m)]['worst'],r.get('plan')))
            if w.startswith('gadget') and r['auto']: g[w]+=1
        for kind,L,ok in (('level',lv,('cross','level')),('down',dn,('cross','level','lower'))):
            if S[k]['kind']==kind and 'g0' in row:
                L[2]+=1; r0=base['sites'].get(k,{}).get('r0'); L[0]+=bool(r0 and r0['why'] in ok); L[1]+=(re[(k,'g0')]['fix'] if (k,'g0') in re else row['g0']['why']) in ok
    v=collections.Counter((re[('v'+str(i),'g0')]['fix'] if ('v'+str(i),'g0') in re else r['g0']['why']) for i,r in enumerate(a['voids']) if r and 'g0' in r)
    print('==',n,N,dict(c)); print('  同じ高さ g0（試作/本物/数）',lv,'下',dn,'縁',dict(v),'自動で仕掛けに乗った',dict(g))
    for b in bad: print('  !',b)
