#!/usr/bin/env python3
"""箱をくり抜いた下の床を、上の道の道探しに見せない（2026-12-29、docs/OPEN_WAYS_2026-12-29.md の 3-6）。

中央の建物の 1 階を広間にすると、真上の屋上・2 階の経路の辺が約 1,000 本消えた：エンジンの Qr は、足元より下にある床のうち一番高い物へ「降りる」を選ぶので、
天井の下に新しくできた床（0 m）を拾い、屋上の溝の登り降りを「床へ降りる」と読んで捨てていた。
くり抜いた穴（trap-spots.js の cut）の範囲では、天井より上を歩いている間、穴の床を数えない（天井は塞がっているので、降りられない）。
window.SKY_COVERED_FLOORS が無いページ（入門・練習場・寺）では何も変わらない。

  python3 tools/open-ways-patch.py    index.html と canyon.html に当てる（当て済みなら何もしない）→ node tools/temple/make-page.cjs
"""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
OLD = "m=cs(y,g,s+.1);if(m.length||(m=cs(y+(t-n.x)/r*.03,g+(e-n.z)/r*.03,s+.1)),!m.length)"
NEW = "m=skyCovered(cs(y,g,s+.1),y,g,o);if(m.length||(m=skyCovered(cs(y+(t-n.x)/r*.03,g+(e-n.z)/r*.03,s+.1),y,g,o)),!m.length)"
HEAD = "function Qr(n,t,e,i,s=1.6){"
FN = "function skyCovered(m,x,z,o){let R=window.SKY_COVERED_FLOORS;if(R&&m.length)for(let q of R)o>q.top-.5&&x>q.minX&&x<q.maxX&&z>q.minZ&&z<q.maxZ&&m.some(v=>v<q.top-.5)&&(m=m.filter(v=>v>=q.top-.5));return m}"
for name in ('index.html', 'canyon.html'):
    path = root / name
    s = path.read_text(encoding='utf-8')
    if 'function skyCovered(' in s:
        print(name, '当て済み'); continue
    assert s.count(OLD) == 1 and s.count(HEAD) == 1, name
    path.write_text(s.replace(OLD, NEW).replace(HEAD, FN + HEAD), encoding='utf-8')
    print(name, '当てた')
