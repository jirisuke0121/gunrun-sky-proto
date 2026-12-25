# 梯子の途中で追手の体に横へ押し出され、空中で「梯子につかまったまま」になる不具合の直し（2026-12-26）。
# index.html と canyon.html に当てる。何度当てても同じ。temple.html は make-page.cjs で作り直す。
# 梯子の動き（V_）は上下にしか動かさないので、横にずれると足場の角が見つからず、y1-.95 で止まり続ける。
# 噛みつき（構え・当たり）は変えない。押し出すのをやめるだけ。
PAIRS = [
    # 1) 追手の体の押し出しは、梯子の人を動かさない（歩いて当たったとき）
    ('function fr2(dx,dz,h){if(c.onGround', 'function fr2(dx,dz,h){if(c.state==="ladder")return;if(c.onGround'),
    # 2) よろけた追手との押し合いも同じ（追手の側は今までどおり下がる）
    ('if(h.stun>0)Dn(c,y*x*.3,0,g*x*.3,0),', 'if(h.stun>0)c.state!=="ladder"&&Dn(c,y*x*.3,0,g*x*.3,0),'),
    # 3) 念のため：ほかの押し出し（爆風の風など）でずれていても、梯子の正面へ戻してから上下する
    ('// ceiling must stop the body before it enters the wall, even if no exit exists.\nc.onGround=!1;',
     '// ceiling must stop the body before it enters the wall, even if no exit exists.\n'
     '{let x=e.nx?e.x+e.nx*(ke+.22):e.x,z=e.nz?e.z+e.nz*(ke+.22):e.z;(c.pos.x!==x||c.pos.z!==z)&&oe(x,c.pos.y,z,ke,sn)&&(c.pos.x=x,c.pos.z=z)}c.onGround=!1;'),
]
for path in ['index.html', 'canyon.html']:
    s = open(path, encoding='utf8').read(); before = s
    for old, new in PAIRS:
        if new not in s:
            assert s.count(old) == 1, (path, old); s = s.replace(old, new)
    open(path, 'w', encoding='utf8').write(s); print(path, 'changed' if s != before else 'same')
