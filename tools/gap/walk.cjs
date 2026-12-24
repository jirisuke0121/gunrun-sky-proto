// 5) 「押さない人」の親指の模型で、今の自動の跳びと案を比べる（tools/auto-jump-walk.cjs と同じ歩き方・同じ乱数）。 node tools/gap/walk.cjs town|temple [回数]  → out/walk-<名前>.json
//   20 秒の歩きは、同じ所を回ると「小さい輪の先回り」（camp-rush.js）が追手を 1 体落とす。追手なしで測るので、戻り・輪の先回りも切って開く（12/24 夜。直す前の道具では、落ちた追手が後の歩きにも残り、寺の止まる時間を小さく見せていた）。
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html',N=+process.argv[3]||60;
const WALK=({N,cfg})=>{const g=__game,I=__skyInternals,c=I.c;g.GAME.spawnT=g.GAME.surgeT=1e9;let seed=1222;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const nodes=g.NAV.nodes.filter((n,i)=>skyRescue.interior[i]),out={runs:0,falls:0,drops:0,jumps:0,auto:0,turned:0,stoppedTicks:0,slowTicks:0,metres:0,ticks:0,lipStops:0,low:0};
  skyFlow.autoJump=cfg.mode==='now';if(window.skyGapAuto)skyGapAuto.enabled=cfg.mode==='real';Object.assign(AJ.PROP,{on:cfg.mode==='prop',fan:cfg.fan||[0],steps:!!cfg.steps,down:cfg.down||3,lowFan:cfg.lowFan??15,up:cfg.up??.6,count:0,turned:0});Object.assign(AJ.P2,{on:cfg.mode==='p2',fan:cfg.fan||[0],down:cfg.down||3.05,lowFan:cfg.lowFan??15,up:cfg.up??.6,minDepth:cfg.minDepth??.9,count:0,turned:0,plan:null,kinds:{},arc:cfg.arc||'run',gadgets:cfg.gadgets??true,ledges:cfg.ledges??true,margin:cfg.margin??.5,skipped:{},arcs:{},coolTime:.15});let rope=0;
  for(let i=0;i<N;i++){const n=nodes[Math.floor(rnd()*nodes.length)];const R=Array.from({length:40},()=>[rnd(),rnd(),rnd()]);let k=0,k0=null;AJ.place([n.x,n.y+.02,n.z],0);let yaw=rnd()*6.283,next=0,was=c.pos.y,still=0;c.yaw=yaw;const f0=g.stats.falls||0,j0=g.stats.jumps||0,a0=g.stats.autoJumps||0,y0=n.y;I.keys.KeyW=true;out.runs++;
    for(let t=0;t<1200;t++){c.invuln=1e9;c.life=9;if(t>=next){const q=R[k++%40];yaw+=(q[0]-.5)*2.2;next=t+42+q[1]*90}c.yaw+=Math.max(-.12,Math.min(.12,Math.atan2(Math.sin(yaw-c.yaw),Math.cos(yaw-c.yaw))));if(skyFollowCamera.view)skyFollowCamera.view.yaw=c.yaw;
      if(cfg.mode==='prop'){const b=AJ.propose(1/60);if(b&&b.deg)yaw=c.yaw}if(cfg.mode==='p2'){const b=AJ.propose2(1/60);if(b&&b.deg)yaw=c.yaw}
      if(cfg.mode==='real'&&skyGapAuto.plan?.deg&&!c.onGround&&k0!==skyGapAuto.plan){k0=skyGapAuto.plan;yaw=c.yaw=Math.atan2(-k0.d.x,-k0.d.z)}const x=c.pos.x,z=c.pos.z,gr=c.onGround;g.advance(1/60);if(cfg.mode==='p2')AJ.after2(1/60);const d=Math.hypot(c.pos.x-x,c.pos.z-z);if(d<1)out.metres+=d;out.ticks++;if(d<.02){out.stoppedTicks++;still++;if(still===12)out.lipStops++}else still=0;if(d<.05)out.slowTicks++;
      if(c.onGround){if(!gr&&was-c.pos.y>3.2)out.drops++;was=c.pos.y}
      if(window.skyRopeSwing?.active?.()){rope++;break}if((g.stats.falls||0)>f0)break}
    if((g.stats.falls||0)>f0)out.falls++;out.jumps+=(g.stats.jumps||0)-j0;out.auto+=(g.stats.autoJumps||0)-a0;if(c.pos.y<y0-2.5)out.low++;I.keys.KeyW=false}
  out.auto+=AJ.PROP.count+AJ.P2.count;out.turned=AJ.PROP.turned+AJ.P2.turned;out.kinds={...AJ.P2.kinds};const sec=out.ticks/60;return{runs:out.runs,sec:Math.round(sec),falls:out.falls,drops:out.drops,autoPerMin:+(out.auto/sec*60).toFixed(1),turnedPerMin:+(out.turned/sec*60).toFixed(1),stopped:+(out.stoppedTicks/out.ticks*100).toFixed(1),lipStopsPerMin:+(out.lipStops/sec*60).toFixed(1),speed:+(out.metres/sec).toFixed(2),endedLow:out.low,kinds:out.kinds,rope,skipped:{...AJ.P2.skipped},arcs:{...AJ.P2.arcs}}};
const F30=[0,10,-10,20,-20,30,-30];
const CFGS=[['切',{mode:'off'}],['今（12/22 の決まりを全員に）',{mode:'now'}],['案：まっすぐだけ',{mode:'p2',fan:[0]}],['案：15°まで寄せる',{mode:'p2',fan:[0,8,-8,15,-15]}],['案：30°まで寄せる',{mode:'p2',fan:F30}],['案：30°・降りるのは 1.1 m まで',{mode:'p2',fan:F30,down:1.1}],['参考：ふつうの高さの弧（30°）',{mode:'p2',fan:F30,arc:'high'}]];
if(/gapAuto=1/.test(process.env.QUERY||''))CFGS.splice(0,CFGS.length,['切',{mode:'off'}],['本物：走るだけの跳び（gap-auto.js）',{mode:'real'}]);   // SAVE=auto QUERY='&gapAuto=1'
(async()=>{
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&returnRush=0&loopRush=0&dev=1&autoJump=0&fallSave=0&help=0&camera=after',port:+process.env.PORT||8981,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});await page.evaluate(()=>AJ.setup());const res={};
  for(const [label,cfg] of CFGS){const r=await page.evaluate(WALK,{N,cfg});res[label]=r;console.log(name,label,JSON.stringify(r))}
  fs.writeFileSync(`walk-${process.env.SAVE?process.env.SAVE+'-':''}${name}.json`,JSON.stringify(res,null,1));if(errors.length)console.log(errors.slice(0,3));await close();
})().catch(e=>{console.error(e);process.exit(1)});
