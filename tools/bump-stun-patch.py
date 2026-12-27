#!/usr/bin/env python3
"""12/28：体のぶつかりで、よろけた追手のよろけを延ばす所に、壁に挟んで動いていない追手への断りを入れる（決まりは bite-shove.js の skyBumpStun）。
docs/BUMP_STUN_2026-12-28.md。temple.html は tools/temple/make-page.cjs で作り直す。
    python3 tools/bump-stun-patch.py index.html canyon.html
"""
import sys
OLD = 'm>2&&(h.vel.x-=y*m*.6,h.vel.z-=g*m*.6,h.stun=Math.max(h.stun,.3))'
NEW = 'm>2&&(h.vel.x-=y*m*.6,h.vel.z-=g*m*.6,(window.skyBumpStun?.(h,z.t)??!0)&&(h.stun=Math.max(h.stun,.3)))'
for p in sys.argv[1:]:
    s = open(p, encoding='utf-8').read()
    if NEW in s: print(p, 'もう入っている'); continue
    assert s.count(OLD) == 1, (p, s.count(OLD))
    open(p, 'w', encoding='utf-8').write(s.replace(OLD, NEW)); print(p, 'ok')
