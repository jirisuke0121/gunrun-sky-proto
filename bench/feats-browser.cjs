// Real result screen, with a shortened clock and controlled endings. No external calls.
const assert=require('node:assert/strict'),path=require('node:path'),{chromium}=require('playwright')
const root=path.resolve(__dirname,'..')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']})
 try {
 const p=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,locale:'ja-JP'})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.setDefaultTimeout(120000)
 await p.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin!=='http://127.0.0.1:8197')return r.fulfill({json:{ok:true,top:[],total:0}})
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname))
  return file.startsWith(root+path.sep)&&require('node:fs').existsSync(file)?r.fulfill({path:file}):r.fulfill({status:404,body:''})
 })
 await p.addInitScript(()=>window.__hold=true)
 async function load(file){
  await p.goto('http://127.0.0.1:8197/'+file)
  await p.waitForFunction(()=>window.__game&&window.skyStartReadiness?.ready&&window.skyFeats&&document.querySelector('#featBook'))
 }
 async function end(clear){
  return p.evaluate(clear=>{
   const g=__game,r=g.debug.renderer
   r.render=r.clear=()=>{};g.S.sendLog=false
   document.getElementById('bStart').click()
   if(g.mode!=='play')g.startGame()
   if(clear){
    g.P.life=1;g.P.invuln=1e9;g.GAME.t=g.RUN_LEN-.05;g.S.autoFire=false
   }else{
    skyFeats.move('shock',{hits:2})
    g.endGame('caught')
   }
   for(let i=0;i<400&&g.mode!=='over';i++)g.frameOnce(1/60)
   return {last:skyFeats.last,mode:g.mode,known:skyFeats.known}
  },clear)
 }
 const snap=async name=>{if(process.env.FEATS_SHOTS)await p.screenshot({path:path.join(process.env.FEATS_SHOTS,name+'.png')})}
 await load('index.html?lang=ja')
 assert.equal(await p.locator('#featBook').isVisible(),false)
 const first=await end(true)
 console.log('clear',first)
 assert.equal(first.mode,'over')
 assert.deepEqual(first.known,['silent','dawn'])
 await p.waitForTimeout(4000)
 await snap('result');assert.equal(await p.locator("#featResult").evaluate(n=>n.getBoundingClientRect().bottom<=document.querySelector("#unityResultContent").getBoundingClientRect().top),true)
 await p.locator('#featResult').tap({timeout:10000})
 assert.equal(await p.locator('#featRows li').count(),17)
 assert.equal(await p.locator('#featCount').innerText(),'1 / 16')
 await snap('list')
 await p.locator('#featDialog nav button').last().tap()
 assert.equal(await p.locator('#featRows li').count(),2)
 await p.keyboard.press('Escape')
 assert.equal(await p.locator('#featDialog').isVisible(),false)
 await p.evaluate(()=>{const btn=document.querySelector('#unityMenu');btn.disabled=false;btn.click()})
 await p.waitForSelector('#featBook',{timeout:10000})
 await snap('home')
 await p.locator('#featBook').tap({timeout:10000})
 await p.locator('#featDialog nav button').nth(1).tap()
 assert.equal(await p.locator('#featRows li').count(),15)
 await p.locator('#featDialog .featHead button').tap()
 await load('temple.html?lang=en')
 const second=await end(false)
 console.log('temple',second)
 assert.deepEqual(second.known,['silent','dawn'])
 assert.deepEqual(second.last.fresh,[])
 await p.waitForTimeout(1500)
 await snap('hint')
 assert.match(await p.locator('#featResult').innerText(),/three/)
 await p.locator('#featResult').tap({timeout:10000})
 await p.waitForTimeout(200)
 assert.doesNotMatch(await p.locator('#featDialog').innerText(),/[ぁ-んァ-ヶ一-龥]/)
 await load('index.html?lang=ja&sp=10')
 const excluded=await end(false)
 assert.equal(excluded.last,null)
 assert.deepEqual(excluded.known,first.known)
 assert.deepEqual(errors,[])
 console.log('feats browser ok')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
