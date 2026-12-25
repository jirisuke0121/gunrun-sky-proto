#!/usr/bin/env python3
"""大物の攻撃（2026-12-25、docs/BIG_ZOMBIE_2026-12-25.md）の差し込み口を index.html と canyon.html に当てる。何度当てても同じ。
temple.html は node tools/temple/make-page.cjs で作り直す。番号は python3 tools/version-check.py --set <番号>。"""
import re
EDITS = [
    # 追手の 1 コマ：構えの間の足・振る瞬間・構えに入る距離と長さ（大物でなければどれも null ＝前のまま）
    ('this.atkT>0?(this.atkT-=t,s*=1.2,this.atkT<=0&&(this.atkCD=.9,this.touching(1.3)&&Dd(this)))',
     'this.atkT>0?(this.atkT-=t,s*=window.skyBigAttack?.pace?.(this,t,s)??1.2,this.atkT<=0&&(this.atkCD=.9,window.skyBigAttack?.strike?.(this)||this.touching(1.3)&&Dd(this)))'),
    ('this.touching(window.skyDogPounce?.reach(this,s)??1.1)', 'this.touching(window.skyBigAttack?.reach?.(this)??window.skyDogPounce?.reach(this,s)??1.1)'),
    ('(this.atkT=.3,window.skyDogPounce?.begin(this))', '(this.atkT=window.skyBigAttack?.begin?.(this)??.3,window.skyDogPounce?.begin(this))'),
    # 体がぶつかったときの構え
    ('(h.atkT=.12)', '(h.atkT=window.skyBigAttack?.begin?.(h)??.12)'),
    # 飛ばされている間は、追手の体に押されない
    ('if(window.skyAutoDodge?.flying)continue;', 'if(window.skyAutoDodge?.flying||window.skyBigAttack?.flying)continue;'),
    # 噛まれた所（Dd）：飛ばされたら、組み付き・「つかまれた」は出さない
    ('let _bite=!!window.skyBite?.onHit(n)', 'let _fly=!!window.skyBigAttack?.onHit?.(n),_bite=_fly||!!window.skyBite?.onHit(n)'),
    ('c.life<=0?xr("caught"):rn("\\u3064\\u304B\\u307E\\u308C\\u305F")', 'c.life<=0?xr("caught"):_fly||rn("\\u3064\\u304B\\u307E\\u308C\\u305F")'),
    # 人の 1 コマの先頭・ゲームの 1 コマの終わり・ランの始め
    ('if(window.skyFallSave?.step?.(n))return;', 'if(window.skyFallSave?.step?.(n))return;if(window.skyBigAttack?.player?.(n))return;'),
    ('window.skyZombieSearch?.afterStep()', 'window.skyZombieSearch?.afterStep(),window.skyBigAttack?.step?.()'),
    ('window.skyFallSave?.reset?.()', 'window.skyFallSave?.reset?.(),window.skyBigAttack?.reset?.()'),
    # 自動の照準（lkT）：大物が持ち上げているゾンビを、近くの追手より先に狙う（撃つと落とす。docs/BIG_ZOMBIE_2026-12-25.md 8 章）
    ('const priority=distance*(rear && enemy === autoAimLock ? .82 : 1);', 'const priority=(window.skyBigAttack?.aimNear?.(enemy,distance)??distance)*(rear && enemy === autoAimLock ? .82 : 1);'),
]
for path in ['index.html', 'canyon.html']:
    s = open(path, encoding='utf8').read(); before = s
    for a, b in EDITS:
        if b in s: continue
        assert s.count(a) == 1, (path, s.count(a), a); s = s.replace(a, b)
    if 'big-attack.js' not in s:
        m = re.search(r'<script[^>]*src="\./boss-zombie\.js\?v=[^"]*"[^>]*></script>', s); assert m, path
        s = s[:m.start()] + '<script src="./big-attack.js?v=20261225-big-v1"></script>' + s[m.start():]
    open(path, 'w', encoding='utf8').write(s); print(path, 'changed' if s != before else 'same')
