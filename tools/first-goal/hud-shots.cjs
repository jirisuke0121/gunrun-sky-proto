// Screenshots of the top HUD (dawn clock) at phone and PC sizes, for docs/FIRST_GOAL_2026-12-06.md STEP 2.
// node tools/first-goal/hud-shots.cjs <out-dir> [label]   (Playwright; serves the repo on SKY_TEST_PORT)
const {chromium}=require('playwright'),{spawn}=require('node:child_process'),fs=require('fs'),path=require('path');
const out=process.argv[2]||'outputs/first-goal',label=process.argv[3]||'shot',port=Number(process.env.SKY_TEST_PORT||18931),base=`http://127.0.0.1:${port}/`;
const sizes=[['667x375',667,375,true],['844x390',844,390,true],['1280x720',1280,720,false]];
(async()=>{fs.mkdirSync(out,{recursive:true});const server=spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{for(let i=0;i<60;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const report=[];
  for(const [name,w,h,touch] of sizes){
   const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,locale:'ja-JP'});
   await ctx.route('https://**/*',r=>r.fulfill({status:200,contentType:'application/json',body:'{"top":[],"total":0}'}));
   const page=await ctx.newPage();page.setDefaultTimeout(90000);
   await page.goto(base+'index.html?firstGuide=0&lang=ja');await page.waitForFunction(()=>window.__game&&window.skyStartReadiness?.ready);
   await page.evaluate(()=>{const c=document.getElementById('challengeDifficulty');c.value='easy';c.dispatchEvent(new Event('change'))});
   await page.click('#bStart');await page.waitForFunction(()=>__game.mode==='play');
   // skip the opening glide: put the clock at 20 s so the HUD is the in-run HUD
   await page.waitForFunction(()=>document.querySelector('#unityScoreHud .unity-counter'));
   await page.evaluate(()=>{const z=__game.z||__game.GAME;if(z)z.t=Math.max(z.t,20)});await page.waitForTimeout(1500);
   const boxes=await page.evaluate(()=>{const r=s=>{const e=document.querySelector(s);if(!e)return null;const b=e.getBoundingClientRect();return b.width>0?{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}:null};
    return{gauge:r('#dawnGauge'),time:r('#unityScoreHud .unity-counter>b'),counter:r('#unityScoreHud .unity-counter'),hud:r('#unityScoreHud'),kills:r('#unityScoreHud>:nth-child(2)'),score:r('#unityScoreHud .unity-score')}});
   report.push({name,...boxes});
   await page.screenshot({path:path.join(out,`${label}-${name}.png`),clip:{x:0,y:0,width:w,height:Math.min(h,140)}});
   await ctx.close();
  }
  console.log(JSON.stringify(report,null,1));
 }finally{await browser?.close();server.kill()}})().catch(e=>{console.error(e);process.exit(1)});
