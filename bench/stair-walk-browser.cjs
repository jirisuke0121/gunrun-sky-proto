const fs=require('node:fs'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const base=process.env.RUNNING_QA_URL||'http://127.0.0.1:8778/';
(async()=>{let browser,server;
try{
 if(!process.env.RUNNING_QA_URL){server=spawn('python3',['-m','http.server','8778','--bind','127.0.0.1'],{stdio:'ignore'});for(let i=0;i<50;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100));}}
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[],results=[];
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(()=>window.__hold=true);
 await page.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0,"ok":true}'}));
 for(const map of ['index.html','canyon.html?practice=1']){
  await page.goto(base+map);await page.waitForFunction(()=>window.__game&&window.skyStairWalk&&!document.getElementById('bStart').disabled);
  const result=await page.evaluate(()=>{
   const w=window,g=w.__game,c=g.P,failures=[];g.S.sendLog=false;g.startGame();g.GAME.over=false;
   g.GAME.spawnT=g.GAME.surgeT=1e9;Object.assign(g.S,{autoFire:false,aimAuto:false,autoSprint:true});
   for(const key of Object.keys(g.keys))g.keys[key]=false;
   function reset(p,yaw,speed,touch=false){
    w.skySwing?.reset();g.keys.KeyW=false;g.keys.KeyS=false;g.keys.ShiftLeft=false;
    c.pos.set(p[0],p[1]+.0001,p[2]);c.lastGround.copy(c.pos);c.vel.set(0,0,0);
    Object.assign(c,{yaw,pitch:0,state:'normal',onGround:true,h:1.75,slideCD:0,slideBuf:0,slideT:0,catchCD:0,jumpBuf:0,coyote:.15,airT:0,edgeOff:null,setCD:0,crouchPressed:false,hookPressed:false,hookCD:0,life:3,invuln:1e9});
    g.S.sprintSpeed=g.S.walkSpeed=speed;
    const input=w.__skyInternals.inputState;Object.assign(input,{on:touch,x:0,y:0,mag:0,slideHeld:false});
   }
   let cases=0;
   for(const f of w.skyStairWalk.flights)for(const reverse of [false,true])for(const offset of [-.2,0,.2])for(const speed of [2.6,6])for(const touch of [false,true]){
    const axis=f.axis==='x'?'X':'Z',steps=[...f.steps].sort((a,b)=>a['min'+axis]-b['min'+axis]);if(reverse)steps.reverse();
    const first=steps[0],last=steps.at(-1),sign=reverse?-1:1,start=(first['min'+axis]+first['max'+axis])/2,cross=(f.left+f.right)/2+offset;
    let target=(last['min'+axis]+last['max'+axis])/2;if(f.id==='east-tower-stair'&&!reverse)target=60.9;
    reset(f.axis==='x'?[start,first.maxY,cross]:[cross,first.maxY,start],f.axis==='x'?-sign*Math.PI/2:sign>0?Math.PI:0,speed,touch);
    for(let i=0;i<12;i++)g.playerStep(1/120);
    if(touch)Object.assign(w.__skyInternals.inputState,{on:true,x:0,y:-1,mag:1});else g.keys.KeyW=true;
    const distance=Math.abs(target-c.pos[f.axis]);let done=false,error='';
    for(let i=0;i<Math.ceil((distance/speed+1)*120);i++){
     g.playerStep(1/120);
     if(c.state!=='normal'){error='state '+c.state;break;}
     if(!c.onGround){error='airborne';break;}
     if((target-c.pos[f.axis])*sign<=.12){done=true;break;}
    }
    if(!done||error)failures.push({id:f.id,reverse,offset,speed,touch,pos:c.pos.toArray(),error:error||'blocked'});
    cases++;
   }
   // Enter from the real roof and continue onto the widened upper landing.
   if(!w.skyPracticeMode)for(const x of [-60.25,-48.75])for(const touch of [false,true]){
    const west=x<-55;reset([x,west?4.2:4,west?-5.3:-4.7],0,6,touch);
    if(touch)Object.assign(w.__skyInternals.inputState,{on:true,x:0,y:-1,mag:1});else g.keys.KeyW=true;
    let done=false;
    for(let i=0;i<240;i++){g.playerStep(1/120);if(c.state!=='normal'||!c.onGround)break;if(c.pos.z<-11.7){done=true;break;}}
    if(!done)failures.push({id:'tower-entrance',x,touch,pos:c.pos.toArray(),state:c.state,ground:c.onGround});cases++;
   }
   g.keys.KeyW=false;w.__skyInternals.inputState.on=false;g.cam(0);g.frameOnce(0);
   // Editor/export callers must still be able to serialize the solids.
   const stairSolids=g.solids.filter(b=>b.walkStair);
   if(stairSolids.some(b=>Object.getOwnPropertyDescriptor(b,'walkStair')?.enumerable))throw Error('stair metadata is enumerable');
   JSON.stringify(stairSolids.map(({mesh,...b})=>b));
   return{flights:w.skyStairWalk.flights.length,cases,failures};
  });
  results.push({map,...result});
  fs.mkdirSync('browser-evidence/stairs',{recursive:true});
  await page.screenshot({path:'browser-evidence/stairs/'+(map.startsWith('index')?'town':'practice')+'.png'});
 }
 // 階段の足もとへ走り込んでも「よじ登り」に化けない（12/30、docs/TRAP_SPOTS_2026-12-29.md 15 章）：寺も。登録の無い段を足したら、ここには出ないので tools/stuck/probe.cjs でも見る
 // 前の決まりで落ちることの確かめ：node bench/stair-walk-browser.cjs stairFoot=0（12/30：旧市街・寺とも落ちる）
 const extra=process.argv[2]?'?'+process.argv[2]:'';
 for(const map of ['index.html','temple.html']){
  await page.goto(base+map+extra);await page.waitForFunction(()=>window.__game&&window.skyStairWalk&&!document.getElementById('bStart').disabled);
  const result=await page.evaluate(()=>{
   const g=window.__game,c=g.P,I=window.__skyInternals,failures=[];g.S.sendLog=false;g.startGame();g.GAME.over=false;g.GAME.spawnT=g.GAME.surgeT=1e9;Object.assign(g.S,{autoFire:false,aimAuto:false,autoSprint:true});let cases=0;const ids=new Set();
   for(const f of window.skyStairWalk.flights){if(f.roof||f.id==='temple-pond-skimmer-step'/* 池の底から上がる階段：1 段めが 0.64 m あり、そこは本当によじ登る */)continue;
    const A=f.axis==='x'?'X':'Z',mid=b=>(b['min'+A]+b['max'+A])/2,low=f.steps.reduce((a,b)=>b.maxY<a.maxY?b:a),high=f.steps.reduce((a,b)=>b.maxY>a.maxY?b:a),sign=Math.sign(mid(high)-mid(low))||1,foot=sign>0?f.from:f.to,half=(f.right-f.left)/2;
    for(const offset of [0,-.5,.5])for(const back of [2.5,2.42,2.34,1.6]){if(Math.abs(offset)>half-.2)continue;const s=foot-sign*back,w=(f.left+f.right)/2+offset,x=f.axis==='x'?s:w,z=f.axis==='x'?w:s;
     const floor=g.st(x,z).filter(y=>Math.abs(y-f.low+.35)<.5).sort((a,b)=>Math.abs(a-f.low+.35)-Math.abs(b-f.low+.35))[0];if(floor==null||!I.oe(x,floor+.05,z,.32,1.7))continue;
     for(const key of Object.keys(g.keys))g.keys[key]=false;for(const o of g.zombies)o.dead=o.remove=true;g.zombies.length=0;g.GAME.t=5;const dx=f.axis==='x'?sign:0,dz=f.axis==='x'?0:sign;
     c.pos.set(x,floor+.0001,z);c.lastGround.copy(c.pos);c.vel.set(dx*6,0,dz*6);Object.assign(c,{yaw:Math.atan2(-dx,-dz),pitch:0,state:'normal',onGround:true,h:1.75,slideCD:0,slideBuf:0,jumpBuf:0,coyote:.15,airT:0,edgeOff:null,setCD:0,catchCD:0,life:3,invuln:1e9});g.keys.KeyW=true;
     let error='',done=false;for(let i=0;i<240;i++){g.playerStep(1/120);if(c.state!=='normal'){error=c.state;break;}if((c.pos[f.axis]-foot)*sign>Math.min(1.6,f.to-f.from)){done=true;break;}}
     g.keys.KeyW=false;cases++;ids.add(f.id);if(error)failures.push({id:f.id,offset,back,error,pos:c.pos.toArray()});}}
   return{flights:ids.size,cases,failures};});
  // 段の面に体を付けてまっすぐ押しても、「歩いて上がれる」と見てよじ登りを止めたせいで動けなくなる所が無い（12/30：寺の裏山の石段の頭は、低い段の手前に 0.5 m の段があって止まった。旧市街の階段の端にも、前から 3 か所あった）
  const stuck=await page.evaluate(()=>{
   const g=window.__game,c=g.P,I=window.__skyInternals,W=window.skyStairWalk,rule=W.canWalk,failures=[];let cases=0,held=0,said=false;
   const push=(x,y,z,dx,dz)=>{for(const o of g.zombies)o.dead=o.remove=true;g.zombies.length=0;g.GAME.t=5;c.pos.set(x,y+.0001,z);c.lastGround.copy(c.pos);c.vel.set(0,0,0);Object.assign(c,{yaw:Math.atan2(-dx,-dz),pitch:0,state:'normal',onGround:true,h:1.75,slideCD:0,slideBuf:0,jumpBuf:0,coyote:.15,airT:0,edgeOff:null,setCD:0,catchCD:0,life:3,invuln:1e9});
    for(const key of Object.keys(g.keys))g.keys[key]=false;g.keys.KeyW=true;let moved=false;for(let i=0;i<120&&!moved;i++){g.GAME.t+=1/120;g.playerStep(1/120);moved=c.state!=='normal'||Math.hypot(c.pos.x-x,c.pos.z-z)>=.35;}g.keys.KeyW=false;c.state='normal';return moved;};
   for(const f of W.flights){if(f.roof)continue;const A=f.axis==='x'?'X':'Z',across=[f.left+.05,f.right-.05];for(let w=f.left+.3;w<f.right-.1;w+=.3)across.push(w);
    for(const b of f.steps)for(const dir of [1,-1])for(const w of across){const s=dir>0?b['min'+A]-.38:b['max'+A]+.38,x=f.axis==='x'?s:w,z=f.axis==='x'?w:s;for(const y of g.st(x,z)){
     if(y<f.low-.75||y>f.high+.1||!I.oe(x,y+.3,z,.32,1.4))continue;const dx=f.axis==='x'?dir:0,dz=f.axis==='x'?0:dir;cases++;said=false;W.canWalk=(...a)=>{const v=rule(...a);said||=v;return v;};const moved=push(x,y,z,dx,dz);W.canWalk=rule;if(moved)continue;held++;if(!said)continue;
     W.canWalk=()=>false;const free=push(x,y,z,dx,dz);W.canWalk=rule;if(free)failures.push({id:f.id,pos:[+x.toFixed(2),+y.toFixed(2),+z.toFixed(2)],dir:[dx,dz]});}}}
   return{cases,held,count:failures.length,failures:failures.slice(0,12)};});
  results.push({map:map+' 段の前で動けない所',...stuck});assert.ok(stuck.cases>2000,map+' 試した数 '+stuck.cases);
  results.push({map:map+' 足もとへ走り込む',...result});assert.ok(result.cases>=(map==='index.html'?120:30),map+' 試した数 '+result.cases);
 }
 fs.writeFileSync('browser-evidence/stairs/results.json',JSON.stringify({results,errors},null,2));
 console.log(JSON.stringify({results,errors},null,2));
 assert.deepEqual(errors,[]);for(const r of results)assert.deepEqual(r.failures,[],r.map);
}finally{await browser?.close();server?.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
