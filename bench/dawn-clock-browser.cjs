// Dawn clock: the run is the night turning into morning (dawn-clock.js). Checks that
//  1. ?clock=0 is the plain dawn (no clock) and the default starts before dawn;
//  2. the light only ever gets brighter as run time passes, and at 120 s it is exactly the plain dawn;
//  3. the guided course / practice stay in full dawn; ?clockAt= freezes the clock;
//  4. the start of the run is dark but readable: near-black share stays small in fixed views, and only a little above the full dawn.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const server=http.createServer(async(req,res)=>{try{const name=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!name.startsWith(root+path.sep))throw Error('path');const type={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.wav':'audio/wav','.mp3':'audio/mpeg'}[path.extname(name)]||'application/octet-stream';res.writeHead(200,{'content-type':type});res.end(await fs.promises.readFile(name));}catch{res.writeHead(404);res.end();}});
const VIEWS=[null,[-20,60,70,-20,0,0,55],[-60,14,40,-40,3,0,60],[-31.4,5.5,2.9,-32.7,4.9,-7,70],[24,11,-12,-20,3,8,62],[-34,11,12,10,2,-10,62]];
async function open(browser,base,query){
 const ctx=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true,locale:'ja-JP'});
 await ctx.addInitScript(()=>{try{localStorage.setItem('gunrun-render-quality-v1','high')}catch{}});
 await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0,"ok":true}'}));
 const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(300000);/* 12/19: 3 ページを開いたまま進めるので、3 ページめの読み込みは手元で 40〜60 秒・CI では 120 秒を超えた（12/14 の後のどこかから。見た目の直しの前の版でも同じ長さ） */p.on('pageerror',e=>errors.push(e.message));
 await p.goto(base+`index.html?camera=after&lang=ja&controlpick=0&hookGuide=0&dev=1${query}`);
 await p.waitForFunction(()=>window.skyStartReadiness?.ready&&document.body.dataset.skyHumanLoaded==='true'&&window.skyLookInfo);
 await p.locator('#bStart').tap();await p.waitForTimeout(2500);
 return{ctx,p,errors};
}
const state=p=>p.evaluate(()=>{const g=window.__skyInternals,S=g.ue;return{t:g.z.t,p:window.skyDawnClock?.progress(),ambient:window.skyAmbient,fog:S.fog.color.getHex(),exposure:window.__game.debug.renderer.toneMappingExposure,
 sunY:window.skySunDir.y,sunIntensity:(()=>{let v=null;S.traverse(o=>{if(o.isDirectionalLight&&o.castShadow&&v===null)v=o.intensity});return v})(),far:window.skyFarScenery?.mesh.material.color.toArray(),
 band:(()=>{const b=window.skyDawnClock?.band;if(!b)return null;const c=b.geometry.attributes.color,at=b.userData.at;let mid=0,side=0,high=0;for(let i=0;i<at.length;i++){const v=c.getX(i);const az=Math.round(at[i][0]),el=at[i][1];if(az===0&&el===0)mid=v;if(Math.abs(az)===100&&el===0)side=Math.max(side,v);if(az===0&&el===28)high=v}return{visible:b.visible,named:b.name,triangles:b.geometry.index.count/3,gain:window.skyDawnClock.bandGain(),mid,side,high}})(),
 sunAmbient:(()=>{let v=null;window.__skyInternals.ue.traverse(o=>{if(o.isDirectionalLight&&o.castShadow&&v===null)v=o.intensity});return v/(window.skyAmbient||1)})(),risen:window.skyDawn?.risenAt?.(),
 sunline:window.skySunlit?.height.value,sunK:window.skySunlit?.strength.value,cssP:getComputedStyle(document.getElementById('vignette')||document.documentElement).getPropertyValue('--dawn-p').trim(),smoke:window.skyDawn?.state?.smoke,
 lights:(()=>{const l=window.skyFarScenery?.lights;return l?{visible:l.visible,opacity:l.material.opacity,count:window.skyFarScenery.lightCount,triangles:l.geometry.attributes.position.count/3,named:l.name}:null})()}});
const luma=h=>.2126*(h>>16&255)+.7152*(h>>8&255)+.0722*(h&255);
// Wait `ms` AND `n` animation frames of the page after changing the clock. dawn-clock.js / dawn.js only move the sky in
// requestAnimationFrame, and with three town pages open under SwiftShader a page draws 1-2 frames a second (gaps up to
// 2.5 s measured 12/08): a 250 ms wait could pass with no frame, the sample was then the previous step's sky (CI on 12/08:
// "the dawn band is gone at full dawn" read the 119 s band). Two frames: the game ends the run in the first (z.t >= 120),
// dawn.js starts the clear's pulse in the second, so the pulse wait that follows sees it. Callbacks run in request order,
// so the page's own loops have run before ours in each frame.
const settle=(p,ms,n=2)=>p.evaluate(([ms,n])=>Promise.race([
 Promise.all([new Promise(r=>setTimeout(r,ms)),new Promise(r=>{const f=()=>--n?requestAnimationFrame(f):r();requestAnimationFrame(f)})]),
 new Promise((_,no)=>setTimeout(()=>no(Error('no animation frame for 30 s')),30000))]),[ms,n]);
async function dark(p,view){
 return p.evaluate(v=>new Promise(resolve=>{
  const g=window.__skyInternals,r=window.__game.debug.renderer;
  if(!window.__moodPatched){const orig=r.render.bind(r);window.__moodPatched=true;
   r.render=(s,c)=>{const w=window.__moodView;if(w&&c===g.Se){c.position.set(w[0],w[1],w[2]);c.lookAt(w[3],w[4],w[5]);c.fov=w[6];c.updateProjectionMatrix();}
    orig(s,c);
    if(window.__moodGrab&&c===g.Se){window.__moodGrab=false;const k=document.createElement('canvas');k.width=r.domElement.width>>2;k.height=r.domElement.height>>2;const x=k.getContext('2d',{willReadFrequently:true});x.drawImage(r.domElement,0,0,k.width,k.height);
     const d=x.getImageData(0,0,k.width,k.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(.2126*d[i]+.7152*d[i+1]+.0722*d[i+2]<40)n++;window.__moodDark=n/(d.length/4);}};
  }
  window.__moodView=v;window.__moodDark=null;setTimeout(()=>{window.__moodGrab=true;const t=setInterval(()=>{if(window.__moodDark!==null){clearInterval(t);resolve(window.__moodDark)}},30)},700);
 }),view);
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}/`;
 const launch=()=>chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});let browser;
 try{browser=await launch();const summary={};
  const plain=await open(browser,base,'&clock=0'),clock=await open(browser,base,''),frozen=await open(browser,base,'&clockAt=0.5');
  // 1. plain dawn vs clock at the start
  const full=await state(plain.p);
  assert.equal(full.p,undefined,'?clock=0 has no clock');assert.equal(full.ambient,1.95);assert.equal(full.fog,0xf6b78e);
  assert.ok(full.lights&&full.lights.visible===false,'without the clock the far lights stay hidden (the plain dawn is day)');
  await clock.p.waitForFunction(()=>window.skyDawnClock);
  await clock.p.evaluate(()=>{window.__skyInternals.z.t=0});await settle(clock.p,400);
  const start=await state(clock.p);
  assert.ok(start.p<.45,'the run starts before dawn: '+start.p); // dawn.js starts easy at .4, normal (this page) at .18, hard at 0 (bench/dawn.test.cjs)
  assert.ok(luma(start.fog)<luma(full.fog)-40&&start.sunIntensity<full.sunIntensity,'the start is dimmer than the full dawn');
  // the dawn band: a glow on the horizon under the sun, brightest in the middle, fading sideways and upward; one small mesh
  assert.ok(start.band&&start.band.visible&&start.band.named==='Dawn band'&&start.band.triangles<=600,'the dawn band is one small mesh, shown at night: '+JSON.stringify(start.band));
  assert.ok(start.band.mid>start.band.side*3&&start.band.mid>start.band.high*2,'it sits low under the sun, not all around the sky: '+JSON.stringify(start.band));
  assert.equal(full.band,null,'no band without the clock');
  assert.ok(!(full.sunK>0),'no morning on the town without the clock');
  // far lights (castle and village windows): on while it is night, one small mesh
  assert.ok(start.lights.visible&&start.lights.opacity===1&&start.lights.named==='Far lights','the far windows are lit at the start: '+JSON.stringify(start.lights));
  assert.ok(start.lights.count>=20&&start.lights.count<=80&&start.lights.triangles<=800,'a few dozen lights in one small mesh: '+JSON.stringify(start.lights));
  // 1b. the clock owns the sky: when something paints the plain dawn over it while the run clock stands still (look-pass.js
  //     finishing late during the plane and the glide did exactly this), the night comes back at once, not at the landing
  await clock.p.evaluate(()=>{const g=window.__skyInternals,S=g.ue;g.z.t=0;S.fog.color.set(0xf6b78e);S.background?.set?.(0xf6b78e);window.__domeBefore=Array.from(g.Se.children.find(c=>c.geometry?.attributes?.color&&c.geometry.attributes.position).geometry.attributes.color.array.slice(0,30));});
  await settle(clock.p,500);
  const healed=await state(clock.p);
  assert.ok(luma(healed.fog)<luma(full.fog)-40,'a foreign haze colour is replaced by the night again: '+healed.fog.toString(16));
  // The player's own view (VIEWS[0] = null in 4 and 4b) is the clock page's game camera here, at the start of the run, held
  // as a fixed view for both pages. After the 120 s step below the run is over and the clear scene (clear-scene.js, 11/30)
  // flies the camera (behind the runner and up under the beams while the runner is hoisted): measured 12/08, that camera
  // read 2-26% near-black at t = 70 depending on the frame the check landed on, and 41% once, so "the player's camera"
  // later in the test was neither the player's view nor the same view on the two pages.
  await clock.p.waitForFunction(()=>!window.skyParaglider||window.skyParaglider.phase==='off');
  const playerView=await clock.p.evaluate(()=>{const c=window.__skyInternals.Se,at=c.getWorldDirection(c.position.clone()).multiplyScalar(10).add(c.position);return[c.position.x,c.position.y,c.position.z,at.x,at.y,at.z,c.fov]});
  // 2. monotonic over the run, equal to the plain dawn at 120 s
  let prev=null;const samples=[],bandSeen=[],sunSeen=[];
  for(const t of [0,10,20,30,45,60,75,90,105,119,120]){
   await clock.p.evaluate(t=>{window.__skyInternals.z.t=t},t);await settle(clock.p,250);
   // a bell (30/60/90 s) or the clear (120 s) adds a pulse of sunlight for ~3 s (pulse()); measure the light after it
   // the pulse is ~3 s of real time but ends only on a frame; 15 s like 4b below (CPU x6: a frame every 0.5-1 s, 8 s ran out once)
   await clock.p.waitForFunction(()=>!window.skyDawnClock.pulsing?.(),null,{timeout:15000});await clock.p.waitForTimeout(100);
   const s=await state(clock.p);samples.push([t,+s.p.toFixed(3),+s.ambient.toFixed(3),luma(s.fog)|0]);
   if(prev){assert.ok(s.p>=prev.p&&luma(s.fog)>=luma(prev.fog)-.01&&s.sunIntensity>=prev.sunIntensity-1e-6&&s.exposure<=prev.exposure+1e-6,`brightness never goes down (t=${t})`)}
   if(prev)assert.ok(s.lights.opacity<=prev.lights.opacity+1e-6,`the far lights only go out (t=${t})`);
   bandSeen.push([t,+s.band.gain.toFixed(3),+s.band.side.toFixed(3)]);
   if(prev)assert.ok(s.sunline<=prev.sunline+1e-6,`the sunlit line only comes down (t=${t})`);sunSeen.push([t,+s.sunline.toFixed(1),s.cssP,s.smoke]);
   prev=s;
  }
  assert.ok(prev.lights.visible===false&&prev.lights.opacity===0,'the far lights are out at dawn');
  assert.equal(await clock.p.evaluate(()=>window.skyFarScenery.moon.visible),false,'the moon has set at dawn (far-lands.js)');
  // the band spreads sideways through the night and is gone when the whole sky is the plain dawn
  assert.ok(Math.max(...bandSeen.map(b=>b[2]))>bandSeen[0][2]*2,'the dawn band grows wider during the run: '+JSON.stringify(bandSeen));
  assert.ok(prev.band.visible===false&&prev.band.gain===0,'the dawn band is gone at full dawn');summary.band=bandSeen;
  // the sunrise is the DIRECTION of the light, not the brightness (11/29: the night used to keep a 2.4 sun, so the morning
  // only got warmer). Sun : sky light is small at night, large after the sun is up; the sun comes up once, mid-run.
  assert.ok(start.sunAmbient<.2,'no sun at night (sun : sky light '+start.sunAmbient.toFixed(2)+')');
  assert.ok(prev.sunAmbient>1.2,'the sun carries the light at dawn (sun : sky light '+prev.sunAmbient.toFixed(2)+')');
  assert.ok(prev.risen>30&&prev.risen<90,'the sun crests the ridge once in the middle of the run (at '+prev.risen+' s)');
  // the morning on the town: the sunlit line starts above every roof and is under the streets at sunrise; the screen edges follow
  // this page is Normal (the night starts at p = .18): the line starts over the high roofs; on Hard (p = 0) it is above them all
  assert.ok(sunSeen[0][1]>14&&prev.sunline<0&&prev.sunK>.5,'the sunlit line comes down the town: '+JSON.stringify(sunSeen));
  assert.ok(await clock.p.evaluate(()=>window.skyDawnClock.pre.sunline[0][1])>20,'at the darkest point the line is above every roof');
  assert.ok(sunSeen.find(x=>x[0]===60)[1]<sunSeen.find(x=>x[0]===30)[1]-3,'each bell brings it down a visible step: '+JSON.stringify(sunSeen));
  assert.equal(sunSeen[0][2],(+sunSeen[0][2]).toFixed(2));assert.equal(prev.cssP,'1.00','the screen edges reach the morning');
  assert.ok(sunSeen.filter(x=>x[0]<88).every(x=>!x[3]),'no smoke before the last 30 s: '+JSON.stringify(sunSeen));summary.sun=sunSeen;
  assert.ok(Math.abs(prev.ambient-full.ambient)<1e-6&&prev.fog===full.fog&&Math.abs(prev.exposure-full.exposure)<1e-6&&Math.abs(prev.sunY-full.sunY)<1e-3&&Math.abs(prev.sunIntensity-full.sunIntensity)<1e-6,'at 120 s the light is exactly the plain dawn');
  assert.ok(prev.far.every(v=>Math.abs(v-1)<1e-6),'far scenery tint is gone at dawn');
  summary.samples=samples;
  // 3. practice / guided stay in dawn; clockAt freezes
  // the flag alone makes other modules look for the practice course's data, so give them an empty one while it is on
  await clock.p.evaluate(()=>{window.__skyInternals.z.t=0;window.skyPracticeCourse={wallSpots:[],dashPositions:[]};window.skyPracticeMode=true});await settle(clock.p,400);
  assert.equal((await state(clock.p)).p,1,'practice and the guided course stay in full dawn');
  const f=await state(frozen.p);assert.ok(Math.abs(f.p-.5)<.01,'clockAt=0.5 freezes at half: '+f.p);
  await frozen.p.evaluate(()=>{window.__skyInternals.z.t=100});await settle(frozen.p,300);assert.ok(Math.abs((await state(frozen.p)).p-.5)<.01,'a frozen clock ignores run time');
  // 4. the start of the run is dark but readable
  await clock.p.evaluate(()=>{window.skyPracticeMode=false;delete window.skyPracticeCourse;window.__skyInternals.z.t=0});await settle(clock.p,400);
  summary.dark=[];
  // ok: at most 20% near-black, and never much darker than the plain dawn. A view the plain dawn itself paints darker than that is
  // judged against the plain dawn only (12/24: the glide can end right beside the timber crates; their shaded side then fills 40% of
  // the player's view with or without the clock, 0.418 -> 0.387, and the absolute limit alone failed the run).
  const readable=(a,b)=>(b<=.2||b<=a)&&b-a<.12;
  const label=view=>view?JSON.stringify(view):'player view '+JSON.stringify(playerView.map(v=>+v.toFixed(1)));
  for(const view of VIEWS){const a=await dark(plain.p,view||playerView),b=await dark(clock.p,view||playerView);summary.dark.push([+a.toFixed(3),+b.toFixed(3)]);
   assert.ok(readable(a,b),`the start is too dark in a fixed view (${label(view)}): dawn ${a} -> start ${b}`);}
  // 4b. and stays readable through the sunrise: just before it (the sky light must hold until the sun is up: it once
  //     dropped early and a view went to 14% near-black) and just after it (a low sun, long shadows)
  summary.darkRise=[];
  for(const t of [45,70]){await clock.p.evaluate(t=>{window.__skyInternals.z.t=t},t);await settle(clock.p,400);await clock.p.waitForFunction(()=>!window.skyDawnClock.pulsing?.(),null,{timeout:15000});
   for(const view of VIEWS){const a=await dark(plain.p,view||playerView),b=await dark(clock.p,view||playerView);summary.darkRise.push([t,+a.toFixed(3),+b.toFixed(3)]);
    assert.ok(readable(a,b),`too dark around the sunrise (t=${t}, ${label(view)}): dawn ${a} -> ${b}`);}}
  await clock.p.evaluate(()=>{window.__skyInternals.z.t=0});
  for(const o of [plain,clock,frozen])assert.deepEqual(o.errors,[],'no page errors');
  // 5. the visible sun climbs from under the ridge while the light keeps its angle; a pulse only adds light and ends
  // measured last, with the other pages closed: a page that is not alone gets few animation frames
  for(const o of [plain,frozen])await o.ctx.close();
  const sunUp=await clock.p.evaluate(async()=>{const g=window.__skyInternals,out={},frames=n=>new Promise(r=>{const f=()=>--n?requestAnimationFrame(f):r();requestAnimationFrame(f)});g.z.t=0;await new Promise(r=>setTimeout(r,500));await frames(3);
   const sun=g.ue.children.find(o=>o.isDirectionalLight&&o.castShadow),R=window.__game.debug.renderer;
   out.glowStart=window.skyGlowDir.y;out.lightStart=window.skySunDir.y;out.base=[sun.intensity,R.toneMappingExposure];
   window.skyDawnClock.pulse(1,5,true);await new Promise(r=>setTimeout(r,500));await frames(2);out.peak=[sun.intensity,R.toneMappingExposure,g.ue.children.find(o=>o.name==='Sun shafts')?.visible];
   await new Promise(r=>{const w=()=>window.skyDawnClock.pulsing()?setTimeout(w,100):r();w()});await frames(3);out.after=[sun.intensity,R.toneMappingExposure,g.ue.children.find(o=>o.name==='Sun shafts')?.visible];return out});
  summary.sunUp=sunUp;
  assert.ok(sunUp.glowStart<0&&sunUp.lightStart>.2,'the visible sun starts under the horizon, the light stays high: '+JSON.stringify(sunUp));
  assert.ok(sunUp.peak[0]>sunUp.base[0]*1.5&&sunUp.peak[1]>=sunUp.base[1]&&sunUp.peak[2]===true,'a pulse adds sunlight and shows the shafts: '+JSON.stringify(sunUp));
  assert.ok(Math.abs(sunUp.after[0]-sunUp.base[0])<1e-6&&Math.abs(sunUp.after[1]-sunUp.base[1])<1e-6&&sunUp.after[2]===false,'and then returns exactly');

  console.log(JSON.stringify(summary));console.log('PASS dawn clock: starts before dawn, only brightens, far lights on at night and out by dawn, no sun at night and one sunrise mid-run, readable through it, a dawn band that grows under the sun, the sunlit line comes down the town, smoke only at the end, repaints when painted over, ends on the plain dawn, off for practice, readable start');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
