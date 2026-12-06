// The guided course's last stage (12/06, docs/FIRST_GOAL_2026-12-06.md STEP 3): a 20 s night on the plaza.
//  - the two chasers start at the far corners and come to the runner; the rising-sun clock and "夜明けまで あと0:20" show
//  - a fall goes back to the stage point and the clock keeps running (it never restarts)
//  - a chaser that ends up below the plaza comes back on it
//  - at 0: both char and fall, the success mark 夜を越えた shows, then the card 夜を越えた / 本番は、これを夜明けまで2分。
// Screenshots go to browser-evidence/guided-night/.
const assert=require('node:assert/strict'),fs=require('fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const port=Number(process.env.SKY_TEST_PORT||18951),base=`http://127.0.0.1:${port}/`,dir='browser-evidence/guided-night';
(async()=>{let b,server;try{fs.mkdirSync(dir,{recursive:true});
 server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
 for(let i=0;i<60;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100))}
 b=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [ret,touch,lang] of [['town',true,'ja'],['canyon',false,'en']]){
  const tag=ret+'-'+(touch?'touch':'pc')+'-'+lang;
  const ctx=await b.newContext({viewport:touch?{width:844,height:390}:{width:1280,height:720},hasTouch:touch,isMobile:touch});
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>window.__hold=true);await p.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[]}'}));
  await p.goto(base+`canyon.html?learn=1&cameraTrial=fixed&camera=after&lang=${lang}&return=${ret}&guides=0&hookGuide=0&controlpick=0`);
  await p.waitForFunction(()=>window.skyGuidedIntro&&__game.mode==='play');await p.locator('[data-learn-adopt="after"]').click();
  await p.waitForFunction(()=>skyGuidedIntro.trial===false);
  assert.equal(await p.evaluate(()=>skyGuidedIntro.skipTo('dawn')),true,tag+': skip to the night');
  const step=(s)=>p.evaluate(s=>{for(let i=0;i<Math.round(s*120);i++)__game.advance(1/120)},s);
  const look=()=>p.evaluate(()=>{const c=__game.P;return{stage:skyGuidedIntro.stage,phase:skyGuidedNight.phase,t:skyGuidedNight.t,pos:c.pos.toArray(),chasers:skyPractice.targets.map(e=>({pos:e.pos.toArray(),dead:!!e.dead,d:Math.hypot(e.pos.x-c.pos.x,e.pos.z-c.pos.z)})),text:document.querySelector('#learnDawn b')?.textContent,title:document.getElementById('learnTitle').textContent,gauge:!!document.getElementById('dawnGauge')?.getBoundingClientRect().width,marker:document.getElementById('learnTarget').hidden,respawns:skyGuidedNight.respawns}});
  const frame=async name=>{await p.evaluate(()=>{__game.cam(1/60);skyHumanView?.update(1/60);__game.frameOnce(0)});await new Promise(r=>setTimeout(r,150));await p.screenshot({path:`${dir}/${tag}-${name}.png`})};
  let s=await look();
  assert.equal(s.stage,'dawn');assert.equal(s.phase,'run');assert.ok(s.pos[0]>250&&Math.abs(s.pos[1]-11)<.3,tag+': the runner is on the plaza side: '+s.pos);
  assert.ok(s.chasers.every(e=>e.pos[0]>280),tag+': the chasers start at the far corners');assert.equal(s.gauge,true,tag+': the sun clock shows');assert.equal(s.marker,true,tag+': no marker');
  if(lang==='ja'){assert.equal(s.text,'夜明けまで あと0:20');assert.equal(s.title,'夜明けまで、生き延びろ');}else{assert.equal(s.text,'0:20 until sunrise');assert.equal(s.title,'Survive until dawn');}
  const start=Math.min(...s.chasers.map(e=>e.d));
  await step(4);s=await look();await frame('4s');
  assert.ok(Math.min(...s.chasers.map(e=>e.d))<start-6,tag+`: the chasers come (${start.toFixed(1)} -> ${Math.min(...s.chasers.map(e=>e.d)).toFixed(1)} m)`);
  // a fall: back to the stage point, the clock keeps going
  const before=s.t;await p.evaluate(()=>{const c=__game.P;c.pos.set(262,-3.5,7.5);c.onGround=false});await step(.5);s=await look();
  assert.ok(Math.abs(s.pos[0]-262)<1&&Math.abs(s.pos[1]-11)<.3,tag+': a fall goes back to the stage point: '+s.pos);assert.ok(s.t>=before,tag+': the clock did not restart ('+before.toFixed(2)+' -> '+s.t.toFixed(2)+')');
  assert.ok(await p.evaluate(()=>skyPractice.retries)>=1,tag+': it was a retry');
  // a chaser below the plaza comes back on it
  await p.evaluate(()=>{const e=skyPractice.targets[0];e.pos.set(276,-3.8,0);e.vel.set(0,0,0)});await step(.2);s=await look();
  assert.ok(s.chasers[0].pos[1]>10.5,tag+': a chaser below comes back up: '+s.chasers[0].pos);assert.ok(s.respawns>=1);
  await p.evaluate(()=>skyGuidedNight.skip(30));await step(.3);s=await look();
  assert.equal(s.phase,'sunrise',tag+': the sun rises at 0');await step(.3);
  assert.equal(await p.evaluate(()=>!!document.getElementById('dawnSeal')),true,tag+': the success mark shows');await frame('sunrise');
  await step(3);s=await look();
  assert.ok(s.chasers.every(e=>e.dead),tag+': both fell');
  await p.waitForFunction(()=>!document.getElementById('learnDone').hidden,null,{timeout:5000});await frame('card');
  const card=await p.evaluate(()=>({title:document.getElementById('learnDoneTitle').textContent,body:document.getElementById('learnDoneBody').textContent}));
  if(lang==='ja'){assert.equal(card.title,'夜を越えた');assert.equal(card.body,ret==='canyon'?'本番は、これを2分間。':'本番は、これを夜明けまで2分。');}
  else{assert.equal(card.title,'You made it through the night');assert.equal(card.body,ret==='canyon'?'The real run: this, for two minutes.':'The real run: this, for two minutes until dawn.');}
  // the header with the clock stays inside the screen
  const h=await p.evaluate(()=>{const r=document.getElementById('learnHeader').getBoundingClientRect();return{right:r.right,bottom:r.bottom,w:innerWidth,h:innerHeight}});
  assert.ok(h.right<=h.w&&h.bottom<=h.h*.6,tag+': the header fits: '+JSON.stringify(h));
  assert.deepEqual(errors,[],tag+': no page errors');
  console.log('PASS guided night',tag,JSON.stringify({start:+start.toFixed(1),respawns:s.respawns}));
  await ctx.close();
 }
}catch(e){console.error(e);process.exitCode=1}finally{await b?.close();server?.kill()}})();
