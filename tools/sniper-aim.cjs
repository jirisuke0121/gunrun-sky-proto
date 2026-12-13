// SR (sniper.js): how far the scope's cross sits from the drawn head, with the renderer on (bench/sniper-browser.cjs turns
// drawing off, so it cannot see the drawn head). A walking zombie is put 14 / 22 / 30 / 38 m in front of the runner; it is
// scoped and the cross is measured against the head bone (cm off the line of sight, every 5th frame) for 20 frames.
// `boneCm` near 10 = on the skull (the skull's centre is about 0.08-0.13 m from the bone); `boxCm` = the old fixed 1.69 m point.
// Q='x=1|srHead=box&srLock=0' node tools/sniper-aim.cjs   (DOG=1: the zombie is made a dog). Pictures: /tmp/sniper-aim-*.png
// docs/SNIPER_2026-12-11.md 18
const fs=require('fs'),{spawn}=require('child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dir=require('path').resolve(__dirname,'..'),port=process.env.PORT||'18894';
const src=fs.readFileSync(dir+'/bench/sniper-browser.cjs','utf8');
const setupSrc=src.slice(src.indexOf('const setup = page =>'),src.indexOf('  const place ='));
eval(setupSrc.replace('const setup','global.setup'));
(async()=>{
 const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{stdio:'ignore',cwd:dir});
 await new Promise(r=>setTimeout(r,1000));
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio','--disable-dev-shm-usage']});
 try{
 for(const q of (process.env.Q||'x=1|srHead=box&srLock=0').split('|')){
 const ctx=await browser.newContext({viewport:{width:640,height:360}});
 await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
 const page=await ctx.newPage(); page.setDefaultTimeout(180000);
 page.on('pageerror',e=>console.log('ERR',e.message));
 await page.goto(`http://127.0.0.1:${port}/index.html?lang=ja&manualFire=1&paraglider=0&sniper=all&campRush=0&${q}`);
 await page.waitForFunction(()=>window.__game&&window.skyStartReadiness?.ready&&window.skySniper);
 await page.locator('#homeDifficulty [data-difficulty="normal"]').first().click();
 await page.locator('#bStart').click();
 await page.waitForFunction(()=>__game.mode==='play');
 if(process.env.DOG) await page.evaluate(async()=>{ await skyDogModel.load(); const e=__skyInternals.Jt.find(e=>!e.dead&&!e.boss&&!e.stalker&&!e.dog); e.dog=true; e.kind='dog'; skyDogModel.attach(e); });
 const s=await setup(page); if(!s.best){console.log('no spot');continue;}
 for(let k=0;k<4;k++){
  const r=await page.evaluate(([k,dog])=>{
   const g=__skyInternals,{c,U,Et,Jt}=g, B=window.__srSpot;
   Object.assign(Et,{mag:8,ammo:8,reserve:0,reloadT:0,fireCD:0}); c.vel.set(0,0,0); c.pos.set(B.ax,B.ay+.02,B.az); c.yaw=B.a; c.pitch=0;
   const live=Jt.filter(e=>!e.dead&&!e.stalker); for(const e of live){ e.pos.set(e.pos.x+400,-60,e.pos.z+400); e.stun=99; }
   let e = dog ? live.find(e=>e.dog) : live.find(e=>!e.dog&&!e.boss); if(!e) e=live[0];
   const d=[14,22,30,38][k]; e.pos.set(B.ax+B.fx*d, B.y, B.az+B.fz*d); e.vel.set(0,0,0); e.stun=0; e.spawnT=0;
   for(let i=0;i<20;i++) __game.frameOnce(1/60);   // it starts walking at us, drawn
   __easyWeaponPort.trigger(true); __easyWeaponPort.trigger(false);
   const out=[];
   for(let i=0;i<20;i++){ __game.frameOnce(1/60);
     const t=skySniper.target; if(!t||skySniper.state==='off') continue;
     const cam=g.Se, f=new g.Geom.Vector3(0,0,-1).applyQuaternion(cam.quaternion);
     const hb = t.dog ? t.dogBody?.bones?.head : (()=>{let h=null; t.m.root.traverse(n=>{ if(!h&&n.isBone&&/(HumanHead|mixamorig:?Head)$/.test(n.name)) h=n; }); return h;})();
     const p=new g.Geom.Vector3().setFromMatrixPosition(hb.matrixWorld);
     const ang=(x,y,z)=>{const dx=x-cam.position.x,dy=y-cam.position.y,dz=z-cam.position.z,l=Math.hypot(dx,dy,dz);const a=Math.acos(Math.min(1,(dx*f.x+dy*f.y+dz*f.z)/l));return Math.round(Math.sin(a)*l*100);};
     out.push({i,st:skySniper.state,dog:!!t.dog,dist:+Math.hypot(t.pos.x-c.pos.x,t.pos.z-c.pos.z).toFixed(1),boneCm:ang(p.x,p.y,p.z),boxCm:ang(t.pos.x,t.pos.y+1.69,t.pos.z),boneUp:+(p.y-t.pos.y).toFixed(2)});
   }
   const st=JSON.parse(document.body.dataset.skySniper||'{}');
   skySniper.leave(true); for(let i=0;i<30;i++) __game.frameOnce(1/60);
   return {pts:out.filter((_,i)=>i%5===4), drawn:skySniper.headOf?.(e)?1:0};
  },[k,!!process.env.DOG]);
  console.log(q,JSON.stringify(r));
  if(k<=1){ await page.evaluate(()=>{ __easyWeaponPort.trigger(true); __easyWeaponPort.trigger(false); for(let i=0;i<14;i++) __game.frameOnce(1/60); }); await page.screenshot({path:`/tmp/sniper-aim-${k}-${(process.env.DOG?'dog-':'')+q.replace(/[^a-z0-9]/gi,'_')}.png`}); await page.evaluate(()=>{skySniper.leave(true);}); }
 }
 await ctx.close();}
 }finally{await browser.close();server.kill();}
})();
