// 管理画面の「全プレイ」タブ：一覧 → 「再生」→ iframe のゲームが同じ配信元の親から記録を受けて再生画面を開く。
// Worker は本物の形でモック（本番トークンは使わない）。旧い軌跡の記録で通す（検証が要らない形）。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const WORKER='https://gunrun-runs.jirisuke0121.workers.dev',TOKEN='test-token',PORT=8836;
const row=(id,map,over={})=>({id,receivedAt:Date.parse('2026-12-12T12:00:00Z'),player:'p'.repeat(8)+id,name:'N'+id,map,difficulty:'extreme',reason:'time',t:120,score:3000,source:'github',device:'ios',country:'JP',region:'Kanagawa',ranked:true,input:'touch',lives:2,kills:5,shots:50,hits:30,topSpeed:14.2,replayKind:'trail',...over});
const samples=[[0,0,5,0,0,0,0,3,0],[1,2,5,0,0,0,0,3,0],[2,4,5,0,0,0,0,3,0]];
// 12/20: 目印の確認用。4 秒で噛まれて（ライフ 3→2）、8 秒で奈落（-22 m）へ落ちて戻る（2→1）
const recorded=[];for(let i=0;i<=200;i++){const t=i*.05,fall=t>7&&t<8;recorded.push([+t.toFixed(2),t*.5,fall?-21:8,0,0,0,fall?1:0,t<4?3:t<8?2:1,t===8?1:0]);}
(async()=>{let browser,server;try{
 const base=`http://127.0.0.1:${PORT}/`;server=spawn('python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{stdio:'ignore'});
 for(let i=0;i<100;i++){if(await fetch(base).then(r=>r.ok,()=>false))break;await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
 const page=await (await browser.newContext({viewport:{width:1280,height:800}})).newPage(),errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(WORKER+'/**',route=>{
  const url=new URL(route.request().url()),json=b=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(b)});
  calls.push(url.pathname+url.search);
  if(route.request().method()==='OPTIONS')return json({});
  if(url.pathname==='/admin/records')return json({records:[row('aa','temple'),row('bb','old-town',{region:null,country:'US',replayKind:'full',ranked:false}),row('cc','old-town',{replayKind:'none'})],nextCursor:null});
  if(url.pathname==='/admin/replay')return json({ghost:url.searchParams.get('id')==='aa'?{v:1,map:'temple',mapVersion:null,source:'legacy-trail',samples}:{v:1,map:'old-town',mapVersion:'old-town-beams-20261025',samples:recorded},name:'Nテスト',tag:'プレイヤー',score:3000,playedAt:'2026-12-12T12:00:00Z'});
  return json({ok:true});
 });
 await page.goto(base+'tools/admin/index.html');await page.evaluate(()=>localStorage.setItem('sky.lang','en'));// ふだん英語で遊ぶ人
 await page.reload();await page.waitForFunction(()=>window.__adminReady);
 await page.fill('#token',TOKEN);await page.click('[data-tab="plays"]');await page.click('#rLoad');
 await page.waitForSelector('#rRows tr td');
 const text=await page.textContent('#rRows');
 assert.match(text,/暁鐘の寺/);assert.match(text,/超ベリーハード/);assert.match(text,/Kanagawa|神奈川/);assert.match(text,/US/);
 assert.equal(await page.locator('#rRows button[data-play]').count(),2,'replay button only where a replay exists');
 await page.click('#rRows button[data-play="aa"]');
 const frame=page.frameLocator('#replayFrame');
 await frame.locator('#replayNote').waitFor({state:'attached',timeout:60000});
 await page.waitForFunction(()=>{const f=document.getElementById('replayFrame').contentDocument;const t=f?.getElementById('replayTitle')?.textContent||'';return /3000点/.test(t)},null,{timeout:60000});
 // 12/20: 題は管理画面の行（名前・マップ・難易度）＋点、日本語に固定（保存値の英語は変えない）、閉じるボタンは再生画面の 1 つだけ
 assert.equal(await page.locator('#replayFrame').getAttribute('src'),'../../temple.html?ownerReplay=1');
 const inner=()=>page.frames().find(f=>/ownerReplay/.test(f.url()));
 const ui=await inner().evaluate(()=>({title:replayTitle.textContent,close:replayClose.textContent,lang:window.skyI18n.lang,stored:localStorage.getItem('sky.lang')}));
 assert.equal(ui.title,'Naa · 暁鐘の寺 · 超ベリーハード · 3000点');assert.equal(ui.close,'閉じる');assert.equal(ui.lang,'ja');assert.equal(ui.stored,'en');
 assert.equal(await page.locator('#replayShut').isHidden(),true,'admin backup close stays hidden while the game answers');
 await inner().evaluate(()=>replayClose.click());
 await page.waitForFunction(()=>document.getElementById('replayBox').hidden,null,{timeout:10000});
 // 録った記録：噛まれた・落下の目印と、次の出来事（2 秒前から）
 await page.click('#rRows button[data-play="bb"]');
 await page.waitForFunction(()=>(document.getElementById('replayFrame').contentDocument?.getElementById('replayMarks')?.children.length||0)>0,null,{timeout:60000});
 const marks=await inner().evaluate(()=>[...replayMarks.children].map(b=>b.className));
 assert.deepEqual(marks,['mk-bite','mk-fall']);
 const jumps=await inner().evaluate(()=>{replayToggle.click();replayNext.click();const a=+skyReplay.active.time.toFixed(2);replayNext.click();const b=+skyReplay.active.time.toFixed(2);replayView.value='top';replayView.dispatchEvent(new Event('change'));return [a,b,replayView.value]});
 assert.deepEqual(jumps,[2,6,'top']);
 assert.ok(calls.some(c=>c.startsWith('/admin/replay?id=aa')));
 assert.equal(await page.locator('#replayFrame').getAttribute('src'),'../../index.html?ownerReplay=1','old-town opens index.html');
 console.log('admin replay ok');
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server?.kill()}})().catch(e=>{console.error(e);process.exit(1)});
