// 操作に迷っている人への合図を、人と同じ条件（navigator.webdriver=false）の実ゲームで通す。node bench/control-nudge-browser.cjs [--shots=フォルダ] [--port=23131]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d, shots = arg('shots', ''), only = arg('only', '1,2,3,4,5').split(',');
(async () => {
  const server = await serve(+arg('port', 23131)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  async function open({ touch = false, query = '', level = 'normal', human = true, page = 'index.html', lang = 'ja', store = { 'gunrun-onboarding-v1': '{"at":"2026-12-20T00:00:00Z"}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}' } } = {}) {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    if (human) await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    await context.addInitScript(o => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, store);
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(180000);
    await p.goto(`${server.url}${page}?lang=${lang}&paraglider=0&firstNight=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&stopGuide=0${query}`);
    await p.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skyControlNudge && document.getElementById('bStart') && !document.getElementById('bStart').disabled);
    await p.evaluate(level => {
      const e = document.getElementById('challengeDifficulty'); e.value = level; e.dispatchEvent(new Event('change', { bubbles: true })); window.__hold = true; const r = __game.debug.renderer; window.draw = r.render.bind(r); r.render = () => {}; document.getElementById('bStart').click();
    }, level); await p.waitForFunction(() => __game.mode !== 'menu');
    await p.evaluate(() => {
      const g = __game, c = g.P, I = __skyInternals; if (g.mode === 'pause') I.An('play'); window.gone = () => { for (const z of I.Jt) z.pos.set(400, -10, 400); };
      window.run = (sec, o = {}) => { const seen = new Set(); for (let i = 0; i < sec * 60; i++) { if (o.alone) gone(); if (o.safe !== false) c.life = Math.max(c.life, 3); o.each?.(i); const k = window.skyTimeScale ? skyTimeScale(1 / 60) : 1; g.frameOnce(k / 60); if (i % 6 === 5) { skyControlNudge.tick(); seen.add(skyControlNudge.now); } if (o.until?.()) break; } return [...seen]; };
      window.tap = code => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })); };
      window.shown = id => { const e = document.getElementById(id); return !!e && e.checkVisibility({ checkVisibilityCSS: true }) && e.getBoundingClientRect().width > 0; };
    }); return p;
  }
  const snap = async (p, name) => { if (!shots) return; await p.evaluate(() => { __game.debug.renderer.render = draw; __game.frameOnce(1 / 600); __game.debug.renderer.render = () => {}; }); await p.screenshot({ path: `${shots}/${name}.png` }); };
  const close = async p => { assert.deepEqual(p.errors, []); await p.context().close(); };
  try {
    if (only.includes('1')) {   // ① PC：いつも出る「ジャンプ Space」・止まっている人・段差・噛まれた後・Q の空振り・緊急退避の名前
      const p = await open(); assert.ok(await p.evaluate(() => { run(.5, { alone: true }); return shown('pcJumpKey') && document.getElementById('pcJumpKey').textContent.includes('Space'); }), 'PC に「ジャンプ Space」');
      await p.waitForFunction(() => document.getElementById('tFlash') && document.getElementById('autoDodgeGauge'));   // かわしのゲージは、始まって最初に描いたコマで作られる（auto-dodge.js の loop）
      const box = await p.evaluate(() => { const r = id => { const q = document.getElementById(id).getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }; return { key: r('pcJumpKey'), others: ['tFlash', 'autoDodgeGauge'].map(r) }; });
      for (const o of box.others) assert.ok(box.key[0] >= o[2] || box.key[2] <= o[0] || box.key[1] >= o[3] || box.key[3] <= o[1], '重ならない ' + JSON.stringify(box)); assert.ok(box.key[3] <= 720, '画面の中');
      assert.deepEqual(await p.evaluate(() => run(3, { alone: true })), [null], '追手がいなければ、立っていても出さない');
      const near = `(() => { const c = __game.P, z = __skyInternals.Jt.find(z => !z.dead); if (!z) return; __skyInternals.Jt.forEach(q => { if (q !== z) q.pos.set(400, -10, 400); }); z.pos.set(c.pos.x + 5, c.pos.y, c.pos.z); z.stun = 9; })()`;
      assert.ok(await p.evaluate(n => run(3, { each: () => eval(n), until: () => skyControlNudge.now === 'run' }).includes('run'), near), '止まっている人に「走って逃げろ」'); assert.equal(await p.locator('#controlNudge').textContent(), 'W A S D で走って逃げろ'); await snap(p, 'pc-run');
      // 走り出したら消える（中央屋上の西側を北へ走る）
      const free = await p.evaluate(() => { __game.placeAt({ x: -10.5, y: 8.02, z: 11, yaw: 0 }); __skyInternals.c.yaw = 0; __game.keys.KeyW = true; run(.8, { alone: true }); __game.keys.KeyW = false; return [skyControlNudge.now, skyControlNudge.log.run]; });
      assert.deepEqual(free, [null, [1, 1]], '走ったら消える');
      // 段差：町のあちこちの壁へ押し続け、出た所で本当に押して、越えられる（上がる・向こうへ抜ける）割合を数える
      const steps = await p.evaluate(async () => {
        const I = __skyInternals, c = I.c, N = skyControlNudge, out = { asked: 0, up: 0, spots: [] }; N.known.parry = 1; const nodes = I.Yt || null;
        const pts = []; for (let x = -40; x <= 40; x += 2.5) for (let z = -28; z <= 28; z += 2.5) for (const y of [14, 9, 5, 2.5]) { const h = I.raycast(x, y, z, 0, -1, 0, 4.4); if (h && y - h.t > -1) { const f = y - h.t, up = I.raycast(x, f + .1, z, 0, 1, 0, 3), down = I.raycast(x, f + 1.9, z, 0, -1, 0, 3); if (!up && down && Math.abs(down.t - 1.9) < .05) pts.push([x, f, z]); break; } }
        for (const [x, y, z] of pts) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
          if (out.asked >= 24) break; const w = I.raycast(x, y + .45, z, -Math.sin(yaw), 0, -Math.cos(yaw), 2.5); if (!w || I.raycast(x, y + 3, z, -Math.sin(yaw), 0, -Math.cos(yaw), w.t + .6)) continue; N.known.jumps = 0; __game.placeAt({ x, y: y + .02, z, yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; I.z.t = Math.max(5, I.z.t % 20 + 5); __game.keys.KeyW = true; let t0 = null;
          run(1.5, { alone: true, until: () => N.now === 'jump' }); if (N.now === 'jump') { out.asked++; t0 = c.pos.clone(); const hit = N.wall(); tap('Space'); let top = t0.y; run(1.3, { alone: true, each: () => { top = Math.max(top, c.pos.y); } }); const gone = Math.hypot(c.pos.x - t0.x, c.pos.z - t0.z); if (c.pos.y > t0.y + .35 || c.state === 'ledge' || gone > 1.2) out.up++; else out.spots.push([x, +t0.y.toFixed(1), z, +yaw.toFixed(1), +(top - t0.y).toFixed(1), +gone.toFixed(1), hit]); }
          __game.keys.KeyW = false; I.z.t = 1; run(.1, { alone: true });
        } return out; });
      console.log('段差で「跳ぶ」が出た所', JSON.stringify(steps)); assert.ok(steps.asked >= 4 && steps.up / steps.asked >= .9, '出た所で押せば、9 割は越えられる');
      // Q の空振り
      const hook = await p.evaluate(() => { const I = __skyInternals, us = I.us.splice(0); I.c.hookCD = 0; tap('KeyQ'); run(.1, { alone: true }); const a = [skyControlNudge.chip, document.getElementById('hookMiss').textContent]; run(2.2, { alone: true }); const gone1 = skyControlNudge.chip; const p = I.c.pos; I.us.push([p.x + 40, p.y + 3, p.z]); tap('KeyQ'); run(.1, { alone: true }); return { a, gone1, b: [skyControlNudge.chip, document.querySelector('#hookMiss svg').style.transform], n: us.length }; });
      assert.deepEqual([hook.a, hook.gone1, hook.b[0]], [['none', '届くフックなし'], null, 'way'], JSON.stringify(hook)); assert.match(hook.b[1], /rotate/); await snap(p, 'pc-hook');
      // 矢印は、見ている向きから見た方向：的が右なら右
      const turn = await p.evaluate(() => { const c = __skyInternals.c; const v = skyFollowCamera.active ? skyFollowCamera.view : c; v.yaw = c.yaw = 0; skyControlNudge.hookMiss(); return parseFloat(document.querySelector('#hookMiss svg').style.transform.slice(7)); }); assert.ok(Math.abs(turn - Math.PI / 2) < .1, '的は +x・北（−z）を見ている → 右 ' + turn);
      // 左 Ctrl では滑らない・C は滑る
      const ctrl = await p.evaluate(() => { const c = __game.P, k = __game.keys, go = code => { __game.placeAt({ x: -8, y: 8.02, z: 5, yaw: Math.PI }); k.KeyW = true; k[code] = true; document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); run(.3, { alone: true }); const h = c.h; k[code] = k.KeyW = false; document.body.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); run(.8, { alone: true }); return +h.toFixed(2); }; return [go('ControlLeft'), go('KeyC')]; });
      assert.ok(ctrl[0] > 1.5 && ctrl[1] < 1.4, '左 Ctrl はスライドしない・C はする ' + ctrl);
      await close(p); console.log('PASS PC');
    }
    if (only.includes('2')) {   // ② 押さずに噛まれた後の 1 行・押していれば出さない・緊急退避の名前
      const p = await open(); const r = await p.evaluate(() => { skyControlNudge.known.jumps = 3; const seen = run(40, { until: () => skyControlNudge.now === 'dodge', each: () => { const c = __game.P; if (!skyBite.locked) { c.vel.x = 0; } } }); const label = document.querySelector('#tRescue [data-action-state]').textContent; return { seen, label, urge: skyRescue.urge, locked: skyBite.locked }; });
      assert.ok(r.seen.includes('dodge') && !r.locked, '離れた後に出る ' + JSON.stringify(r)); assert.equal(await p.locator('#controlNudge').textContent(), '追手が光ったら Space でかわす'); await snap(p, 'pc-dodge');
      const urge = await p.evaluate(() => { const was = window.skyRescue; window.skyRescue = new Proxy(was, { get: (o, k) => k === 'urge' ? 'now' : k === 'available' ? () => true : o[k] }); skyPlayerClarity.render(); const b = document.getElementById('tRescue'), t = b.querySelector('[data-action-state]').textContent; window.skyRescue = was; b.dataset.urge = 'now'; b.dataset.ready = 'true'; const k = getComputedStyle(b.querySelector('kbd')).backgroundColor; return [t, k]; }); assert.deepEqual(urge, ['緊急退避', 'rgb(139, 233, 168)'], '危ないときも名前は同じ・3 が緑に光る'); await snap(p, 'pc-rescue');
      await close(p); console.log('PASS かわし・緊急退避');
    }
    if (only.includes('3')) {   // ③ スマホ：言葉がボタンに合う・PC の札は出ない
      const p = await open({ touch: true }); const near = `(() => { const c = __game.P, z = __skyInternals.Jt.find(z => !z.dead); if (!z) return; __skyInternals.Jt.forEach(q => { if (q !== z) q.pos.set(400, -10, 400); }); z.pos.set(c.pos.x + 5, c.pos.y, c.pos.z); z.stun = 9; })()`;
      assert.ok(await p.evaluate(n => run(4, { each: () => eval(n), until: () => skyControlNudge.now === 'run' }).includes('run'), near)); assert.equal(await p.locator('#controlNudge').textContent(), '左側をなぞって、走って逃げろ'); assert.equal(await p.evaluate(() => shown('pcJumpKey')), false); await snap(p, 'touch-run'); await close(p); console.log('PASS スマホ');
    }
    if (only.includes('4')) {   // ④ 出さない人：ノーマルを逃げ切った人・?nudge=0・自動操作のブラウザ（札だけ）
      const still = p => p.evaluate(() => { return run(4, { each: () => { const c = __game.P, z = __skyInternals.Jt.find(z => !z.dead); if (!z) return; __skyInternals.Jt.forEach(q => { if (q !== z) q.pos.set(400, -10, 400); }); z.pos.set(c.pos.x + 5, c.pos.y, c.pos.z); z.stun = 9; } }); });
      let p = await open({ human: false }); assert.deepEqual(await still(p), [null]); assert.ok(await p.evaluate(() => shown('pcJumpKey'))); await close(p);
      p = await open(); await p.evaluate(() => { const was = window.skyUnlock; window.skyUnlock = new Proxy(was, { get: (o, k) => k === 'cleared' ? () => true : o[k] }); }); assert.deepEqual(await still(p), [null], '逃げ切った人には出さない'); await close(p);
      console.log('PASS 出さない人');
    }
    if (only.includes('5')) {   // ⑤ 7 言語：はみ出さない・日本語が残らない
      for (const lang of ['en', 'es', 'pt', 'vi', 'th', 'tr']) { const p = await open({ lang }); const out = await p.evaluate(async () => { const bad = []; run(.3, { alone: true }); __skyInternals.c.hookCD = 0; skyControlNudge.hookMiss(); const box = document.getElementById('controlNudge'); for (const id of ['hookMiss', 'pcJumpKey']) { await new Promise(r => setTimeout(r, 120)); const e = document.getElementById(id), q = e.getBoundingClientRect(); if (/[ぁ-んァ-ヶ一-龠]/.test(e.textContent) || q.left < 0 || q.right > innerWidth) bad.push([id, e.textContent, q.left, q.right]); }
        for (const k of ['run', 'jump', 'dodge']) { box.hidden = false; box.textContent = skyControlNudge.TEXT[k](); await new Promise(r => setTimeout(r, 120)); const q = box.getBoundingClientRect(); if (/[ぁ-んァ-ヶ一-龠]/.test(box.textContent) || q.width > innerWidth * .91) bad.push([k, box.textContent, q.width]); } box.hidden = true; return bad; }); assert.deepEqual(out, [], lang); await close(p); }
      console.log('PASS 7 言語');
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
