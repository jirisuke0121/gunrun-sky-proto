// Run feel: FOV must hold through vault/mantle, sprint shows wind streaks in the world (12/05: not the cyan screen stripes), wind follows the sprint speed (since 11/07 quietly: see WIND below).
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
// WIND (docs/AMBIENT_WIND_2026-11-07.md, 8a49e6a): the running wind was three times as loud as the music and was lowered by 14 dB on purpose:
// the gain asked for at 6 m/s went from .222 (= .5e^2) to .044 (= .1e^2, e = (speed-2)/6), never above .12; a gust (wind-fx.js) adds 12% at most.
const WIND={low:v=>.1*((v-2)/6)**2,gust:1.12,cap:.12};
const port=8795,base=`http://127.0.0.1:${port}`;
(async()=>{let b,server;try{
 server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
 for(let i=0;i<50;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100));}
 b=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--autoplay-policy=no-user-gesture-required','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage({viewport:{width:844,height:390}}),errors=[];
 await p.addInitScript(()=>window.__hold=true);p.on('pageerror',e=>errors.push(e.message));
 await p.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[]}'}));
 await p.goto(base+'/canyon.html?practice=1');await p.waitForFunction(()=>window.skyPractice&&__game.mode==='play',null,{timeout:90000});
 // The page makes its sound graph only inside a user activation (12/15, wh() in canyon.html), and practice starts by itself: when the page took more
 // than about 5 s to load, the activation Playwright gives with a call had run out, there was no wind at all, and this read 0. Make it now, inside such a call.
 await p.evaluate(()=>__skyInternals.initAudio());assert.ok(await p.evaluate(()=>!!__skyInternals.Ut.wind),'the sound graph is there');
 const r=await p.evaluate(()=>{
  const g=__game,c=g.P,dt=1/120,trace=[];
  // Read the gain the game asks for; the audio clock does not advance inside this synchronous loop.
  let target=0;const wp=__skyInternals.Ut.wind?.gain;if(wp){const set=wp.setTargetAtTime.bind(wp);wp.setTargetAtTime=(v,t,k)=>{target=v;return set(v,t,k);};}
  const tick=()=>{g.advance(dt);g.cam(dt);trace.push({st:c.state,gr:c.onGround,sp:Math.hypot(c.vel.x,c.vel.z),fov:g.debug.camera.fov,lines:+(document.getElementById('dashSpeedFx')?.style.opacity||0),streaks:(window.skyWind.frame(dt),window.skyWind.state.shown),wind:target});};
  g.keys.KeyW=true;
  // Straight run into the practice vault (x -26 -> -20), then keep running.
  for(let i=0;i<260;i++){const dx=-11.5-c.pos.x,dz=-16-c.pos.z;c.yaw=Math.atan2(-dx,-dz);tick();}
  g.keys.KeyW=false;return trace;
 });
 assert.deepEqual(errors,[]);
 const at=r.findIndex(x=>x.st==='ledge');assert.ok(at>2,'the run must reach the vault');
 let end=at;while(end<r.length&&r[end].st==='ledge')end++;
 const before=r[at-1].fov,during=Math.min(...r.slice(at,end).map(x=>x.fov));
 assert.ok(before-during<1,`FOV dipped ${(before-during).toFixed(1)} deg during the vault`);
 const sprint=r.filter(x=>x.st==='normal'&&x.gr&&x.sp>5.9);
 const avg=k=>sprint.reduce((s,x)=>s+x[k],0)/sprint.length;
 assert.ok(avg('lines')<.01,`cyan screen stripes should stay off outside DASH: ${avg('lines').toFixed(3)}`);
 const late=sprint.slice(Math.floor(sprint.length/2));assert.ok(late.reduce((s,x)=>s+x.streaks,0)/late.length>=4,`sprint wind streaks too few: ${(late.reduce((s,x)=>s+x.streaks,0)/late.length).toFixed(1)}`);
 // Every sprinting frame, not the average: the wind must be there (not silent, not lagging behind the speed) and must not creep back up.
 // .02 m/s: the wind is asked for with the speed at the end of the step, the trace reads it after the camera.
 for(const x of sprint){const lo=WIND.low(x.sp-.02),hi=Math.min(WIND.cap,WIND.low(x.sp+.02)*WIND.gust);assert.ok(x.wind>=lo&&x.wind<=hi,`sprint wind off its curve at ${x.sp.toFixed(2)} m/s: ${x.wind.toFixed(4)}, expected ${lo.toFixed(4)}-${hi.toFixed(4)}`);}
 console.log(`PASS: vault FOV dip ${(before-during).toFixed(2)} deg, sprint screen stripes ${avg('lines').toFixed(3)}, sprint streaks ${avg('streaks').toFixed(1)}, sprint wind ${avg('wind').toFixed(3)}`);
}finally{await b?.close();server?.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
