# 決め技が、走るだけの跳びよりどれだけ速いか（設計書 8 章 STEP 3 の 3）：python3 tools/gap/speed.py <自動の結果のフォルダ> <決め技の結果のフォルダ>
# 着く所が違う（決め技は奥）ので、着いた後も両方とも走りの 6.0 m/s で進んだとして、同じ点を通る時刻で比べる（決め技は着いた後しばらく 7.5 m/s までなので、少なめの見積もり）。
import json,sys,statistics as st
A,T=sys.argv[1:3]
for n in('town','temple'):
    S=json.load(open(f'{A}/sites-{n}.json'))['sites']; g=json.load(open(f'{A}/auto-{n}.json'))['sites']; t=json.load(open(f'{T}/trick-{n}.json'))['sites']
    for m,lab in(('e1','縁の 1 m 手前で押す'),('lip','0.25 m 手前で押す')):
        d=[]
        for s in S:
            a=g.get(str(s['id']),{}).get('g0'); q=t.get(str(s['id']),{}).get(m)
            if s['kind']=='level' and a and q and a['why']==q['why']=='cross' and None not in(a['time'],q['time'],a['landAlong'],q['landAlong']): d.append(a['time']-q['time']+(max(q['landAlong'],0)-max(a['landAlong'],0))/6)
        print(n,lab,len(d),'か所 中央値 %.2f 秒速い'%st.median(d),'速い',sum(x>.017 for x in d),'同じ',sum(abs(x)<=.017 for x in d),'遅い',sum(x<-.017 for x in d))
