// 走っていて物に突っかかる所を、実ゲームの物理で数える（旧市街）。docs/SNAG_PASS_2026-12-28.md
//   node tools/stuck/probe.cjs 出力.json [追加のクエリ]     NODES=1500（経路の点から足す数）・KEYS=W|D|WD（倒し方）・ROOT=<前の版>・DENSE=1（経路の点ぜんぶ × 8 向き。PART=0/2 で半分ずつ）
// 始点と向き：実プレイで急に止まった所（bench/data/sudden-stops.json）× 向き 5 通り ＋ 経路の点から乱数（種は固定）。
// tools/run-snags.cjs との違い：8 方向でなく任意の角度・横や斜めに倒した走りも・止まった秒と「横へ何 m ずれれば通れたか」を残す。
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const here=path.resolve(__dirname,'../..'),root=path.resolve(process.env.ROOT||here),out=process.argv[2]||'probe.json',query=require.main===module?process.argv[3]||'':'';
const AREA=process.env.AREA?process.env.AREA.split(',').map(Number):null;   // AREA=x0,x1,z0,z1,y0,y1：経路の点をこの範囲だけに
const PORT=+process.env.SNAG_PORT||8873,NODES=+(process.env.NODES||1500),KEYS=process.env.KEYS||'W',PAGE=process.env.PAGE||'index.html';
const {revealHomeControl}=require(path.join(here,'bench/home-controls.cjs'));
const open=async(chromium,extra='')=>{
 const server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 for(let i=0;i<60;i++){if(await fetch(`http://127.0.0.1:${PORT}/`).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100));}
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({locale:'ja-JP',viewport:{width:640,height:360}});
 await context.addInitScript(()=>{window.__hold=true;});
 await context.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0,"ok":true}'}));
 const page=await context.newPage();page.on('pageerror',e=>console.log('PAGEERR',e.message));page.setDefaultTimeout(240000);
 await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?challengeDebug=1&campRush=0&returnRush=0&loopRush=0${query}${extra}`);
 await page.waitForFunction(()=>window.__game&&window.skySwing&&(window.SKY_ROOF_TRENCHES||window.SKY_CANYON_MAP));
 const level=page.locator('[data-difficulty=normal]').first();await revealHomeControl(page,level);await level.click();await page.locator('#bStart').click();
 await page.evaluate(()=>{const g=__game,s=__skyInternals;const clear=()=>{for(const z of s.Jt){s.ue.remove(z.m.root);if(z.pool)s.ue.remove(z.pool);}s.Jt.length=0;};clear();
  g.SCR.off=g.PACE.off=g.MARK.off=true;Object.assign(g.S,{sendLog:false,gunOn:false,autoFire:false,aimAuto:false,stalkerOn:false,stalker2:false,dropShare:0});
  const c=g.P,dt=1/60,key=(code,type)=>dispatchEvent(new KeyboardEvent(type,{code})),r=v=>Math.round(v*100)/100;
  window.__clear=clear;
  window.__put=(x,y,z,yaw)=>{for(const k of Object.keys(g.keys))g.keys[k]=false;for(const k of['Space','KeyW','KeyA','KeyS','KeyD'])key(k,'keyup');window.skySwing.reset();window.skyDash?.reset?.(false);clear();
   g.GAME.over=false;g.GAME.t=20;c.life=3;g.GAME.spawnT=g.GAME.surgeT=1e9;g.GAME.safeT=0;g.setMode('play');g.placeAt({x,y,z,yaw});
   Object.assign(c,{jumpBuf:0,coyote:0,slideBuf:0,slideCD:0,catchCD:0,hookPressed:false,crouchPressed:false,invuln:-1,edgeJump:false,edgeOff:null});for(let i=0;i<6;i++)g.advance(dt);};
  // 進む向き d へ、キーの組で走る。視点の向きは、その組で d へ進む向き。
  window.__probe=(x,y,z,dx,dz,sec,keys)=>{const turn=keys==='W'?0:keys==='D'?Math.PI/2:Math.PI/4;const yaw=Math.atan2(-dx,-dz)+turn;window.__put(x,y,z,yaw);
   const sx=c.pos.x,sy=c.pos.y,sz=c.pos.z,sg=c.onGround;for(const k of keys)key('Key'+k,'keydown');let stall=0,slow=0,tread=0,first=null,states='';const at=[];
   const free=(ox,oz)=>s.oe(c.pos.x+ox,c.pos.y+.45,c.pos.z+oz,.32,1.25);
   const floor=(ox,oz)=>{const x=c.pos.x+ox,z=c.pos.z+oz;return s.near(x-.1,z-.1,x+.1,z+.1).some(b=>!b.off&&b.solid!==false&&x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ&&b.maxY<=c.pos.y+.44&&b.maxY>=c.pos.y-.45);};
   for(let i=0;i<60*sec;i++){g.advance(dt);c.yaw=yaw;at.push([c.pos.x,c.pos.z]);if(c.state!=='normal'&&!states.includes(c.state))states+=c.state+' ';
    if(i<12||!c.onGround||c.state!=='normal')continue;const v=Math.hypot(c.vel.x,c.vel.z);if(v>2.5&&i>=16&&Math.hypot(c.pos.x-at[i-12][0],c.pos.z-at[i-12][1])<.1)tread++;   // 足踏み：速さはあるのに 0.2 秒で 0.1 m 進まない（12/30）
    if(v<3.5)slow++;if(v>=1.5)continue;stall++;
    if(!first){let edge=free(dx*.2,dz*.2);let shift=null;
     if(!edge)for(let o=.05;o<=1.001&&shift===null;o+=.05)for(const q of[1,-1]){const lx=-dz*o*q,lz=dx*o*q;if([.2,.5,.8].every(a=>free(lx+dx*a,lz+dz*a)&&floor(lx+dx*a,lz+dz*a))){shift=r(o*q);break;}}
     if(shift===null&&!edge){edge=![0,.2,-.2,.4,-.4,.6,-.6].some(o=>floor(-dz*o+dx*.9,dx*o+dz*.9)||s.near(c.pos.x-dz*o+dx*.9-.05,c.pos.z+dx*o+dz*.9-.05,c.pos.x-dz*o+dx*.9+.05,c.pos.z+dx*o+dz*.9+.05).some(b=>!b.off&&b.maxY>c.pos.y+.44&&b.minY<c.pos.y+1.7));}
     const ahead=s.near(c.pos.x-1,c.pos.z-1,c.pos.x+1,c.pos.z+1).filter(b=>!b.off&&b.maxY>c.pos.y+.44&&b.minY<c.pos.y+1.7&&b.minX<c.pos.x+.32+Math.max(0,dx)*.15+.01&&b.maxX>c.pos.x-.32+Math.min(0,dx)*.15-.01&&b.minZ<c.pos.z+.32+Math.max(0,dz)*.15+.01&&b.maxZ>c.pos.z-.32+Math.min(0,dz)*.15-.01);
     const hx=!free(Math.sign(dx)*.06,0),hz=!free(0,Math.sign(dz)*.06);
     first={hits:(hx?1:0)+(hz?1:0),by:ahead.map(b=>[b.type,r(b.maxY-c.pos.y),r(b.minX),r(b.maxX),r(b.minZ),r(b.maxZ),r(b.minY-c.pos.y)]),x:r(c.pos.x),y:r(c.pos.y),z:r(c.pos.z),t:r(i*dt),edge,shift};}}
   for(const k of keys)key('Key'+k,'keyup');return{s:[r(sx),r(sy),r(sz)],d:[r(dx),r(dz)],g:sg?1:0,e:[r(c.pos.x),r(c.pos.y),r(c.pos.z)],stall:r(stall*dt),slow:r(slow*dt),tread:r(tread*dt),first,states:states.trim()};};
  window.__nodes=g.NAV.nodes.map(n=>[n.x,n.y,n.z]);});
 return{browser,server,page};};
module.exports={open};
if(require.main===module)(async()=>{const {chromium}=require('playwright');const {browser,server,page}=await open(chromium);
try{let seed=12281;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
 const starts=[];if(PAGE==='index.html')for(const [px,py,pz,x,z] of JSON.parse(fs.readFileSync(path.join(here,'bench/data/sudden-stops.json'))).stops){const a=Math.atan2(z-pz,x-px);for(const j of[0,-12,12,-25,25]){const b=a+j*Math.PI/180;starts.push(['play',px,py,pz,Math.cos(b),Math.sin(b)]);}}
 const nodes=(await page.evaluate(()=>window.__nodes)).filter(n=>Math.abs(n[0])<75&&Math.abs(n[2])<45&&n[1]>-6&&(!AREA||n[0]>=AREA[0]&&n[0]<=AREA[1]&&n[2]>=AREA[2]&&n[2]<=AREA[3]&&n[1]>=AREA[4]&&n[1]<=AREA[5]));
 for(let i=0;i<NODES;i++){const n=nodes[Math.floor(rnd()*nodes.length)],b=rnd()*Math.PI*2;starts.push(['node',n[0],n[1],n[2],Math.cos(b),Math.sin(b)]);}
 if(process.env.DENSE){starts.length=0;const [part,parts]=(process.env.PART||'0/1').split('/').map(Number);nodes.forEach((n,i)=>{if(i%parts===part)for(let k=0;k<8;k++){const b=(k+.37)*Math.PI/4;starts.push(['node',n[0],n[1],n[2],Math.cos(b),Math.sin(b)]);}});}
 const res=[],t0=Date.now();for(let k=0;k<starts.length;k+=50){const chunk=starts.slice(k,k+50);const r=await page.evaluate(({chunk,KEYS,SEC})=>chunk.map(q=>window.__probe(q[1],q[2],q[3],q[4],q[5],SEC,KEYS)),{chunk,KEYS,SEC:+(process.env.SEC||1.5)});r.forEach((v,j)=>res.push({from:chunk[j][0],...v}));if(k%500===0)console.log(k,((Date.now()-t0)/1000|0)+'s');}
 fs.writeFileSync(out,JSON.stringify(res));
 for(const from of['play','node']){const a=res.filter(r=>r.from===from&&r.g);if(!a.length)continue;const pc=n=>(n/a.length*100).toFixed(1)+'%';const st=a.filter(r=>r.stall>.1);
  const ob=st.filter(r=>r.first&&!r.first.edge);const by=(lo,hi)=>ob.filter(r=>r.first.shift!==null&&Math.abs(r.first.shift)>lo&&Math.abs(r.first.shift)<=hi).length;
  console.log(from,KEYS,'走った',a.length,'止まった',pc(st.length),'うち縁',pc(st.length-ob.length),'物',pc(ob.length),'| 横へ0.16m以内',pc(by(0,.16)),'0.16-0.5',pc(by(.16,.5)),'0.5-1.0',pc(by(.5,1)),'壁',pc(ob.filter(r=>r.first.shift===null).length),'| 足踏み',a.filter(r=>r.tread>.1).length,'平均の停止秒',(a.reduce((n,r)=>n+r.stall,0)/a.length).toFixed(3),'遅い秒',(a.reduce((n,r)=>n+r.slow,0)/a.length).toFixed(3));}
}finally{await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exit(1);});
