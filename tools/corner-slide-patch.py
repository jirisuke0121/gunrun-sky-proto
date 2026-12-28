# 物の角をかすめたら横へ抜ける（2026-12-29、corner-slide.js、docs/TRAP_SPOTS_2026-12-29.md 3 章）を index.html と canyon.html に当てる。何度当てても同じ。temple.html は make-page.cjs で作り直す。
import re
V = '20261229-trap-v1'
OLD = 'Dn(c,h,0,f,0),i?n.hitZ=!1:n.hitX=!1;return}}}function xd('
NEW = 'Dn(c,h,0,f,0),i?n.hitZ=!1:n.hitX=!1;return}}window.skyCorner?.on&&window.skyCorner.slide(n,i,t,e,c,Dn,oe,fq)}function xd('
for path in ['index.html', 'canyon.html']:
    s = open(path, encoding='utf8').read(); before = s
    if NEW not in s: assert s.count(OLD) == 1, path; s = s.replace(OLD, NEW)
    if 'src="./corner-slide.js' not in s:
        m = re.search(r'<script src="\./stair-walk\.js\?v=[^"]*"></script>', s); assert m, path
        s = s.replace(m.group(0), m.group(0) + f'<script src="./corner-slide.js?v={V}"></script>', 1)
    open(path, 'w', encoding='utf8').write(s); print(path, 'changed' if s != before else 'same')
