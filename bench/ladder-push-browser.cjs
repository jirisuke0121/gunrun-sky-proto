// Real game, old town and temple. A pursuer's body against a climber must not push the runner off the ladder.
// The ladder step only moves up and down, so a sideways push left the runner hanging in the air under the lip,
// state 'ladder' for good (2026-12-26「梯子登れないバグ」). Every ladder is climbed with a pursuer pressed against
// the runner's side on every frame: the runner stays on the ladder's line and reaches the top.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const serve=require('../tools/qa-server.cjs');
(async()=>{const base=await serve(8893);let browser,total=0;
try{browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const page of['index.html','temple.html']){
  const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'ja-JP'});await ctx.addInitScript(()=>{window.__hold=true});
  await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0,"ok":true}'}));
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(180000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base+page+'?lang=ja&controlpick=0&hookGuide=0&dev=1&campRush=0&returnRush=0&loopRush=0');
  await p.waitForFunction(()=>window.skyStartReadiness?.ready&&document.body.dataset.skyHumanLoaded==='true');await p.locator('#bStart').tap();
  const rows=await p.evaluate(()=>{const g=__game,c=g.P,s=__skyInternals;g.S.sendLog=g.S.autoFire=false;c.invuln=Infinity;g.GAME.spawnT=g.GAME.surgeT=Infinity;g.SCR.off=g.PACE.off=g.MARK.off=true;
   // 追手 1 体だけを残して、毎コマ登る人の脇へ置き直す
   if(!g.zombies.length)g.spawnZombie();const z=g.zombies[0];for(const o of g.zombies.slice(1)){s.ue.remove(o.m.root);if(o.pool)s.ue.remove(o.pool)}g.zombies.length=1;
   const out=[];
   for(const L of g.LADDERS){if(L.sharedDoor)continue;const nx=L.nx||0,nz=L.nz||0,tx=-nz,tz=nx,lx=nx?L.x+nx*(c.r+.22):L.x,lz=nz?L.z+nz*(c.r+.22):L.z;
    for(const side of[1,-1])for(const stun of[0,5]){const sx=L.x+nx*.8,sz=L.z+nz*.8;
     if(g.freeAt(sx,L.y0-.12,sz,.1,.1)||!g.freeAt(sx,L.y0+.05,sz,.32,1.75))continue;
     g.GAME.t=0;skySwing.reset();skyEscapeRoutes.reset();c.pos.set(sx,L.y0+.001,sz);c.lastGround.copy(c.pos);c.safe.copy(c.pos);c.vel.set(0,0,0);c.state='normal';c.onGround=true;c.h=1.75;c.eye=1.62;c.yaw=Math.atan2(nx,nz);c.pitch=-.12;c.ledge=c.ladder=c.hook=c.zip=c.doorAction=null;c.jumpBuf=c.slideBuf=0;c.edgeJump=false;c.edgeOff=null;c.setCD=0;skyFollowCamera.reset();z.pos.set(sx+30,L.y0,sz);g.frameOnce(0);
     let attached=false,off=0,top=false,pressed=0;
     for(let i=0;i<600;i++){Object.assign(s.inputState,{on:true,id:1,x:0,y:-1});
      if(c.state==='ladder'){attached=true;pressed++;z.pos.set(c.pos.x+tx*side*.35,c.pos.y,c.pos.z+tz*side*.35);z.vel.set(0,0,0);z.stun=stun;z.dead=z.rise=z.fall=z.act=false}else z.pos.set(sx+30,L.y0,sz);
      g.advance(1/60);g.cam(1/60);skyHumanView.update(1/60);
      if(c.state==='ladder')off=Math.max(off,Math.hypot(c.pos.x-lx,c.pos.z-lz));
      if(attached&&c.state==='normal'&&c.onGround&&c.pos.y>=L.y1-.1){top=true;break}}
     Object.assign(s.inputState,{on:false,id:null,x:0,y:0});out.push({ladder:[L.x,L.y1,L.z].map(v=>+v.toFixed(1)).join(),side,stun,attached,pressed,off:+off.toFixed(3),top,state:c.state,end:c.pos.toArray().map(v=>+v.toFixed(2)).join()})}}
   return out});
  const climbed=rows.filter(r=>r.attached);total+=climbed.length;
  console.log(page,JSON.stringify({ladders:new Set(climbed.map(r=>r.ladder)).size,runs:climbed.length,top:climbed.filter(r=>r.top).length,worstOff:Math.max(...climbed.map(r=>r.off))}));
  for(const r of climbed.filter(r=>!r.top||r.off>.02))console.log('  NG',JSON.stringify(r));
  assert.ok(climbed.length>=4,page+': enough ladder climbs were tested');
  assert.ok(climbed.every(r=>r.off<=.02),page+': the runner stays on the ladder line while a pursuer presses against them');
  assert.ok(climbed.every(r=>r.top),page+': every climb reaches the top');
  assert.deepEqual(errors,[],page+': no page errors');await ctx.close();}
 console.log('PASS ladder push:',total,'climbs');
}finally{await browser?.close();}process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
