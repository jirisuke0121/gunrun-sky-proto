// 企画の出発点（最寄りの同じ高さの経路点）で、実際の1体に対して赤表示を待つ。
// 赤が出たら Space。着地先を置き換えない。各方向は独立したテスト用の初期配置で、通常出現率ではない。
// node tools/combo-map/red-entry.cjs [port]   QUERY='&combo=1' は R5。EDGE=1 は赤の予定地点に近い経路点から。
const fs=require('node:fs');
const {open}=require('../temple/harness.cjs');
const query=process.env.QUERY||'';
const routes=require('./combos.json').filter(p=>p.pts[1][4]==='red'&&(p.q||'')===query);
(async()=>{
  const {page,close,errors}=await open({page:'index.html',port:+process.argv[2]||9390,query,viewport:{width:640,height:360}});
  try {
    await page.waitForFunction(()=>window.skyAutoDodge && window.skyParry && __skyInternals.Jt.some(z=>!z.dead));
    const data=await page.evaluate(({routes,edge})=>{
      const g=__game,c=g.P,s=__skyInternals,A=skyAutoDodge,P=skyParry;
      const rr=g.debug.renderer;rr.render=rr.clear=()=>{};
      const step=()=>g.frameOnce(1/60);
      const key=type=>dispatchEvent(new KeyboardEvent(type,{code:'Space'}));
      const pos=()=>[c.pos.x,c.pos.y,c.pos.z].map(v=>+v.toFixed(2));
      // 目標点との距離と、目的の屋根に実際に乗れたかを区別する。
      const tops={r1:[-13,2,11,14],r2:[12,14,-4.2,-2],r3:[31.5,38.8,-22.8,-18.6],r5:[-26.4,-24,-3.2,-1]};
      const out=[];
      for(const route of routes) {
        const [,y]=route.pts[0], [x,,z]=route.pts[edge?1:0],[tx,ty,tz]=route.pts[2];
        const dist=p=>Math.hypot(p.x-x,p.z-z);
        const a=g.NAV.nodes.filter(p=>Math.abs(p.y-y)<.3&&dist(p)<=(edge?2:1.2)).sort((l,r)=>dist(l)-dist(r))[0];
        if(!a)throw Error('開始地点に床なし '+route.id);
        for(let dir=0;dir<8;dir++){
          const dx=Math.sin(dir*Math.PI/4),dz=Math.cos(dir*Math.PI/4);
          const zx=a.x+1.6*dx,zz=a.z+1.6*dz;
          if(!g.st(zx,zz).some(v=>Math.abs(v-a.y)<.25)||!s.oe(zx,a.y+.05,zz,.35,1.8)) continue;
          // 前の試行で落下して消えた追手や合図の残りを次の配置へ持ち越さない。
          g.startGame();
          for(let f=0; f<120 && !s.Jt.some(z=>!z.dead); f++)step();
          g.S.sendLog=g.S.autoFire=g.S.aimAuto=g.S.gunOn=false;
          g.GAME.spawnT=g.GAME.surgeT=1e9;g.SCR.off=g.PACE.off=g.MARK.off=true;
          if(g.STALK)g.STALK.spawned=true;
          const Z=s.Jt.find(z=>!z.dead);
          for(const z of s.Jt) if(z!==Z) z.dead=true;
          if (!Z) throw Error('追手の再生成に失敗');
          key('keyup');A.reset();P.reset();P.cool=3;skyDodgeShow.reset?.();window.skyBite?.reset?.();
          window.skyZombieVault?.cancel?.();
          g.placeAt({x:a.x,y:a.y,z:a.z,yaw:Math.atan2(-dx,-dz)});
          c.vel.set(0,0,0);Object.assign(c,{life:3,invuln:0,onGround:true,state:'normal',jumpBuf:0});
          Z.pos.set(zx,a.y,zz);Z.vel.set(0,0,0);
          Object.assign(Z,{dead:false,remove:false,stun:0,atkT:.45,atkCD:5,act:null,stalker:false,boss:false,
            biteHold:false,biteCrowd:false,fall:null,rise:null,spawnT:0,hp:1e6,onGround:true});
          const row={route:route.id,edge,dir,from:pos(),target:[tx,ty,tz]};
          for(let i=0;i<35 && P.shown!=='red';i++)step();
          row.shown=P.shown;
          if(P.shown==='red'){
            key('keydown');step();key('keyup');
            row.red=!!A.flight?.red;row.kind=A.flight?.kind;
            for(let i=0;i<210&&(A.flying||!c.onGround);i++)step();
            row.to=pos();
            const [x0,x1,z0,z1]=tops[route.id];
            const ok=row.red&&!A.flying&&c.onGround&&c.life===3&&Math.abs(c.pos.y-ty)<.25;
            row.hit=!!(ok && Math.hypot(c.pos.x-tx,c.pos.z-tz)<1.6);
            row.onRoof=!!(ok && c.pos.x>=x0&&c.pos.x<=x1&&c.pos.z>=z0&&c.pos.z<=z1);
            // R3 はその着地点から橋の的が射程に入るか。照準だけ合わせ、掛け先はゲーム側で決める。
            if(route.id==='r3' && row.onRoof) {
              const dx=29-c.pos.x,dz=-10-c.pos.z;
              c.yaw=Math.atan2(-dx,-dz);
              c.pitch=Math.atan2(13-c.pos.y-c.eye,Math.hypot(dx,dz));
              g.frameOnce(0);
              row.pick=g.hookTarget()?.slice(0,3) || null;
              if(row.pick?.join(',')==='29,13,-10'){
                c.hookPressed=true;step();
                row.launched=c.state==='hook' && c.hook?.[0]===29;
                for(let j=0;j<240&&(c.state==='hook'||!c.onGround);j++)step();
                row.after=pos();
                row.bridge=!!(row.launched&&c.onGround&&c.pos.y>=10.5&&c.pos.x>=17&&c.pos.x<=35&&c.pos.z>=-10&&c.pos.z<=-1.5);
              }
            }
          }
          out.push(row);
        }
      }
      return out;
    },{routes,edge:process.env.EDGE==="1"});
    fs.writeFileSync(process.env.OUT||'/tmp/red-entry.json',JSON.stringify(data));
    for(const p of routes) {
      const a=data.filter(r=>r.route===p.id);
      console.log(p.id,'配置',a.length,'赤入力成立',a.filter(r=>r.red).length,'指定点1.6m以内',a.filter(r=>r.hit).length,'対象面',a.filter(r=>r.onRoof).length,'橋',a.filter(r=>r.bridge).length);
    }
    if(errors.length) throw Error(errors.join('\n'));
  } finally { await close(); }
})().catch(e=>{console.error(e);process.exit(1);});
