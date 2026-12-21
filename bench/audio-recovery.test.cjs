const assert = require('node:assert/strict');
(async () => {
  const { installAudioRecovery } = await import('../audio-recovery.js');
  class Events {
    listeners = new Map();
    addEventListener(n, f) { if (!this.listeners.has(n)) this.listeners.set(n, new Set()); this.listeners.get(n).add(f); }
    removeEventListener(n, f) { this.listeners.get(n)?.delete(f); }
    emit(type, isTrusted = false, extra = {}) { for (const f of this.listeners.get(type) || []) f({ type, isTrusted, ...extra }); }
  }
  const doc = new Events(), win = new Events(), timers = new Map(); let serial = 0;
  win.setTimeout = f => { timers.set(++serial, f); return serial; };
  win.clearTimeout = n => timers.delete(n);
  const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const later = () => { const fs = [...timers.values()]; timers.clear(); fs.forEach(f => f()); };
  const ctx = new Events(); ctx.state = 'suspended'; let calls = 0;
  const normal = () => { calls++; ctx.state = 'running'; ctx.emit('statechange'); return Promise.resolve(); };
  ctx.resume = normal;
  const game = { U: { volume: .35 }, Ut: { ctx: null, master: { gain: { value: .35 } }, noise: {} } };
  const r = installAudioRecovery(game, win, doc);
  doc.emit('click', true); assert.equal(calls, 0, 'opening the menu does not create an audio context');
  game.Ut.ctx = ctx; r.resume(); await flush(); assert.equal(ctx.state, 'running');
  const graph = { ...game.Ut };
  for (const state of ['suspended', 'interrupted']) {
    for (const trigger of ['visibilitychange', 'pageshow', 'focus', 'pointerdown', 'touchend', 'click', 'keydown']) {
      ctx.state = state; const before = calls;
      (['focus', 'pageshow'].includes(trigger) ? win : doc).emit(trigger, true);
      await flush(); assert.equal(calls, before + 1, state + ' / ' + trigger); assert.equal(ctx.state, 'running');
      later(); await flush(); assert.equal(calls, before + 1, 'no duplicate loops/resumes while running');
    }
  }
  ctx.state = 'interrupted'; doc.hidden = true;
  doc.emit('visibilitychange'); doc.emit('click', true); ctx.emit('statechange'); later();
  const hiddenCalls = calls; assert.equal(ctx.state, 'interrupted');
  doc.hidden = false; doc.emit('visibilitychange'); await flush(); assert.equal(calls, hiddenCalls + 1);
  // A browser can reject recovery or leave its promise pending until activation.
  ctx.state = 'interrupted'; ctx.resume = () => { calls++; return Promise.reject(Error('blocked')); };
  win.emit('focus'); await flush(); assert.equal(r.stats.failures, 1);
  ctx.resume = normal; doc.emit('keydown', true); await flush(); assert.equal(ctx.state, 'running');
  ctx.state = 'suspended'; ctx.resume = () => { calls++; return new Promise(() => {}); };
  win.emit('focus'); const pendingCalls = calls;
  doc.emit('click', false); assert.equal(calls, pendingCalls, 'synthetic input cannot unlock audio');
  ctx.resume = normal; doc.emit('touchend', true); await flush();
  assert.equal(calls, pendingCalls + 1, 'trusted touch retries even when foreground resume never settles');
  assert.equal(ctx.state, 'running');
  for (const volume of [0, .35]) {
    game.U.volume = game.Ut.master.gain.value = volume;
    ctx.state = 'interrupted'; doc.emit('pointerdown', true); await flush();
    assert.equal(game.U.volume, volume); assert.equal(game.Ut.master.gain.value, volume);
    assert.equal(game.Ut.ctx, graph.ctx); assert.equal(game.Ut.noise, graph.noise); assert.equal(game.Ut.master, graph.master);
  }
  ctx.state = 'closed'; const closedCalls = calls; doc.emit('click', true); assert.equal(calls, closedCalls);
  ctx.state = 'interrupted'; ctx.resume = () => { throw Error('sync failure'); }; doc.emit('click', true);
  assert.equal(r.stats.failures, 2);
  r.dispose(); ctx.resume = normal; doc.emit('click', true); win.emit('focus'); later(); assert.equal(ctx.state, 'interrupted');
  // A fresh main document may have no context after leaving the course.
  const doc2=new Events(),win2=new Events();Object.assign(win2,{setTimeout:win.setTimeout,clearTimeout:win.clearTimeout});
  let initialized=0;const fresh={Ut:{ctx:null},modeRef:()=>fresh.mode,mode:'menu',initAudio(){initialized++;this.Ut.ctx=ctx;}};
  const r2=installAudioRecovery(fresh,win2,doc2);ctx.resume=normal;ctx.state='suspended';
  doc2.emit('click',true);assert.equal(initialized,0,'menu input does not create an audio graph');
  fresh.mode='play';doc2.emit('click',false);assert.equal(initialized,0,'synthetic auto-start is not activation');
  doc2.emit('pointerdown',true,{pointerType:'touch'});assert.equal(initialized,0,'a touch pointerdown carries no activation (iOS kept such a context silent)');
  doc2.emit('touchend',true);await flush();assert.equal(initialized,1);assert.equal(ctx.state,'running');
  doc2.emit('click',true);assert.equal(initialized,1,'existing graph is retained');r2.dispose();
  // 12/15: with navigator.userActivation, only an input that is an activation creates the graph and primes it with a
  // silent sample (started inside that input); a page-started run (?go=1) gets its audio on the first real tap.
  const doc3=new Events(),win3=new Events();Object.assign(win3,{setTimeout:win.setTimeout,clearTimeout:win.clearTimeout});
  const ua={isActive:false};win3.navigator={userActivation:ua};let started=0,made=0;
  const ctx3=new Events();ctx3.state='suspended';ctx3.sampleRate=48000;ctx3.destination={};ctx3.resume=()=>{ctx3.state='running';return Promise.resolve();};
  ctx3.createBuffer=()=>({});ctx3.createBufferSource=()=>({connect(){},start(){started++;}});
  const g3={Ut:{ctx:null},modeRef:()=>'play',initAudio(){made++;this.Ut.ctx=ctx3;}};
  const r3=installAudioRecovery(g3,win3,doc3);
  doc3.emit('touchend',true);assert.equal(made,0,'no activation: no graph');
  ua.isActive=true;doc3.emit('touchend',true);await flush();assert.equal(made,1);assert.equal(started,1,'primed inside the tap');assert.equal(ctx3.state,'running');
  doc3.emit('click',true);assert.equal(started,1,'primed once per context');assert.equal(r3.stats.created,'touchend');r3.dispose();
  // 12/21: sound is opened before a page-started run. needsTap: only a phone, with volume, without a context or permission.
  const doc4=new Events(),win4=new Events();let probes=0,probeState='suspended';
  Object.assign(win4,{setTimeout:f=>{queueMicrotask(f);return 1;},clearTimeout(){},navigator:{vendor:'Apple Computer, Inc.'},matchMedia:()=>({matches:true}),
    AudioContext:class{constructor(){probes++;this.state=probeState;}close(){return Promise.resolve();}}});
  const g4={U:{volume:.7},Ut:{ctx:null},modeRef:()=>g4.mode,mode:'menu',initAudio(){this.Ut.ctx=ctx3;}};
  const r4=installAudioRecovery(g4,win4,doc4);
  assert.equal(await r4.autoplay(),false);assert.equal(probes,0,'WebKit is never probed: it does not carry the permission over');assert.equal(r4.needsTap(),true);
  g4.U.volume=0;assert.equal(r4.needsTap(),false,'muted: no tap asked for');g4.U.volume=.7;
  win4.matchMedia=()=>({matches:false});assert.equal(r4.needsTap(),false,'no touch screen: the first key opens it');win4.matchMedia=()=>({matches:true});
  assert.equal(r4.unlock('cover'),true);assert.equal(r4.stats.created,'cover');assert.equal(r4.needsTap(),false);r4.dispose();
  win4.navigator={vendor:'Google Inc.'};
  for(const state of ['suspended','running']){probeState=state;g4.Ut.ctx=null;const r5=installAudioRecovery(g4,win4,doc4);
    assert.equal(await r5.autoplay(),state==='running');assert.equal(r5.open,state==='running');assert.equal(r5.needsTap(),state!=='running');r5.dispose();}
  g4.Ut.ctx=null;g4.mode='pause';const r6=installAudioRecovery(g4,win4,doc4);doc4.emit('click',true);assert.ok(g4.Ut.ctx,'a tap in the pause menu opens the sound');r6.dispose();
  console.log('PASS interrupted/suspended, foreground/input, hidden, rejection/hung promise, preserved graph/volume/mute, cleanup, activation-only creation + priming');
})().catch(e => { console.error(e); process.exitCode = 1; });
