// 入門の「かわし」の段（12/11、docs/GUIDED_PARRY_2026-12-11.md、guided-parry.js）。
//  - 木箱の間のマークに立つと、前から追手が来る。合図はオレンジ → 赤。赤になった瞬間に画面が止まり「赤。今、ジャンプ！」
//  - 止まっている間は世界が進まない。ジャンプ（スマホはボタン・PC は Space）で再開し、本番と同じ赤の蹴りで木箱の上へ → 次の段（exit）
//  - 外れは作らない（本人「外すパターンなんてないよ。赤の時にジャンプを押させるように、画面止めればいい」）：追手が来てから
//    赤で止まるまでは、ジャンプを押しても跳ばず（合図の前・オレンジ）、移動を入れても動かない。かわしの記録も増えない
//  - この段の間は自動の射撃・ナイフが止まっている（構えを消さない）。かわした後、追手は次の段でも追ってくる
// 写真は browser-evidence/guided-parry/。
const assert=require('node:assert/strict'),fs=require('fs'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const port=Number(process.env.SKY_TEST_PORT||18953),base=`http://127.0.0.1:${port}/`,dir='browser-evidence/guided-parry';
(async()=>{let b,server;try{fs.mkdirSync(dir,{recursive:true});
 server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});
 for(let i=0;i<60;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100))}
 b=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 for(const [touch,lang,orangeFirst] of [[true,'ja',false],[false,'en',true]]){
  const tag=(touch?'touch':'pc')+'-'+lang+(orangeFirst?'-orange':'');
  const ctx=await b.newContext({viewport:touch?{width:844,height:390}:{width:1280,height:720},hasTouch:touch,isMobile:touch});
  const p=await ctx.newPage(),errors=[];p.setDefaultTimeout(90000);p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>window.__hold=true);await p.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[]}'}));
  await p.goto(base+`canyon.html?learn=1&cameraTrial=fixed&camera=after&lang=${lang}&return=town&guides=0&hookGuide=0&controlpick=0`);
  await p.waitForFunction(()=>window.skyGuidedIntro&&__game.mode==='play');await p.locator('[data-learn-adopt="after"]').click();
  await p.waitForFunction(()=>skyGuidedIntro.trial===false);
  assert.equal(await p.evaluate(()=>skyGuidedIntro.skipTo('parry')),true,tag+': skip to the dodge');
  const look=()=>p.evaluate(()=>{const c=__game.P,P=skyGuidedParry,e=P.chaser;return{stage:skyGuidedIntro.stage,pos:c.pos.toArray(),onGround:c.onGround,state:c.state,tier:skyParry.tier,blocked:skyGuidedIntro.blocked,paused:skyGuidedIntro.pausedTarget,engaged:P.engaged,kicked:P.kicked,onCrate:P.onCrate(),miss:P.miss,misses:P.misses,bites:P.bites,
   chaser:e&&{pos:e.pos.toArray(),atkT:e.atkT,stun:e.stun,dead:!!e.dead,visible:e.m.root.visible},title:document.getElementById('learnTitle').textContent,hint:document.getElementById('learnHint').textContent,coach:document.querySelector('#learnCoachCopy b')?.textContent,
   stats:{...skyParry.stats,biteLog:undefined,biteWhy:undefined},autoFire:__skyInternals.U.autoFire,gunOn:__skyInternals.U.gunOn,others:skyPractice.targets.filter(t=>t!==e).map(t=>!!t.dead&&!t.m.root.visible)}});
  const frame=async name=>{await p.evaluate(()=>{__game.cam(1/60);skyHumanView?.update(1/60);__game.frameOnce(0)});await new Promise(r=>setTimeout(r,120));await p.screenshot({path:`${dir}/${tag}-${name}.png`})};
  // 段の入口：マークへ（追手は待っている）
  let s=await look();
  assert.equal(s.stage,'parry');assert.equal(s.autoFire,false,tag+': no auto fire / knife in this stage');assert.equal(s.gunOn,false,tag+': unarmed in this stage');
  assert.ok(s.others.every(Boolean),tag+': only one chaser');assert.ok(s.chaser.visible&&!s.chaser.dead);
  await p.evaluate(()=>skyPractice.place(skyPracticeCourse.sections.find(x=>x.id==='parry')));
  await p.evaluate(()=>{for(let i=0;i<30;i++)__game.advance(1/120)});s=await look();
  assert.equal(s.engaged,true,tag+': standing at the marker brings the chaser');
  if(lang==='ja')assert.equal(s.title,'追手が来る。止まって、合図を見る');else assert.equal(s.title,'A chaser is coming. Stop and watch the cue');
  await frame('1-coming');
  // 合図が出るまで進める（オレンジ → 赤）
  const until=(want,max=6)=>p.evaluate(({want,max})=>{const seen=[];for(let i=0;i<max*120;i++){const t=skyParry.tier;if(window.__dbg&&i%12===0)window.__dbg.push([i/120,skyGuidedParry.mode,t,__game.P.pos.x.toFixed(2),skyGuidedParry.chaser.pos.x.toFixed(2),skyGuidedParry.chaser.stun.toFixed(2),skyGuidedParry.chaser.atkT.toFixed(2),skyGuidedIntro.cue.motion]);if(t&&seen.at(-1)!==t)seen.push(t);if(want==='orange'&&t==='orange')return{seen,t:i/120};if(want==='blocked'&&skyGuidedIntro.blocked)return{seen,t:i/120};
   // 画面の指示どおり動く（「マークへ」のときだけ歩いて戻る。ほかは手を離して待つ）
   const g=__game,c=g.P,sky=__skyInternals,q=skyGuidedIntro.cue;Object.assign(sky.inputState,{on:false,x:0,y:0,id:null});
   if(q.motion==='toward'){const dx=q.at[0]-c.pos.x,dz=q.at[2]-c.pos.z,d=Math.hypot(dx,dz);if(d>.3){const yaw=skyFixedCamera.pose.yaw;Object.assign(sky.inputState,{on:true,id:900,x:(Math.cos(yaw)*dx-Math.sin(yaw)*dz)/d,y:(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/d});}}
   __game.advance(1/120);}
  Object.assign(__skyInternals.inputState,{on:false,x:0,y:0,id:null});return{seen,t:-1};},{want,max});
  // 追手が来てから赤で止まるまで：押しても跳ばない・動かない・かわしの記録も増えない（外れを作らない）
  const tryEarly=async when=>{
   const s0=await look();
   if(touch)await p.locator('#tJump').tap();else await p.keyboard.press('Space');
   await p.evaluate(()=>{const g=__game,sky=__skyInternals;for(let i=0;i<12;i++){g.keys.KeyW=true;Object.assign(sky.inputState,{on:true,id:900,x:.7,y:-.7});g.advance(1/120);}g.keys.KeyW=false;Object.assign(sky.inputState,{on:false,x:0,y:0,id:null});});
   const s1=await look(),moved=Math.hypot(s1.pos[0]-s0.pos[0],s1.pos[2]-s0.pos[2]);
   assert.ok(s1.onGround&&Math.abs(s1.pos[1]-8)<.05,tag+': a press '+when+' does not jump: '+s1.pos);
   assert.ok(moved<.05,tag+': the player stays put while the chaser comes ('+moved.toFixed(3)+' m)');
   for(const k of ['orange','red','whiffs','timing','parries'])assert.equal(s1.stats[k]||0,s0.stats[k]||0,tag+': a press '+when+' is not judged ('+k+')');
   assert.equal(s1.miss,null);assert.equal(s1.misses,0);
  };
  if(orangeFirst){
   const o=await until('orange');assert.ok(o.t>=0,tag+': the orange cue shows');s=await look();
   if(lang==='en')assert.equal(s.title,'Orange. Not yet');assert.equal(s.blocked,false,tag+': orange does not pause');
   await frame('2-orange');
   await tryEarly('on orange');
  }else await tryEarly('before the cue');
  if(process.env.DEBUG)await p.evaluate(()=>window.__dbg=[]);const r=await until('blocked',16);if(process.env.DEBUG)console.log(JSON.stringify(await p.evaluate(()=>window.__dbg)));assert.ok(r.t>=0,tag+': the red cue pauses the game: '+JSON.stringify(await look()));
  s=await look();if(process.env.DEBUG)console.log('paused',JSON.stringify(s));assert.equal(s.tier,'red',tag+': paused on red');assert.equal(s.paused,'tJump');
  if(lang==='ja')assert.equal(s.coach,'赤。今、ジャンプ！');else assert.equal(s.coach,'Red. Jump now!');
  // 止まっている間は世界が進まない
  const before=JSON.stringify([s.pos,s.chaser.pos,s.chaser.atkT]);await p.evaluate(()=>{for(let i=0;i<60;i++)__game.advance(1/60)});s=await look();
  assert.equal(JSON.stringify([s.pos,s.chaser.pos,s.chaser.atkT]),before,tag+': frozen while paused');
  await frame('4-red-paused');
  if(touch)await p.locator('#tJump').tap();else await p.keyboard.press('Space');
  if(process.env.DEBUG)console.log('after press',JSON.stringify(await look()));
  const trace=[];let landed=null;
  for(let i=0;i<60&&!landed;i++){await p.evaluate(()=>{for(let i=0;i<6;i++)__game.advance(1/120)});s=await look();trace.push([s.stage,s.pos.map(v=>+v.toFixed(2)),s.kicked,s.onCrate]);if(i===3)await frame('5-kick');if(s.stage!=='parry')landed=s;}
  assert.ok(landed,tag+': the stage ends: '+JSON.stringify(trace.slice(-8)));
  assert.equal(landed.stage,'exit',tag+': next is the walk to the next roof');
  assert.ok(landed.pos[1]>9.2&&Math.abs(landed.pos[2])>1.4&&landed.pos[0]>226.4&&landed.pos[0]<228.8,tag+': on a crate: '+landed.pos);
  assert.ok(landed.stats.redUp>=1&&landed.stats.red>=1,tag+': the real red kick onto something: '+JSON.stringify(landed.stats));
  assert.equal(landed.autoFire,true,tag+': auto fire comes back after the stage');assert.equal(landed.gunOn,true);
  assert.ok(landed.chaser.stun>0,tag+': the chaser is down');
  await frame('6-on-crate');
  // かわした後、追手は起きて追ってくる（噛まない）
  // 木箱の上に 1.2 秒いると「木箱から、ジャンプで降りる」で止まる（縁では歩きが止まる）→ 押して降りる
  const d0=Math.hypot(landed.chaser.pos[0]-landed.pos[0],landed.chaser.pos[2]-landed.pos[2]);
  const off=await p.evaluate(()=>{for(let i=0;i<3*120&&!skyGuidedIntro.blocked;i++)__game.advance(1/120);return{blocked:skyGuidedIntro.blocked,target:skyGuidedIntro.pausedTarget,coach:document.querySelector('#learnCoachCopy b')?.textContent};});
  assert.equal(off.blocked,true,tag+': on the crate it asks to jump down');assert.equal(off.target,'tJump');
  if(lang==='ja')assert.equal(off.coach,'木箱から、ジャンプで降りる');else assert.equal(off.coach,'Jump down from the crate');
  await frame('7-jump-down');
  if(touch)await p.locator('#tJump').tap();else await p.keyboard.press('Space');
  await p.evaluate(()=>{const g=__game;for(let i=0;i<6*120;i++){g.keys.KeyW=i<120;g.advance(1/120);}g.keys.KeyW=false;});s=await look();
  assert.ok(!s.onCrate&&Math.abs(s.pos[1]-8)<.1,tag+': off the crate: '+s.pos);
  assert.ok(s.chaser.visible&&!s.chaser.dead,tag+': the chaser is still there');
  const d1=Math.hypot(s.chaser.pos[0]-s.pos[0],s.chaser.pos[2]-s.pos[2]);
  assert.ok(d1<Math.max(1.6,d0),tag+`: it gets up and follows (${d0.toFixed(1)} -> ${d1.toFixed(1)} m)`);
  assert.deepEqual(errors,[],tag+': no page errors');
  assert.equal(landed.misses,0,tag+': no miss at all');assert.equal(landed.bites,0,tag+': never bitten');
  console.log('PASS',tag,JSON.stringify({kick:landed.pos.map(v=>+v.toFixed(2)),misses:landed.misses,bites:landed.bites}));
  await ctx.close();
 }
}finally{await b?.close();server?.kill();}})().catch(e=>{console.error(e);process.exit(1)});
