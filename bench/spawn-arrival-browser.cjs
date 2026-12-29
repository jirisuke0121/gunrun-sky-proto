const {chromium}=require('playwright'),{spawn}=require('node:child_process');
// Natural respawn -> stationary invulnerable player, both maps, fixed seeds (~5-10 min).
// Guard spawns are excluded (they hold position until the player comes near), and so are the opening high-ground zombies, which are
// checked separately (they come from the central high ground on purpose).
// The pass lines are those of 2026-11-02 (docs/SPAWN_REACH_2026-11-02.md): for 32 respawns, 8 runs of 4 (nobody is killed). 12/06 (f723fee)
// retired the second map (canyon) and left 4 runs = 16. 12/24: the temple is the second map, and each map has 8 runs and meets the lines by itself.
// Without the spawn gate (SPAWN_GATE_OFF=1), 12/24, 8 seeds a map: temple mean 10.7 -> 15.2 s (fails), old town 8.0 -> 8.2 s. From the
// old town's fixed start of automated browsers the gate hardly matters any more, so do not drop the temple.
// ?campRush=0 (and the two rules like it): the camping counter (12/07) lifts far chasers off the map and drops them next to a runner who stands
// for 15 s: a respawn born at 40.2 s was gone at 41.7 s and read as "never arrived". This check is about where respawns are placed.
// 12/24: the same seed now gives the same run, frame by frame. Before, the models of the zombies and the dog were still loading when the run began, and
// three.js draws every uuid from Math.random: between the seed and the first frame two runs of seed 88 drew the same 1,826 numbers, then parted.
// 12/26: a healthy zombie taken off the map by a scheduled event (night-events, 1:33) before it got here is not "never arrived" (it happens on
// every map version; which respawn it hits is the draw). It is left out, but at most 2 a map, so that a rule that eats zombies cannot hide here.
// So: wait for the models, run on the virtual clock (tools/loop-bot/virtual-clock.js), and seed, press start and run in one go, with nothing in between.
// A red run is therefore a real change of the game (or of the draw order), never the weather: do not run it again, look at the printed late zombie.
// 12/26 (later): the temple runs 16 seeds. Its mean is 11.4-11.5 s, so with 8 seeds (33 respawns) the draw alone crossed the 12 s line: the same change read 12+ s on 8 seeds and
// 11.5 s against 11.4 s before it on 16.
// 12/29: 96 temple seeds before and after the corner pass: 15 and 13 taken off by an event (they come in pairs, 1:33 and 1:35, in 11 and 9 of the runs). For 16 seeds that is
// 2-3 on average and 5 now and then, so the temple's limit is 6 (tools/stuck/temple-arrival-plan.txt).
// Usage: node bench/spawn-arrival-browser.cjs [dir] [port] [tag] [seeds]; ARRIVAL_ASSERT=0 only measures.
const path=require('node:path');
const dir=process.argv[2]||path.resolve(__dirname,'..'),port=process.argv[3]||'18830',tag=process.argv[4]||'run',seeds=(process.argv[5]||'11,22,33,44,55,66,77,88').split(',').map(Number);
(async()=>{
 const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{stdio:'ignore',cwd:dir});process.on('exit',()=>server.kill());await new Promise(r=>setTimeout(r,1200));
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const out=[];
 for(const map of (process.env.SPAWN_MAPS||'index.html,temple.html').split(','))for(const seedBase of process.argv[5]||map!=='temple.html'?seeds:[...seeds,99,110,121,132,143,154,165,176]){
  const ctx=await browser.newContext({viewport:{width:1280,height:720}});await ctx.addInitScript(()=>window.__hold=true);await ctx.addInitScript({path:path.resolve(__dirname,'../tools/loop-bot/virtual-clock.js')});
  await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0}'}));
  const page=await ctx.newPage();page.setDefaultTimeout(150000);
  await page.goto(`http://127.0.0.1:${port}/${map}?campRush=0&returnRush=0&loopRush=0`);await page.waitForFunction(()=>window.__game&&window.skyStartReadiness?.ready);
  // Every zombie model (1 + 4 townspeople) and the dog: how a zombie is made, so how many numbers it draws, depends on what has arrived.
  await page.waitForFunction(()=>(__skyInternals.zombieModels?.()||[]).length>=5&&(!window.skyDogModel||skyDogModel.ready()));await page.waitForLoadState('networkidle');
  const rows=await page.evaluate(([seedBase,gateOff])=>{
   __vclock.on();let seed=seedBase;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);if(gateOff)window.skySpawnReach={...window.skySpawnReach,allows:()=>true};
   document.querySelector('#homeDifficulty button[data-difficulty="normal"]').click();document.querySelector('#bStart').click();if(__game.mode!=='play')throw Error('the start button did not start the run');
   const g=__game,c=g.P;Object.assign(g.S,{autoFire:false,aimAuto:false,sendLog:false});c.life=9999;c.invuln=1e9;
   const track=new Map();let t=0;const TOTAL=120;
   for(let i=0;i<TOTAL*60&&!g.GAME.over;i++){
    g.advance(1/60);__vclock.step(1000/60);t+=1/60;
    for(const e of g.zombies){ if(e.dead||e.remove){const r=track.get(e);if(r&&r.reached===null&&!r.swapped&&e.dead&&e.remove&&e.hp>=8)r.swapped=+t.toFixed(1);continue;}
     let r=track.get(e);
     if(!r){r={born:t,style:e.born||'normal',from:e.pos.toArray().map(v=>+v.toFixed(1)),straight:Math.hypot(e.pos.x-c.pos.x,e.pos.z-c.pos.z),dy:e.pos.y-c.pos.y,flank:!!e.flank,dropper:!!e.dropper,cost0:null,len:0,last:e.pos.clone(),reached:null};track.set(e,r);}
     if(r.cost0===null&&e.node>=0&&e.spawnT<=0&&!e.rise&&!e.fall&&!e.act?.emerge){r.cost0=+g.FIELD[e.node].toFixed(1);r.dy0=+(e.pos.y-c.pos.y).toFixed(1);r.straight0=+Math.hypot(e.pos.x-c.pos.x,e.pos.z-c.pos.z).toFixed(1);r.t0=t;}
     if(r.reached!==null)continue;
     r.len+=e.pos.distanceTo(r.last);r.last.copy(e.pos);
     if(Math.hypot(e.pos.x-c.pos.x,e.pos.z-c.pos.z)<1.6&&Math.abs(e.pos.y-c.pos.y)<1.5)r.reached=t-(r.t0??r.born);
    }
   }
   return [...track.values()].map(r=>({swapped:r.swapped||null,style:r.style,from:r.from,straight0:r.straight0??null,dy0:r.dy0??null,cost0:r.cost0,flank:r.flank,dropper:r.dropper,len:+r.len.toFixed(1),reached:r.reached===null?null:+r.reached.toFixed(2),age:+(TOTAL-r.born).toFixed(0)}));
  },[seedBase,!!process.env.SPAWN_GATE_OFF]);
  for(const r of rows)out.push({map:map.replace('.html',''),seed:seedBase,...r});
  await ctx.close();
 }
 await browser.close();server.kill();
 require('fs').writeFileSync(path.join(require('os').tmpdir(),`spawn-arrival-${tag}.json`),JSON.stringify(out));
 const assert=require('node:assert/strict'),time=r=>r.reached===null?60:r.reached,results=[...new Set(out.map(r=>r.map))].map(map=>{
  const rows=out.filter(r=>r.map===map),ts=rows.filter(r=>r.cost0!==null&&r.age>=25&&!r.swapped&&r.style!=='guard'&&r.style!=='opening').map(time).sort((a,b)=>a-b);
  const mean=ts.reduce((a,b)=>a+b,0)/ts.length,p90=ts[Math.floor(ts.length*.9)],slow=ts.filter(x=>x>20).length;
  console.log(`${tag} ${map}: judged ${ts.length} | arrival mean ${mean.toFixed(1)}s p90 ${p90?.toFixed(1)}s max ${ts.at(-1)?.toFixed(1)}s | over 20 s: ${slow}`);
  const opening=rows.filter(r=>r.style==='opening').map(time).sort((a,b)=>a-b);
  for(const r of rows)if(r.style==='opening'?time(r)>30:r.cost0!==null&&r.age>=25&&r.style!=='guard'&&time(r)>20)console.log(`${tag} ${map}: late ${r.style==='opening'?'opening zombie':'respawn ('+r.style+')'}, seed ${r.seed}, came out at ${r.from}: ${r.reached===null?'never arrived':r.reached+' s'}`);
  if(opening.length)console.log(`${tag} ${map}: opening high-ground zombies ${opening.length} | arrival median ${opening[Math.floor(opening.length/2)].toFixed(1)}s max ${opening.at(-1).toFixed(1)}s`);
  return{map,ts,mean,p90,slow,opening};
 });
 if(process.env.ARRIVAL_ASSERT!=='0')for(const {map,ts,mean,p90,slow,opening} of results){
  assert.ok(out.filter(r=>r.map===map&&r.swapped&&r.style!=='guard'&&r.style!=='opening').length<=(map==='temple'?6:2),`${map}: at most 2 respawns a 8 runs swapped out by an event`);assert.ok(ts.length>=28,`${map}: enough respawns judged`);assert.ok(mean<=12,`${map}: mean arrival <= 12 s (15.4 s without the spawn gate)`);assert.ok(p90<=22,`${map}: p90 <= 22 s (40.7 s without the gate)`);
  assert.ok(!opening.length||opening.at(-1)<=30,`${map}: opening high-ground zombies arrive within 30 s (35.6 s median, up to 68 s, before)`);assert.ok(slow<=4,`${map}: at most 4 respawns over 20 s (11 without the gate)`);
 }
})().catch(e=>{console.error(e);process.exit(1)});
