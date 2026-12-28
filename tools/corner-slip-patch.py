#!/usr/bin/env python3
"""角の抜け（corner-slip.js）の差し込み口を、本編の人の動き（index.html・canyon.html）に当てる。temple.html は make-page.cjs で作り直す。"""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
PAIRS = [
 # 当たった後：先に corner-slip.js、使わなければ前の 0.16 m の補正
 ('(g.hitX||g.hitZ)&&D_(g,c.vel.x*n,c.vel.z*n)', '(g.hitX||g.hitZ)&&(window.skyCornerSlip?.resolve(g,n,a,o,l,edgeSpeed)||D_(g,c.vel.x*n,c.vel.z*n))'),
 # 自動の乗り越え：床の上では、カメラの正面ではなく走っている向きで
 ('c.state==="normal"&&t>0&&(c.onGround||c.edgeJump)){let m=-Math.sin(c.yaw),v=-Math.cos(c.yaw),',
  'c.state==="normal"&&(t>0||l>0&&c.onGround&&window.skyCornerSlip?.on)&&(c.onGround||c.edgeJump)){let slipDir=c.onGround&&l>0&&window.skyCornerSlip?.on,m=slipDir?a:-Math.sin(c.yaw),v=slipDir?o:-Math.cos(c.yaw),'),
 ('__skyInternals={zCull,', '__skyInternals={moveBody:(x,z)=>Dn(c,x,0,z,.42),vaultToward:(x,z)=>{let q=jc(c,x,z,.35,U.mantleReach);if(!q)return!1;Qa(q,q.h<=1.35?"vault":"mantle",Math.hypot(c.vel.x,c.vel.z));return c.state==="ledge"},zCull,'),
]
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    for old, new in PAIRS:
        if new in s: print(name, '済み'); continue
        assert s.count(old) == 1, (name, s.count(old), old[:60])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8'); print(name, 'OK')
