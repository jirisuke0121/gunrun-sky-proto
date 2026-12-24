const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const { DatabaseSync } = require('node:sqlite');

function quality(saved, blocked = false, touch = false) {
  const values = new Map(saved ? [['gunrun-render-quality-v1', saved]] : []);
  const context = { document: { body: { dataset: {} }, getElementById() { return null; }, dispatchEvent() {} },
    devicePixelRatio: 2, localStorage: { getItem(k) { if (blocked) throw Error('blocked'); return values.get(k); },
      setItem(k,v) { if (blocked) throw Error('quota'); values.set(k,v); } }, CustomEvent: class {},
    matchMedia: q => ({ matches: touch ? q === '(pointer: coarse)' : q !== '(pointer: coarse)' }) };
  context.window = context;
  vm.runInNewContext(fs.readFileSync('render-quality.js','utf8'), context);
  return context.skyRenderQuality;
}

test('high-quality default, saved manual choices, fixed active resolution and next-round application', () => {
  const q = quality(); assert.equal(q.mode, 'high'); assert.equal(q.pixelRatio(.75,2), 1.5);
  q.beginRound(); const actual = q.pixelRatio(); q.select('performance');
  assert.equal(q.pixelRatio(.5,1), actual, 'manual choice and resize cannot change active round');
  q.finishRound(); q.beginRound(); assert.equal(q.pixelRatio(1,2),.75);
  for (const saved of ['performance','balanced','high','minimum']) assert.equal(quality(saved).mode,saved);
  for (const [mode, ratio] of [['balanced',1],['performance',.75],['minimum',.5]]) {
    const fixed=quality(mode); assert.equal(fixed.pixelRatio(.5,1),ratio); assert.equal(fixed.pixelRatio(1.5,2),ratio);
  }
  assert.equal(quality('invalid').mode,'high');
  const unavailable = quality(null,true); unavailable.select('performance'); unavailable.beginRound();
  assert.equal(unavailable.pixelRatio(),.75,'storage failure must retain session selection');
});

test('touch-first devices default to high detail without shadows; saved choices win; desktop stays high', () => {
  const phone = quality(null, false, true);
  assert.equal(phone.mode, 'phone'); assert.equal(phone.deviceDefault, 'phone');
  assert.equal(phone.pixelRatio(.75, 2), 1.5, 'same resolution as high');
  assert.equal(phone.presets.phone.shadows, false); assert.equal(phone.snapshot().shadows, false);
  assert.equal(quality('high', false, true).mode, 'high', 'a saved choice is kept on phones');
  assert.equal(quality(null, false, false).mode, 'high');
  assert.equal(quality('phone').mode, 'phone');
});

test('frame counters exclude pauses and distinguish actual slow frames from skipped callbacks', async () => {
  const { createFrameMetrics } = await import('../foundation-metrics.js');
  const { createAutoResolutionMonitor } = await import('../auto-resolution-monitor.js');
  const p = createFrameMetrics(); p.sample(0,true); for(let i=1;i<=60;i++)p.sample(i*1000/60,true);
  p.sample(99999,false); p.sample(100000,true); for(let i=1;i<=60;i++)p.sample(100000+i*1000/60,true);
  const sample = p.snapshot(); assert.equal(sample.frameCount,120); assert.equal(sample.averageFps,60); assert.equal(sample.below30Count,0);
  assert.equal(createFrameMetrics().snapshot(),null);
  for(const fps of [40,60]) {
    const m=createAutoResolutionMonitor(); for(let i=0;i<=120*20;i++)m.sample(i*1000/120,true,i%(120/fps)===0);
    assert.equal(m.shouldReduce,fps===40); assert.equal(m.evaluated,true);
  }
  const interrupted=createAutoResolutionMonitor();for(let i=0;i<8*40;i++)interrupted.sample(i*25,true,true);
  interrupted.sample(8000,false,false);for(let i=0;i<10*40;i++)interrupted.sample(9000+i*25,true,true);
  assert.equal(interrupted.shouldReduce,false);
});

test('telemetry API validates, deduplicates, filters, preserves missing FPS and protects admin summaries', async () => {
  const { default: worker } = await import('../server/worker.js');
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync('server/schema.sql','utf8')); sqlite.exec(fs.readFileSync('server/telemetry-schema.sql','utf8'));
  const DB = { prepare(query) { let values=[]; return { query, bind(...a){values=a;return this},
    async first(){return sqlite.prepare(query).get(...values)||null}, async all(){return{results:sqlite.prepare(query).all(...values)}},
    async run(){return sqlite.prepare(query).run(...values)} }; } };
 DB.batch=async statements=>{sqlite.exec('BEGIN');try{const results=[];for(const statement of statements)results.push(await (/^\s*(SELECT|WITH)\b/i.test(statement.query)?statement.all():statement.run()));sqlite.exec('COMMIT');return results}catch(error){sqlite.exec('ROLLBACK');throw error}};
  const env = { DB, ADMIN_TOKEN: 'local-fixture-only', ALLOWED_ORIGINS: 'https://fixture.invalid' };
  const request = (path,options={}) => worker.fetch(new Request('https://fixture.invalid'+path,options),env,{});
  const admin = path => request('/admin/overview'+path,{headers:{Authorization:'Bearer local-fixture-only'}});
  const session=crypto.randomUUID(), run=crypto.randomUUID();
  const event=(name,extra={})=>({v:1,id:crypto.randomUUID(),session,event:name,build:'fixture-v1',map:'old-town',source:'github',device:'desktop',difficulty:'normal',...extra});
  const post = data => request('/telemetry',{method:'POST',body:JSON.stringify(data)});
  assert.equal((await request('/admin/overview')).status,401);
  assert.equal((await request('/admin/overview',{headers:{Authorization:'Bearer wrong'}})).status,401);
  assert.equal((await request('/admin/overview',{headers:{'oai-authenticated-user-id':'forged','oai-authenticated-user-email':'forged@example.invalid'}})).status,401,'public Worker never trusts Sites identity headers');
  env.OWNER_OVERVIEW_TOKEN = 'local-overview-fixture-only-0123456789';
  const overviewHeaders = {Authorization: 'Bearer ' + env.OWNER_OVERVIEW_TOKEN};
  assert.equal((await request('/admin/overview',{headers:overviewHeaders})).status,200);
  assert.equal((await request('/runs',{headers:overviewHeaders})).status,401,'overview credential cannot read raw runs');
  assert.equal((await request('/runs/fixture',{headers:overviewHeaders})).status,401,'overview credential cannot read individual runs');
  assert.equal((await request('/admin/overview',{headers:{Authorization:overviewHeaders.Authorization.replace(/.$/,'x')}})).status,401);
  env.OWNER_OVERVIEW_TOKEN = 'short';
  assert.equal((await request('/admin/overview',{headers:{Authorization:'Bearer short'}})).status,401);
  delete env.OWNER_OVERVIEW_TOKEN;
  assert.equal((await (await admin('')).json()).summary.sessions,0);   // 12/22：同じ条件は 5 分ためる（fresh=1 で数え直す）
  const boot=event('boot');assert.equal((await post(boot)).status,200);await post(boot);
  for(const name of ['home','start','retry'])assert.equal((await post(event(name,{run}))).status,200);
  const performance={frameCount:600,durationMs:10000,averageFps:60,below30Count:5,maxFrameMs:40,quality:'high',ratio:1.5,nativeRatio:2,width:1200,height:600,viewportWidth:800,viewportHeight:400};
  assert.equal((await post(event('finish',{run,reason:'time',performance}))).status,200);
  await post(event('finish',{run:crypto.randomUUID(),reason:'quit',performance:null}));
  await post(event('finish',{session:crypto.randomUUID(),run:crypto.randomUUID(),map:'rock-canyon',device:'android',reason:'quit',performance:{...performance,averageFps:30,durationMs:20000}}));
  await post(event('error',{error:'javascript',stack:'private text must be dropped'}));
  // 12/21：入門の到達段階とエラーの短い内容（reason の列。表の形は変えない）
  const learner = crypto.randomUUID();
  assert.equal((await post(event('learn',{session:learner,map:'rock-canyon',reason:'parry'}))).status,200);
  assert.equal((await post(event('learn',{session:learner,map:'rock-canyon',reason:'complete.go'}))).status,200);
  assert.equal((await post(event('learn',{session:crypto.randomUUID(),map:'rock-canyon',reason:'run-m1-j0-dx'}))).status,200);
  for (const bad of [{map:'old-town',reason:'parry'},{map:'rock-canyon'},{map:'rock-canyon',reason:'<b>'},{map:'rock-canyon',reason:'x'.repeat(40)}]) assert.equal((await post(event('learn',bad))).status,400);
  assert.equal((await post(event('error',{map:'temple',error:'promise',detail:'TypeError: x @/a.js:1'}))).status,200);
  assert.equal((await post(event('error',{error:'promise',detail:'x'.repeat(121)}))).status,400);
  assert.equal((await post(event('finish',{run,reason:'time',performance:{...performance,averageFps:999}}))).status,400);
  assert.equal((await post(event('start',{run,difficulty:'intro'}))).status,400,'intro is never sent');
  assert.equal((await request('/telemetry',{method:'POST',headers:{Origin:'https://wrong.invalid'},body:JSON.stringify(boot)})).status,403);
  assert.equal((await request('/telemetry',{method:'POST',body:'x'.repeat(17000)})).status,413);
  assert.equal((await (await admin('')).json()).summary.sessions,0,'the same query is reused for five minutes');
  const overview = await (await admin('?fresh=1')).json();
  assert.equal(overview.summary.boots,1);assert.equal(overview.summary.starts,1);assert.equal(overview.summary.finishes,1);
  assert.equal(overview.performance.length,2);assert.equal(overview.performance.reduce((n,r)=>n+r.samples,0),2,'missing FPS is not a zero-valued sample');
  assert.deepEqual(overview.learn.map(r=>[r.stage,r.sessions]).sort(),[['complete.go',1],['parry',1],['run-m1-j0-dx',1]]);
  assert.equal(overview.errors.find(r=>r.map==='temple').detail,'TypeError: x @/a.js:1');
  assert.equal(overview.errors.find(r=>r.map==='old-town').detail,null);
  assert.equal(overview.errors[0].count,1);assert.ok(!JSON.stringify(overview).includes(session));assert.ok(!JSON.stringify(overview).includes('private text'));
  const filtered = await (await admin('?map=rock-canyon&device=android')).json();assert.equal(filtered.performance.length,1);assert.equal(filtered.performance[0].averageFps,30);
  assert.equal((await (await admin('?quality=high')).json()).summary.starts,0,'quality filter explicitly targets measured finish events');
  assert.equal((await admin('?quality=invalid')).status,400);
  sqlite.close();
});

test('both maps connect the same runtime hooks without removing canyon practice guards', () => {
  for(const file of ['index.html']) {
    const s=fs.readFileSync(file,'utf8');
    for(const term of ['foundation-runtime.js','skyFoundation?.beginRound(Z.runId)','skyFoundation?.finishRound(n)','skyFoundation?.frame(n,ie===','skyFoundation?.attach(window.__skyInternals','performance:recordSafe(()=>window.skyFoundation?.performance())']) assert.ok(s.includes(term),`${file}: ${term}`);
  }
  assert.ok(fs.readFileSync('canyon.html','utf8').includes('function UM(){if(window.skyPracticeMode){Z.on=false;Z.sealed=true;return;}'));
});

test('home-only quality guidance respects consent, decline and manual changes', async () => {
  const { randomUUID } = await import('../random-uuid.js');
  const { createFrameMetrics } = await import('../foundation-metrics.js');
  const { createAutoResolutionMonitor } = await import('../auto-resolution-monitor.js');
  const { collectEnvironment } = await import('../environment-profile.js');
  function runtime({practice=false,optOut=false,developer=false}={}) {
    const values=new Map(optOut?[['gunrun-sky-proto-v1','{"sendLog":false}']]:[]),posts=[],dialogs=[];
    const q={mode:'high',revision:0,beginRound(){},finishRound(){},select(mode){this.mode=mode;this.revision++},
      snapshot(){return{mode:this.mode,pixelRatio:1.5,nativePixelRatio:2,buffer:[1200,600]}}};
    const makeDialog=()=>{const actions={};return{style:{},setAttribute(){},querySelectorAll(){return[]},
      querySelector(id){return{addEventListener(type,fn){actions[id]=fn}}},addEventListener(type,fn){actions[type]=fn},
      showModal(){this.open=true},close(){this.open=false},remove(){},actions};};
    const context={createFrameMetrics,createAutoResolutionMonitor,collectEnvironment,randomUUID,crypto,
      location:{hostname:'jirisuke0121.github.io',pathname:'/index.html',search:''},navigator:{userAgent:'Desktop fixture',maxTouchPoints:0},URL,URLSearchParams,innerWidth:800,innerHeight:400,
      localStorage:{getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)},
      document:{hidden:false,hasFocus:()=>true,referrer:'',addEventListener(){},exitPointerLock(){},getElementById(){return{focus(){}}},
        createElement(){return makeDialog()},body:{append(dialog){dialogs.push(dialog)}}},
      matchMedia:()=>({matches:false}),fetch:async(url,options)=>{posts.push(JSON.parse(options.body));return Response.json({ok:true})},
      skyDevMode:developer,skyPracticeMode:practice,skyChallenge:{id:'normal'},skyRenderQuality:q,addEventListener(){}};
    context.window=context;
    vm.runInNewContext(fs.readFileSync('foundation-runtime.js','utf8').replace(/^import .*\n/gm,''),context);
    const api=context.skyFoundation;api.attach({U:{sendLog:!optOut},z:{challenge:{id:'normal'}}},
      {debug:{renderer:{domElement:{clientWidth:800,clientHeight:400}}}});
    const feed=fps=>{api.beginRound(crypto.randomUUID());for(let i=0;i<=fps*20;i++)api.frame(i*1000/fps,true);};
    return{api,q,posts,dialogs,values,feed};
  }
  const slow=runtime();slow.feed(40);slow.api.finishRound('caught');
  assert.equal(slow.dialogs.length,0);assert.equal(slow.q.mode,'high');slow.api.modeChanged('over');assert.equal(slow.dialogs.length,0);
  slow.api.modeChanged('menu');assert.equal(slow.dialogs.length,1);slow.dialogs[0].actions['#qualityKeep']();
  assert.equal(slow.q.mode,'high');assert.equal(slow.values.get('gunrun-quality-check-v1'),'done');
  slow.feed(40);slow.api.finishRound('time');slow.api.modeChanged('menu');assert.equal(slow.dialogs.length,1,'decline is remembered');
  const accept=runtime();accept.feed(40);accept.api.finishRound('time');accept.api.modeChanged('menu');accept.dialogs[0].actions['#qualityAccept']();assert.equal(accept.q.mode,'performance');
  const manual=runtime();manual.feed(40);manual.q.select('balanced');manual.api.finishRound('time');manual.api.modeChanged('menu');assert.equal(manual.dialogs.length,0);
  const fast=runtime();fast.feed(60);fast.api.finishRound('time');fast.api.modeChanged('menu');assert.equal(fast.dialogs.length,0);assert.equal(fast.values.get('gunrun-quality-check-v1'),'done');
  const off=runtime({optOut:true});off.feed(60);off.api.finishRound('time');assert.equal(off.posts.length,0);
  const practice=runtime({practice:true});practice.feed(40);practice.api.finishRound('time');practice.api.modeChanged('menu');assert.equal(practice.dialogs.length,0);assert.equal(practice.posts.length,0);
  const developer=runtime({developer:true});developer.feed(40);developer.api.finishRound('time');developer.api.modeChanged('menu');assert.equal(developer.dialogs.length,0);assert.equal(developer.posts.length,0,'developer tuning never contaminates public metrics');
  assert.equal(accept.posts.filter(p=>p.event==='finish').length,1);
});

test('beginner course sends only how far it got; errors carry a short cleaned detail', () => {
  const run = ({ search = '?learn=1', path = '/canyon.html', optOut = false, webdriver = false } = {}) => {
    const posts = [], on = {}, docOn = {};
    const context = { createFrameMetrics() {}, createAutoResolutionMonitor() {}, collectEnvironment: () => ({}), randomUUID: () => crypto.randomUUID(), crypto,
      location: { hostname: 'jirisuke0121.github.io', host: 'jirisuke0121.github.io', href: 'https://jirisuke0121.github.io' + path + search, pathname: path, search },
      navigator: { userAgent: 'fixture', maxTouchPoints: 0, webdriver }, URL, URLSearchParams,
      localStorage: { getItem: k => k === 'gunrun-sky-proto-v1' && optOut ? '{"sendLog":false}' : null, setItem() {} },
      document: { hidden: false, referrer: '', body: { dataset: {} }, addEventListener: (t, f) => { docOn[t] = f; } },
      fetch: async (u, o) => { posts.push(JSON.parse(o.body)); return Response.json({}); }, skyPracticeMode: path === '/canyon.html', skyGuidedMode: path === '/canyon.html', addEventListener: (t, f) => { on[t] = f; } };
    context.window = context; vm.runInNewContext(fs.readFileSync('foundation-runtime.js', 'utf8').replace(/^import .*\n/gm, ''), context);
    return { posts, on, docOn, context, api: context.skyFoundation };
  };
  const a = run(); a.api.attach({ U: { sendLog: false }, z: {} }, {});
  a.context.document.body.dataset.learnStage = 'parry'; a.context.document.hidden = true; a.docOn.visibilitychange(); a.docOn.visibilitychange();
  a.context.document.body.dataset.learnStage = 'complete'; a.api.learn('go'); a.on.pagehide();
  assert.deepEqual(a.posts.map(p => p.event + (p.reason ? ':' + p.reason : '')), ['boot', 'home', 'learn:parry', 'learn:complete.go']);
  for (const o of [{ optOut: true }, { webdriver: true }, { search: '?practice=1' }]) { const b = run(o); b.on.pagehide(); assert.equal(b.posts.length, 0, JSON.stringify(o)); }
  // 12/24：入門を挟まない直行でも、初回カード・最初の本番のどこで離れたかを learn で送る（同じ段は 1 回だけ）
  const c = run({ search: '', path: '/index.html' }), button = { disabled: true }; c.context.document.getElementById = id => id === 'onbStart' ? button : null;
  c.context.document.hidden = true; c.docOn.visibilitychange(); button.disabled = false; c.on.pagehide(); c.docOn.visibilitychange();
  c.context.document.getElementById = () => null; c.context.skyEntry = { coach: { stage: 'm1-jx-dx' } }; c.on.pagehide(); c.api.entry('run-m1-j1-d0');
  assert.deepEqual(c.posts.filter(p => p.event === 'learn').map(p => p.map + ':' + p.reason), ['card-loading', 'card-ready', 'run-m1-jx-dx', 'run-m1-j1-d0'].map(s => 'rock-canyon:' + s));
  const h = run({ search: '', path: '/index.html' }); h.on.pagehide(); assert.equal(h.posts.filter(p => p.event === 'learn').length, 0, '2 回め以降の人は送らない');
  const e = run({ search: '', path: '/index.html' }); e.on.error({ target: vm.runInContext('window', e.context), message: 'Bad token at https://x.test/a/b.js?key=secret 1234567890', filename: 'https://cdn.y8.com/s/y8.min.js?u=1', lineno: 3 });
  assert.equal(e.posts.at(-1).detail, 'Bad token at x.test/b.js # @cdn.y8.com/y8.min.js:3');
  e.on.unhandledrejection({ reason: new TypeError('no') }); assert.equal(e.posts.at(-1).detail, 'TypeError: no');
  // 12/23: once WebGL could not be created, only that first error is sent, not the ones it drags along.
  const g = run({ search: '', path: '/index.html' }), win = vm.runInContext('window', g.context); g.context.skyNoWebGL = true;
  for (const message of ['Uncaught Error: Error creating WebGL context.', 'Uncaught TypeError: x', 'Uncaught TypeError: y']) g.on.error({ target: win, message, filename: '', lineno: 1 });
  const sent = g.posts.filter(p => p.event === 'error'); assert.equal(sent.length, 1); assert.match(sent[0].detail, /creating WebGL context/);
});

test('integrated GPUs start lighter, a slow run steps down once per run, a manual choice is never touched', () => {
  const make = ({ gpu = 'NVIDIA GeForce GTX 1660', saved = {}, touch = false, ua = 'Windows', webdriver = false, size = [1920, 1080], dpr = 1, points = 0 } = {}) => {
    const values = new Map(Object.entries(saved)), renderer = { ratio: 0, shadowMap: { enabled: true }, domElement: { width: 1, height: 1 }, getPixelRatio() { return this.ratio; }, setPixelRatio(v) { this.ratio = v; },
      getContext: () => ({ RENDERER: 1, getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }), getParameter: () => gpu }) };
    const context = { document: { body: { dataset: {} }, head: { append() {} }, createElement: () => ({}), getElementById: () => null, dispatchEvent() {} }, devicePixelRatio: dpr, innerWidth: size[0], innerHeight: size[1],
      navigator: { userAgent: ua, webdriver, maxTouchPoints: points }, location: { search: '' }, URLSearchParams, CustomEvent: class {}, matchMedia: q => ({ matches: q === '(pointer: coarse)' ? touch : true }),
      localStorage: { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) } };
    context.window = context; vm.runInNewContext(fs.readFileSync('render-quality.js', 'utf8'), context);
    context.skyRenderQuality.attach({ U: { renderScale: 1 }, ue: { traverse() {} }, fo: { traverse() {} } }, { debug: { renderer } });
    return { q: context.skyRenderQuality, values, renderer };
  };
  for (const [gpu, want] of [['ANGLE (Intel, Intel(R) HD Graphics 620 (0x00005916) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'performance'], ['Intel(R) HD Graphics 400, or similar', 'performance'], ['Intel(R) HD Graphics, or similar', 'light'],
    ['ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11)', 'light'], ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11)', 'light'], ['ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics (0x000015D8))', 'light'],
    ['ANGLE (AMD, AMD Radeon(TM) R5 Graphics (0x00001315))', 'performance'], ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638))', 'high'], ['ANGLE (AMD, AMD Radeon RX 6600 (0x000073FF))', 'high'],
    ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1650)', 'high'], ['Apple GPU', 'high'], ['ANGLE (Intel, Intel(R) Arc(TM) A750 Graphics)', 'high'], ['Brave', 'high']]) assert.equal(make({ gpu }).q.mode, want, gpu);
  const uhd = make({ gpu: 'Intel(R) UHD Graphics 630' });
  assert.equal(uhd.renderer.shadowMap.enabled, false); assert.ok(Math.abs(uhd.q.pixelRatio() - 2 / 3) < 1e-9, 'full HD is drawn at 1280x720');
  assert.equal(make({ gpu: 'Intel(R) UHD Graphics 630', size: [1205, 678] }).q.pixelRatio(), 1, 'a small window keeps its own pixels');
  const amd = make({ gpu: 'AMD Radeon(TM) Graphics' }); amd.q.beginRound(); assert.equal(amd.q.lower(), true); assert.equal(amd.renderer.shadowMap.enabled, true, 'never inside a run');
  amd.q.finishRound(); amd.q.beginRound(); assert.equal(amd.renderer.shadowMap.enabled, false); assert.equal(amd.values.get('gunrun-render-auto-v1'), 'light'); assert.equal(amd.values.has('gunrun-render-quality-v1'), false);
  assert.equal(amd.q.lower(), true); assert.equal(amd.q.mode, 'performance'); assert.ok(Math.abs(make({ gpu: 'Intel(R) HD Graphics 520' }).q.pixelRatio() - .5) < 1e-9 && make({ saved: { 'gunrun-render-quality-v1': 'performance' } }).q.pixelRatio() === .75, 'each step draws fewer pixels; a chosen 0.75x stays 0.75x'); assert.equal(amd.q.lower(), false, 'the floor');
  assert.equal(make({ saved: { 'gunrun-render-auto-v1': 'light' } }).q.mode, 'light', 'remembered');
  const own = make({ gpu: 'Intel(R) HD Graphics 520', saved: { 'gunrun-render-quality-v1': 'high' } }); assert.equal(own.q.mode, 'high'); assert.equal(own.q.lower(), false); assert.equal(own.q.automatic, false);
  const picked = make({ gpu: 'Intel(R) HD Graphics 520' }); picked.q.select('high'); assert.equal(picked.q.lower(), false);
  const pen = make({ gpu: 'Adreno (TM) 740', touch: true, ua: 'Linux; Android 14; SM-S928B', dpr: 3, size: [682, 320] }); assert.equal(pen.q.mode, 'phone', 'a pen phone gets no shadows'); assert.equal(pen.q.lower(), true); assert.equal(pen.q.pixelRatio(), 1); assert.equal(pen.q.lower(), false);
  const iphone = make({ touch: true, ua: 'iPhone', dpr: 3 }); assert.equal(iphone.q.mode, 'phone'); assert.equal(iphone.q.automatic, false); assert.equal(iphone.q.lower(), false);
  assert.equal(make({ gpu: 'Intel(R) HD Graphics 520', webdriver: true }).q.mode, 'high', 'the benches keep the full picture');
  // 12/23: an iPad starts at 1.0x without shadows, also when iPadOS says Macintosh and a trackpad makes the pointer fine.
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
  for (const o of [{ ua: 'iPad', touch: true }, { ua: mac, touch: true, points: 5 }, { ua: mac, touch: false, points: 5 }]) {
    const pad = make({ gpu: 'Apple GPU', dpr: 2, size: [1180, 820], ...o }); assert.equal(pad.q.mode, 'light', JSON.stringify(o)); assert.equal(pad.q.deviceDefault, 'light');
    assert.equal(pad.q.pixelRatio(), 1); assert.equal(pad.renderer.shadowMap.enabled, false); assert.equal(pad.q.lower(), false, 'no further step');
  }
  assert.equal(make({ gpu: 'Apple GPU', ua: 'iPad', touch: true, dpr: 2, saved: { 'gunrun-render-quality-v1': 'high' } }).q.mode, 'high', 'a chosen quality stays on an iPad');
  assert.equal(make({ gpu: 'Apple M1', ua: mac }).q.mode, 'high', 'a Mac is not an iPad');
  // 12/24 (docs/DEVICE_FPS_2026-12-24.md): the step that only takes pixels away is for runs that waited for the GPU, not for ones busy with their own work.
  const waits = { iv: 40, cpu: 18 }, busy = { iv: 40, cpu: 34 };
  const cpuPc = make({ gpu: 'Intel(R) UHD Graphics 630' }); assert.equal(cpuPc.q.lower(busy), false); assert.equal(cpuPc.q.mode, 'light'); assert.equal(cpuPc.q.lower(waits), true); assert.equal(cpuPc.q.mode, 'performance');
  assert.equal(make({ gpu: 'AMD Radeon(TM) Graphics' }).q.lower(busy), true, 'dropping shadows helps a busy CPU too');
  const droid = make({ gpu: 'Mali-G52', touch: true, ua: 'Linux; Android 13', dpr: 2.6, size: [852, 393] }); assert.equal(droid.q.lower(busy), true); assert.equal(droid.q.pixelRatio(), 1); assert.equal(droid.q.lower(busy), false); assert.equal(droid.q.lower(waits), true); assert.equal(droid.q.pixelRatio(), .75);
  // 12/24: what was measured on the home screen before the first run (quality-probe.js): lowers only, a pixel budget that holds at any window size, remembered for two weeks, never over a chosen quality.
  const area = 852 * 393, phone = make({ gpu: 'Adreno', touch: true, ua: 'Linux; Android 13', dpr: 2, size: [852, 393] }); assert.equal(phone.q.probeWanted, true); assert.equal(phone.q.pixelRatio(), 2);
  assert.equal(phone.q.tune({ mode: 'phone', pixels: area * 1.44 }), true); assert.ok(Math.abs(phone.q.pixelRatio() - 1.2) < 1e-3); assert.ok(Math.abs(phone.renderer.ratio - 1.2) < 1e-3, 'applied at once on the home screen'); assert.equal(phone.q.probeWanted, false);
  const again = make({ gpu: 'Adreno', touch: true, ua: 'Linux; Android 13', dpr: 2, size: [852, 393], saved: Object.fromEntries(phone.values) }); assert.ok(Math.abs(again.q.pixelRatio() - 1.2) < 1e-3, 'remembered'); assert.equal(again.q.probeWanted, false); assert.equal(again.q.lower(waits), true); assert.equal(again.q.pixelRatio(), 1);
  const old = { 'gunrun-render-probe-v1': JSON.stringify({ v: 1, at: Date.now() - 15 * 864e5, mode: 'light', pixels: 9e5 }) }; assert.equal(make({ saved: old }).q.probeWanted, true, 'measured again after two weeks'); assert.equal(make({ saved: old }).q.mode, 'high');
  for (const bad of ['x', '{}', '{"v":1,"at":' + Date.now() + ',"mode":"nope","pixels":1}', '{"v":1,"at":' + Date.now() + ',"mode":"light"}']) assert.equal(make({ saved: { 'gunrun-render-probe-v1': bad } }).q.mode, 'high', bad);
  const pc = make({ gpu: 'Hidden', size: [631, 355] }); pc.q.tune({ mode: 'light', pixels: 1280 * 600 }); assert.equal(pc.q.mode, 'light'); assert.equal(pc.renderer.shadowMap.enabled, false); assert.equal(pc.q.pixelRatio(), 1, 'a small window keeps its pixels');
  assert.ok(make({ gpu: 'Hidden', size: [1920, 1080], saved: Object.fromEntries(pc.values) }).q.pixelRatio() < .62, 'the same budget in full screen');
  const down = make({ gpu: 'Intel(R) HD Graphics 520' }); down.q.tune({ mode: 'high', pixels: 0 }); assert.equal(down.q.mode, 'performance', 'never raised above the name table');
  const mid = make({ gpu: 'Hidden' }); mid.q.beginRound(); assert.equal(mid.q.tune({ mode: 'light', pixels: 1 }), false, 'never inside a run'); assert.equal(mid.q.probeWanted, false);
  const chose = make({ gpu: 'Hidden', touch: true, ua: 'Linux; Android 13', dpr: 2, size: [852, 393] }); chose.q.tune({ mode: 'phone', pixels: area }); assert.equal(chose.q.pixelRatio(), 1); chose.q.select('phone'); assert.equal(chose.q.pixelRatio(), 2, 'a chosen quality is not capped'); assert.equal(chose.q.tune({ mode: 'light', pixels: 1 }), false);
  const apple = make({ gpu: 'Apple GPU', touch: true, ua: 'iPhone', dpr: 3, size: [844, 390] }); assert.equal(apple.q.probeWanted, true, 'an iPhone is measured too'); apple.q.tune({ mode: 'phone', pixels: 844 * 390 * 1.96 }); assert.ok(Math.abs(apple.q.pixelRatio() - 1.4) < 1e-3); assert.equal(apple.q.lower(waits), false, 'but not stepped down after a run');
  assert.equal(make({ gpu: 'Hidden', webdriver: true }).q.probeWanted, false);
});
