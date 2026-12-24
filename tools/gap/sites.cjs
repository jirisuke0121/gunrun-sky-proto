// 1) 縁 × 16 方向の洗い出し → 場所（踏み切りの縁と着く床の組）にまとめる。 node tools/gap/sites.cjs town|temple [クエリ]  → out/sites-<名前>.json（同じフォルダの scan.cjs は別の道具＝決め技の測定）
const fs=require('fs'),path=require('path');const {open}=require('./lib.cjs');
const name=process.argv[2]||'town',file=name==='temple'?'temple.html':'index.html',extra=process.argv[3]||'';
(async()=>{
  const t0=Date.now();
  const {page,close,errors}=await open({page:file,query:'&autoDodge=0&campRush=0&dev=1&autoJump=0'+extra,port:+process.env.PORT||8973,difficulty:'normal'});
  await page.addScriptTag({path:path.join(__dirname,'page.js')});
  const res=await page.evaluate(()=>{const r=AJ.scan();const N=__game.NAV;r.grid={x0:N.x0,z0:N.z0,ni:N.ni,nj:N.nj};
    r.blocks=__game.near(-1e4,-1e4,1e4,1e4).map(b=>[+b.minX.toFixed(2),+b.minZ.toFixed(2),+b.maxX.toFixed(2),+b.maxZ.toFixed(2),+b.minY.toFixed(2),+b.maxY.toFixed(2),b.type||'',b.off?1:0,b.solid===false?1:0]);
    r.navY=N.nodes.map(n=>[n.x,+n.y.toFixed(2),n.z]);return r});
  await close();
  const C=res.cands.filter(c=>c.phi<=50),real=C.filter(c=>!c.void);const allRays=res.cands.length;
  console.log(`${name}: 経路の点 ${res.nodes}・縁の点 ${res.edges}・線 ${res.rays}（壁 ${res.walls}）・行き先あり ${real.length}・空 ${res.voids}  ${((Date.now()-t0)/1000).toFixed(0)}s`);
  // まとめる：踏み切りの高さ・着く高さが同じで、縁どうし 1.6 m 以内・着く所どうし 1.8 m 以内
  const ang=k=>k*2*Math.PI/16;for(const c of real){c.land=[c.lip[0]+Math.cos(ang(c.k))*c.r0,c.lip[2]+Math.sin(ang(c.k))*c.r0]}
  const par=real.map((_,i)=>i),find=i=>par[i]===i?i:(par[i]=find(par[i]));
  const bucket=new Map();real.forEach((c,i)=>{const key=Math.round(c.lip[1]*2)+'|'+Math.round(c.t*2)+'|'+(c.reach?1:0);if(!bucket.has(key))bucket.set(key,[]);bucket.get(key).push(i)});
  const keys=[...bucket.keys()];
  const near=(a,b)=>Math.abs(a.lip[1]-b.lip[1])<.3&&Math.abs(a.t-b.t)<.3&&a.reach===b.reach&&Math.hypot(a.lip[0]-b.lip[0],a.lip[2]-b.lip[2])<1.6&&Math.hypot(a.land[0]-b.land[0],a.land[1]-b.land[1])<1.8;
  for(const key of keys){const [ly,lt,rc]=key.split('|').map(Number);const mine=bucket.get(key);const others=[];for(const dy of[0,1])for(const dt of[-1,0,1]){if(!dy&&dt<=0)continue;const k2=(ly+dy)+'|'+(lt+dt)+'|'+rc;if(bucket.has(k2))others.push(...bucket.get(k2))}
    for(let i=0;i<mine.length;i++){for(let j=i+1;j<mine.length;j++)if(near(real[mine[i]],real[mine[j]]))par[find(mine[i])]=find(mine[j]);for(const j of others)if(near(real[mine[i]],real[j]))par[find(mine[i])]=find(j)}}
  const groups=new Map();real.forEach((c,i)=>{const r=find(i);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(c)});
  const sites=[];for(const items of groups.values()){
    const minA=Math.min(...items.map(o=>o.r0)),cx=items.reduce((s,o)=>s+o.lip[0],0)/items.length,cz=items.reduce((s,o)=>s+o.lip[2],0)/items.length;
    const minP=Math.min(...items.map(o=>o.phi));const pool=items.filter(o=>o.phi<=minP+12).sort((p,q)=>(p.r0-q.r0>.3?1:q.r0-p.r0>.3?-1:0)||Math.hypot(p.lip[0]-cx,p.lip[2]-cz)-Math.hypot(q.lip[0]-cx,q.lip[2]-cz));const rep=pool[0];
    const lips=[...new Map(items.map(o=>[o.lip[0].toFixed(1)+','+o.lip[2].toFixed(1),o.lip])).values()];
    let w=0;for(const p of lips)for(const q of lips)w=Math.max(w,Math.hypot(p[0]-q[0],p[2]-q[2]));
    sites.push({id:0,n:items.length,width:+w.toFixed(1),ks:[...new Set(items.map(o=>o.k))].sort((a,b)=>a-b),lip:rep.lip,k:rep.k,phi:rep.phi,ba:rep.ba,bb:rep.bb,across:rep.r0,depth:rep.depth,dy:rep.dy,t:rep.t,reach:rep.reach,lower:rep.lower,minAcross:minA,maxAcross:Math.max(...items.map(o=>o.r0)),lips:lips.map(p=>[p[0],p[2]]),members:items.map(o=>[o.lip[0],o.lip[2],o.k])});}
  sites.sort((a,b)=>a.lip[0]-b.lip[0]||a.lip[2]-b.lip[2]);sites.forEach((s,i)=>s.id=i+1);
  const kind=s=>!s.reach?'far':s.dy>.6?'up':s.across<.6?(s.dy<-.45?'drop':'crack'):s.dy<-.6?'down':'level';for(const s of sites)s.kind=kind(s);
  const cnt={};for(const s of sites)cnt[s.kind]=(cnt[s.kind]||0)+1;console.log('場所',sites.length,JSON.stringify(cnt));
  const voidLips=[...new Map(C.filter(c=>c.void).map(o=>[o.lip[0].toFixed(1)+','+o.lip[2].toFixed(1)+','+o.k,[o.lip[0],o.lip[1],o.lip[2],o.k,o.phi]])).values()];const rays=C.map(o=>o.void?[o.lip[0],o.lip[1],o.lip[2],o.k,o.phi,0]:[o.lip[0],o.lip[1],o.lip[2],o.k,o.phi,1,o.r0,o.depth,o.dy,o.reach?1:0]);
  fs.writeFileSync(`sites-${name}.json`,JSON.stringify({name,file,extra,nodes:res.nodes,edges:res.edges,rays:res.rays,walls:res.walls,voids:res.voids,cands:real.length,grid:res.grid,allRays,sites,voidLips,rays,blocks:res.blocks,navY:res.navY}));
  // 縁の点ごとの「向きの窓」：外向きの線のうち、行き先がある割合
  const byNode=new Map();for(const c of C){if(!byNode.has(c.a))byNode.set(c.a,[]);byNode.get(c.a).push(c)}
  let lines=0,hit=0,hitReach=0,adj1=0,adj2=0;for(const list of byNode.values()){const ok=new Set(list.filter(c=>!c.void&&c.reach&&!(c.r0<.6&&c.dy>-.45)).map(c=>c.k));for(const c of list){lines++;if(!c.void)hit++;if(ok.has(c.k)){hitReach++;continue}if(ok.has((c.k+1)%16)||ok.has((c.k+15)%16)){adj1++;continue}if(ok.has((c.k+2)%16)||ok.has((c.k+14)%16))adj2++}}
  console.log(`縁から外へ向く線 ${lines}：届く床がまっすぐ先 ${hitReach}（${(hitReach/lines*100).toFixed(0)}%）・22.5°寄せれば ${adj1}（+${(adj1/lines*100).toFixed(0)}%）・45°で ${adj2}（+${(adj2/lines*100).toFixed(0)}%）`);
  if(errors.length)console.log('errors',errors.slice(0,3));
})().catch(e=>{console.error(e);process.exit(1)});
