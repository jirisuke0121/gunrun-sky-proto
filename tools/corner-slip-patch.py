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
 ('__skyInternals={', '__skyInternals={moveBody:(x,z)=>Dn(c,x,0,z,.42),vaultToward:(x,z)=>{let q=jc(c,x,z,.35,U.mantleReach);if(!q)return!1;Qa(q,q.h<=1.35?"vault":"mantle",Math.hypot(c.vel.x,c.vel.z));return c.state==="ledge"},'),
 # 12/29 宙の 1 歩でも、足のすぐ下の床から歩いて上がれる段には引っかからない（corner-slip.js の hop。?stairHop=0 で前）
 ('c.vel.z*n,c.onGround?.42:0)', 'c.vel.z*n,c.onGround?.42:window.skyCornerSlip?.hop?.(n)||0)'),
 # 12/29 その段で持ち上がった分と、階段で目が遅れていた分は、目の高さに一度に出さない（corner-slip.js の sink）
 ('x=c.pos.y+c.eye+s-c.landDip-rollFX.dip;c.camY=', 'x=c.pos.y+c.eye+s-c.landDip-rollFX.dip;x-=window.skyCornerSlip?.sink?.(n,x)||0;c.camY='),
 # 12/29 挟み撃ちの追手を、塔の足のアーチの真下に出さない（map-prune.js の skyUnderArch）。td と、比べる元の td0（bench/squeeze-pick）の 2 か所とも
 ('if(x<s||x>r||Math.abs(u.y-n.y)>3||', 'if(x<s||x>r||window.skyUnderArch?.(u)||Math.abs(u.y-n.y)>3||'),
 # 12/29 始まりの追手を、決めた数にそろえる：屋上から始まるとき（練習から続く最初の本番）は出す場所が 12 回とも断られることがあり、少なく始まっていた（300 回中 35 回）。いつもの開幕（人だけ。自動操作のブラウザは決まった所から始まる）でも、始まる高台によって ノーマル 9%・ハード 13% の回で足りず、2 秒の補充まで少なかった
 ('window.skyOpeningWave?.spawn(n,total)||Ih(30)}', 'window.skyOpeningWave?.spawn(n,total)||Ih(30);for(let n=0;n<8&&Jt.length<total;n++)Ih(30)}'),
]
for name in ('index.html', 'canyon.html'):
    p = root / name; s = p.read_text(encoding='utf-8')
    for old, new in PAIRS:
        if new in s: print(name, '済み'); continue
        assert s.count(old) in ((1, 2) if 'skyUnderArch' in new else (1,)), (name, s.count(old), old[:60])
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8'); print(name, 'OK')
