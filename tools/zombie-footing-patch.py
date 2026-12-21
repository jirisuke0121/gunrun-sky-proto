#!/usr/bin/env python3
"""12/21：追手の足元の確かめ（zombie-footing.js）の差し込み口。docs/ZOMBIE_FOOTING_2026-12-21.md。
index.html と canyon.html に当て、temple.html は node tools/temple/make-page.cjs で作り直す。2 回当てても変わらない。"""
import pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
EDITS = (
  ('let u=(x,y)=>bi(x,y,this.pos.y,6.2,3.6),d=this.r*.5+.1;',
   'let F=window.skyZombieFooting,D=F?F.depth(this,lt):6.2,f=(x,y)=>bi(x,y,this.pos.y,D,3.6),u=(x,y)=>f(x,y)||!!F&&F.seam(f,this.pos,x,y),d=this.r*.5+.1;'),
  ('?this.guardT=(this.guardT||0)+t:this.guardT=0,this.guardT>.8&&',
   '?this.guardT=(this.guardT||0)+t:this.guardT=0,window.skyZombieFooting?.giveUp(this,lt,ce,(n,until)=>{lt.E[n].jamT=until;pathJamEdges.add(n)}),this.guardT>.8&&'),
  ('this.startAct(g.x,g.y+.002,g.z,Ch(y.climb)*(this.stalker?.6:1)),this.blocked=!1,this.anim(t);return}',
   'this.startAct(g.x,g.y+.002,g.z,Ch(y.climb)*(this.stalker?.6:1)),window.skyZombieFooting?.jumpDown(this,U.gravity),this.blocked=!1,this.anim(t);return}'),
  ('atk=!dead&&!hit&&(z.atkT>0||z.reach||z.bash||z.biteHold||z.biteCrowd)',
   'atk=!dead&&!hit&&(z.atkT>0||(window.skyZombieFooting?window.skyZombieFooting.reaching(z,c.pos,spd):z.reach)||z.bash||z.biteHold||z.biteCrowd)'),
  ('<script src="./spawn-reach.js?v=20261207-valve-v1"></script>',
   '<script src="./spawn-reach.js?v=20261207-valve-v1"></script><script src="./zombie-footing.js?v=20261221-v1"></script>'),
)
# 同日その 2：待ち伏せの番（guard）を棒立ちさせない・zombie-routing.js の版
EDITS2 = (
  ('if(!n.guard)return!1;let e=c.pos.x-n.pos.x',
   'if(!n.guard)return!1;if(window.skyZombieFooting?.waits===!1)return n.guard=0,!1;let e=c.pos.x-n.pos.x'),
  ('./zombie-footing.js?v=20261221-v1', './zombie-footing.js?v=20261221-v2'),
  ('./enhancements.js?v=20261220-skills-v1', './enhancements.js?v=20261221-corner-v1'),
)
for name in ('index.html', 'canyon.html'):
    path = root / name; s = path.read_text(encoding='utf8')
    if 'skyZombieFooting?.waits' in s: print(name, '当て済み'); continue
    if 'skyZombieFooting' in s: EDITS = ()
    for old, new in EDITS + EDITS2:
        if s.count(old) != 1: sys.exit(f'{name}: 「{old[:50]}」が {s.count(old)} 個（1 個のはず）')
        s = s.replace(old, new)
    path.write_text(s, encoding='utf8'); print(name, '当てた')
