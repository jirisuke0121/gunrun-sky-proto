// 自動の跳び（今の物・案）で「深く落ちた・町の外・宙のまま・打ち上げ」と出た走りだけを、長めにもう一度走らせて、
// 踏み切った高さからの落差で見直す（場所の縁ではなく、実際に踏み切った所から何 m 落ちたか）。ロープに乗ったかも見る。
// node tools/gap/recheck.cjs town|temple  → out/recheck-<名前>.json（classify.py が読んで、sim の結果を置き換える）
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html';
const RUNARC={arc:'run',gadgets:true,ledges:true,margin:.5};
const MODES={q0:['p2',0],q15:['p2',.262],'q-15':['p2',-.262],q30:['p2',.524],'q-30':['p2',-.524],auto:['auto',0],a15:['auto',.262],'a-15':['auto',-.262],a30:['auto',.524],'a-30':['auto',-.524],r0:['p2',0,RUNARC],r15:['p2',.262,RUNARC],'r-15':['p2',-.262,RUNARC],r30:['p2',.524,RUNARC],'r-30':['p2',-.524,RUNARC],g0:['real',0],g15:['real',.262],'g-15':['real',-.262],g30:['real',.524],'g-30':['real',-.524]};
const SAVE=process.env.SAVE||'sim',RE=SAVE==='sim'?'recheck':'recheck-'+SAVE;   // SAVE=auto QUERY='&gapAuto=1'：本物の走るだけの跳び（auto-<名前>.json → recheck-auto-<名前>.json）
const BAD=w=>w==='deep'||w==='void'||w==='air'||w==='gadget:launch';
(async()=>{
  const scan=JSON.parse(fs.readFileSync(`sites-${name}.json`)),sim=JSON.parse(fs.readFileSync(`${SAVE}-${name}.json`));
  const todo=[];for(const s of scan.sites){const row=sim.sites[s.id]||{};for(const m of Object.keys(MODES))if(row[m]&&BAD(row[m].why))todo.push({s,m,was:row[m].why})}
  sim.voids.forEach((v,i)=>{for(const m of ['q0','r0','auto','g0'])if(v&&v[m]&&BAD(v[m].why))todo.push({s:{id:'v'+i,kind:'void',lip:v.lip,k:v.k,across:99,depth:0,dy:-99,t:-99},m,was:v[m].why})});
  const {page,close}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0&fallSave=0&help=0',port:+process.env.PORT||8975,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});await page.evaluate(()=>{AJ.setup();Object.assign(AJ.P2,{fan:[0,10,-10,20,-20,30,-30],down:3.05,lowFan:15,up:.6,minDepth:.9})});
  const out=[];
  for(const {s,m,was} of todo){
    const r=await page.evaluate(([s,mode,turn,extra])=>{const g=__game,I=__skyInternals,c=I.c;const adv=g.advance;let seenG=null,dec=null,wasGround=true,takes=[],lands=[],rope=false,states=new Set(),f0=g.stats.falls||0;
      g.advance=dt=>{const gy=c.onGround?c.pos.y:null;adv(dt);const G=window.skyGapAuto?.plan,pl=AJ.P2.plan||(G&&{tx:G.x,ty:G.y,tz:G.z,vh:G.arc.vh});
        if(pl&&!dec)dec={at:[+c.pos.x.toFixed(2),+c.pos.y.toFixed(2),+c.pos.z.toFixed(2)],tx:+pl.tx.toFixed(2),ty:+pl.ty.toFixed(2),tz:+pl.tz.toFixed(2)};
        if(dec&&dec.vh==null&&pl&&pl.vh)dec.vh=+pl.vh.toFixed(2);
        if(window.skyRopeSwing?.active?.())rope=true;
        if(G&&!wasGround&&!c.onGround&&G!==seenG&&seenG)(lands.push(G.from),takes.push(G.from));seenG=G||seenG;   // 着いたコマの内にまた跳んだ（床にいたのが 1 コマより短い）：続けて降りた分を 1 回の落差に足さない
        if(wasGround&&!c.onGround)takes.push([+c.pos.x.toFixed(2),+(gy??c.pos.y).toFixed(2),+c.pos.z.toFixed(2)]);
        if(!wasGround&&c.onGround)lands.push([+c.pos.x.toFixed(2),+c.pos.y.toFixed(2),+c.pos.z.toFixed(2)]);
        wasGround=c.onGround;states.add(c.state)};
      let a;try{a=AJ.run(s,mode,{turn,ticks:600,...(extra||{})})}catch(e){a={why:'error',msg:String(e).slice(0,120)}}
      // 宙のまま終わったら、着くまで（最大 3 秒）進める
      for(let i=0;i<180&&!c.onGround&&!rope&&(g.stats.falls||0)===f0;i++){I.keys.KeyW=true;g.advance(1/60)}I.keys.KeyW=false;
      g.advance=adv;
      return{why:a.why,dec,takes:takes.slice(0,8),lands:lands.slice(0,8),end:[+c.pos.x.toFixed(2),+c.pos.y.toFixed(2),+c.pos.z.toFixed(2)],ground:c.onGround,rope,fell:(g.stats.falls||0)>f0,states:[...states],auto:a.auto,grab:a.grab}},[s,MODES[m][0],MODES[m][1],MODES[m][2]||null]);
    let worst=0,at=null;r.takes.forEach((t,i)=>{const l=r.lands[i];if(l&&t[1]-l[1]>worst){worst=t[1]-l[1];at=t}});
    const hit=!!(r.dec&&r.lands.some(l=>Math.hypot(l[0]-r.dec.tx,l[2]-r.dec.tz)<1.2&&Math.abs(l[1]-r.dec.ty)<.7));
    const lastTake=r.takes[r.takes.length-1];
    const fix=r.rope?'gadget:rope':r.fell||(!r.ground&&lastTake&&r.end[1]<lastTake[1]-9)?'void':worst>3.2?'deep':!r.ground?'air':worst>.6?'lower':'level';
    out.push({id:s.id,m,kind:s.kind,lip:s.lip,k:s.k,was,fix,worst:+worst.toFixed(2),worstAt:at,hit,...r});
  }
  fs.writeFileSync(`${RE}-${name}.json`,JSON.stringify(out));
  const c={};for(const o of out){const k=(o.m[0]==='q'?'案A':o.m[0]==='r'?'案B':o.m[0]==='g'?'本物':'今')+' '+o.was+' → '+o.fix;c[k]=(c[k]||0)+1}console.log(name,out.length,JSON.stringify(c,null,0));
  for(const o of out)if(o.fix==='deep'||o.fix==='void'||o.fix==='air')console.log(' ',o.id,o.m,o.kind,o.was,'→',o.fix,'落差',o.worst,'踏切',JSON.stringify(o.worstAt||o.takes[o.takes.length-1]),'決めた',JSON.stringify(o.dec),'着地',JSON.stringify(o.lands.slice(0,3)),'終',JSON.stringify(o.end),o.states.join('/'));
  await close();
})().catch(e=>{console.error(e);process.exit(1)});
