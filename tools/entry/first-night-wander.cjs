// 最初の 1 回（?firstNight=1）を、でたらめな向きへ走る人 9 通りで通す。先へ進めない人・止まった画面で押しても技が出ない回（miss）を見る。node tools/entry/first-night-wander.cjs
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('./browser.cjs');
(async () => {
  const server = await serve(23871), browser = await launch();
  const open = async (query, touch = false) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 960, height: 540 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    await p.goto(server.url + 'index.html?lang=ja' + query); await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; });
    await p.evaluate(() => {
      __game.debug.renderer.render = () => {}; window.__hold = true;   // 描かずに、決まった刻みで進める。止める倍率（skyTimeScale）も本編のループと同じに掛ける
      window.run = (sec, each) => { for (let i = 0; i < sec * 60; i++) { if (each?.(i) === false) return i / 60; const k = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; __game.frameOnce(k / 60); } return sec; };
      window.space = () => dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })) + dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }));
      // 屋上をまわる道（本番では、逃げ道の探しの答え）へ向けて走り、until() が真になるまで進める。each は 1 コマごと。合図の色は描画のコマで決まるので、時々ブラウザに渡す
      const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0;
      window.walk = async (sec, until, each) => { let route = null; for (let i = 0; i < sec * 60; i++) { if (until()) { __game.keys.KeyW = false; return i / 60; } const c = __game.P; let q = null;
        if (skyFirstNight.live) { if (i % 40 === 0 || !route) route = skyEasyHelp.findRoute()?.line || route; q = route?.out.find(o => Math.hypot(o.x - c.pos.x, o.z - c.pos.z) > 2.6); }
        else { if (Math.hypot(W[at][0] - c.pos.x, W[at][1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; q = { x: W[at][0], z: W[at][1] }; }
        if (q && !skyFirstNight.frozen) { const w = Math.atan2(-(q.x - c.pos.x), -(q.z - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); c.yaw += Math.max(-.08, Math.min(.08, d * .15)); } __game.keys.KeyW = true;
        if (skyFirstNight.stage === 'run' && skyFirstNight.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !window.railed) { window.railed = true; space(); }
        each?.(i); run(1 / 60); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } __game.keys.KeyW = false; return -1; };
      window.seen = id => { const e = document.getElementById(id); return !!e && e.checkVisibility(); }; window.words = () => { const e = document.getElementById('firstNightSay'); return e && !e.hidden ? e.textContent : ''; };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const land = p => p.evaluate(() => { run(16, () => !['off', 'air'].includes(skyFirstNight.stage) ? false : undefined); return skyFirstNight.stage; });
  const live = p => p.evaluate(() => ({ stage: skyFirstNight.stage, t: __game.GAME.t, life: __game.P.life, max: skyChallenge.maxLives(3), n: __game.zombies.length, want: skyChallenge.initial(5), id: skyChallenge.id, startAt: __skyInternals.z.startAt }));
  const isLive = o => { assert.equal(o.stage, 'off'); assert.ok(o.t < .1, '時計は 0 から ' + o.t); assert.equal(o.life, o.max, 'ライフは満タン'); assert.equal(o.n, o.want, '追手の数は、ふつうのイージーと同じ'); assert.equal(o.id, 'easy'); assert.equal(o.startAt, null); };
  try { for (let k=0;k<9;k++) { const p = await open('&firstNight=1'); await land(p);
 console.log(k, JSON.stringify(await p.evaluate(async k => { let seed=k*7919+3;const R=()=>(seed=(seed*16807)%2147483647)/2147483647;let turn=0,next=0,falls0=__game.stats.falls||0,low=9,t=0;const W={n:0,log:[],p:0};const words1=new Set();
  for(let i=0;i<60*90;i++){const f=skyFirstNight,c=__game.P;if(f.stage==='off')break;t=i/60;if(i>=next){turn=(R()-.5)*(k%2?.06:.02);next=i+30+R()*70|0}if(!f.frozen)c.yaw+=turn;__game.keys.KeyW=k%3!==2||R()>.02?true:false;low=Math.min(low,c.pos.y);words1.add(words());
   const fr=f.frozen;if((f.frozen||f.slowing)&&R()<.05||R()<.006)space();const was=f.frozen,p0=skyParry.stats.parries;run(1/60);if(fr&&!f.frozen&&f.stage==='chase'||W.n>0){if(W.n<=0){W.n=3;W.e=f.chaser;W.d=Math.hypot(W.e.pos.x-c.pos.x,W.e.pos.z-c.pos.z).toFixed(2);W.st=c.state+c.onGround+c.jumpBuf?.toFixed(2);W.a=W.e.atkT.toFixed(2)}W.n--;if(!W.n&&skyParry.stats.parries===W.p)W.log.push([skyParry.last,W.d,W.st,W.a,c.state,c.onGround,c.pos.y.toFixed(1),W.e.pos.y.toFixed(1),skyAutoDodge.lastWhy||'',(c.invuln-__game.time).toFixed(2),JSON.stringify(W.e.act&&W.e.act.kind)].join('|'))}if(!fr)W.p=p0;if(i%2)await new Promise(r=>requestAnimationFrame(r))}
  return {miss:W.log,stage:skyFirstNight.stage,t:+t.toFixed(1),low:+low.toFixed(1),falls:(__game.stats.falls||0)-falls0,parries:skyParry.stats.parries,re:skyFirstNight.reteach,at:[__game.P.pos.x,__game.P.pos.y,__game.P.pos.z].map(v=>+v.toFixed(0)),log:skyFirstNight.log.map(x=>x.stage+x.turn+(x.why||'')+'@'+x.at).slice(2).join(' ')}},k)));
 await p.context().close(); }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
