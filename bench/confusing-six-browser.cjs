// 初めての人が迷った 6 か所（docs/CONFUSING_SIX_2026-12-31.md）を、人と同じ入り方の実ゲームで確かめる。node bench/confusing-six-browser.cjs [--only=1,2,3] [--pc=1] [--shots=フォルダ] [--port=23191]（--pc=1：①②⑥もパソコンの画面で）
//   ① 練習：ジャンプのボタンは、頭の合図と一緒にしか光らない・光っている間に押せば、いつ押してもかわせる
//   ② 行き止まり：矢印が出て、その方へ倒せば抜けられる（町のあちこちで割合を数える）
//   ③④ 本番の始まり：動き出すまで時計も追手も止まる・真ん中の文は 1 つずつ  ⑤ 残り時間の書き方  ⑥ 結果の画面
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d, shots = arg('shots', ''), only = arg('only', '1,2,3,6').split(','), pc = arg('pc', '') === '1';
(async () => {
  const server = await serve(+arg('port', 23191)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const open = async ({ touch = !pc, query = '' } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(120000);
    await p.goto(server.url + 'index.html?lang=ja' + query); await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; });
    await p.evaluate(() => {
      const r = __game.debug.renderer; window.draw = r.render.bind(r); r.render = () => {}; window.__hold = true;
      window.step = () => { const k = window.skyTimeScale ? skyTimeScale(1 / 60) : 1; __game.frameOnce(k / 60); }; let n = 0;
      window.go = async (sec, until, each) => { for (let i = 0; i < sec * 60; i++) { if (until?.()) return i / 60; each?.(i); step(); if (++n % 6 === 0) skyControlNudge.tick(); if (n % 2) await new Promise(q => requestAnimationFrame(q)); } return -1; };
      window.press = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : code, bubbles: true })); window.space = (what = 'jump') => { const k = { jump: 'Space', slide: 'KeyE', mark: 'KeyQ' }[what]; press(k, true); press(k, false); };
      window.push = (x, y) => { if (!skyFollowCamera.touchDevice) { const k = __game.keys; k.KeyW = y > .38; k.KeyS = y < -.38; k.KeyD = x > .38; k.KeyA = x < -.38; return; } const s = __skyInternals.inputState; Object.assign(s, x || y ? { on: true, id: 1, x, y: -y } : { on: false, id: null, x: 0, y: 0 }); };   // スティック：x＝右・y＝前
      window.seen = id => { const e = document.getElementById(id); return !!e && e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && e.getBoundingClientRect().width > 0; };
      const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0;
      window.rounds = () => { const c = __game.P; if (Math.hypot(W[at][0] - c.pos.x, W[at][1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; const w = Math.atan2(-(W[at][0] - c.pos.x), -(W[at][1] - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); c.yaw += Math.max(-.08, Math.min(.08, d * .15)); __game.keys.KeyW = true; if (skyFirstNight.stage === 'run' && skyFirstNight.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !window.railed) { window.railed = true; space(); } };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play');
    await p.evaluate(() => { for (let i = 0; i < 960 && ['off', 'air'].includes(skyFirstNight.stage); i++) step(); }); return p;
  };
  const snap = async (p, name) => { if (!shots) return; await p.evaluate(() => { const r = __game.debug.renderer, no = r.render; r.render = draw; __game.frameOnce(0); r.render = no; }); await p.screenshot({ path: `${shots}/${name}.png` }); };
  const close = async p => { assert.deepEqual(p.errors, []); await p.context().close(); };
  const toLive = p => p.evaluate(async () => { await go(90, () => skyFirstNight.stage === 'off', i => { if (skyFirstNight.stage === 'lap') press('Enter', true); if (skyFirstNight.frozen || skyStopGuide.frozen && i % 30 === 0) space(skyStopGuide.held?.press); else if (skyFirstNight.slowing && i % 9 === 0) space(); rounds(); }); return skyFirstNight.stage; });
  try {
    if (only.includes('1')) for (const late of [0, .1, .25, .6, 1.2]) {   // late：ボタンが光ってから押すまで（実時間の秒）
      const p = await open(); const out = await p.evaluate(async late => {
        const bad = [], lit = () => document.documentElement.classList.contains('sky-first-night-stop'), color = () => getComputedStyle(document.getElementById('tJump')).backgroundColor, plain = color(); let on = 0, pressed = false, gray = 0;
        await go(60, () => skyFirstNight.stage === 'lap' || pressed && skyFirstNight.stage === 'done' || skyFirstNight.log.some(l => l.stage === 'bite'), i => { if (skyFirstNight.frozen) { space(); return; } rounds(); const F = skyFirstNight; if (F.turn !== 2 || F.stage === 'done') { on = 0; return; }
          const cue = skyParry.shown; if (lit()) { gray = cue ? 0 : gray + 1; if (gray > 18) bad.push('合図が無いのに光っている'); if (++on >= late * 60 && !pressed) { pressed = true; space(); } } else if (color() !== plain && !F.slowing) bad.push('合図の前に色が変わる ' + color()); });
        await go(1); return { bad: [...new Set(bad)], pressed, parries: skyParry.stats.parries, bites: skyFirstNight.log.filter(l => l.stage === 'bite').length, stage: skyFirstNight.stage }; }, late);
      console.log('光って', late, '秒で押す', JSON.stringify(out)); assert.deepEqual([out.bad, out.pressed, out.parries, out.bites], [[], true, 2, 0]); await close(p);
    }
    if (only.includes('2')) {
      const p = await open({ query: '&stopGuide=0' /* 押すまで止まる画面は、ここでは切る */ }); assert.equal(await toLive(p), 'off');
      const out = await p.evaluate(async () => { const I = __skyInternals, c = I.c, N = skyControlNudge, F = skyFollowCamera, res = { stuck: 0, shown: 0, out: 0, wrong: [] }; skyFirstRunGuide.dismiss(); await go(3, () => !skyFirstNight.waiting, () => push(0, 1)); push(0, 0);
        const alone = () => { for (const z of I.Jt) z.pos.set(400, -10, 400); c.life = 8; I.z.t = 20 + I.z.t % 5; }; const pts = []; for (let x = -40; x <= 48; x += 5.5) for (let z = -28; z <= 26; z += 5.5) for (const y of [14, 9, 5, 2.5]) { const h = I.raycast(x, y, z, 0, -1, 0, 4.4); if (h && y - h.t > -1) { const f = y - h.t; if (!I.raycast(x, f + .1, z, 0, 1, 0, 3)) pts.push([x, f, z]); break; } }
        let k = 0; for (const [x, y, z] of pts) { const yaw = (k++ * 2.4) % 6.283 - 3.14; if (res.shown >= 30) break; __game.placeAt({ x, y: y + .02, z, yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; if (F.view) F.view.yaw = yaw; I.z.t = 20; push(0, 1); let slow = 0;
          for (let i = 0; i < 60 * 5 && !N.turning; i++) { alone(); step(); if (i % 6 === 0) N.tick(); slow = Math.hypot(c.vel.x, c.vel.z) < .5 ? slow + 1 : 0; if (slow > 150) break; } if (slow > 90 || N.turning) res.stuck++; if (!N.turning) { push(0, 0); continue; }
          res.shown++; const a = N.turnAt, from = [c.pos.x, c.pos.z], y0 = c.pos.y; for (let i = 0; i < 90; i++) { alone(); const v = F.active && F.view ? F.view.yaw : c.yaw, s = Math.sin(v), q = Math.cos(v); push(q * a.dx - s * a.dz, -(s * a.dx + q * a.dz)); step(); }
          const far = Math.hypot(c.pos.x - from[0], c.pos.z - from[1]); if (far > 2.5 && Math.abs(c.pos.y - y0) < 4) res.out++; else res.wrong.push([x, +y.toFixed(1), z, +far.toFixed(1), +a.l.toFixed(1), +(c.pos.y - y0).toFixed(1)]); push(0, 0); for (let i = 0; i < 12; i++) { alone(); step(); } N.tick(); }
        return { ...res, points: pts.length }; });
      console.log('行き止まり', JSON.stringify(out)); assert.ok(out.shown >= 8, '矢印が出る'); assert.ok(out.out / out.shown >= .9, '矢印の方へ倒せば、9 割は抜けられる'); await close(p);
      // 練習の間も出る：始まりの屋上で、町の端（西）へ倒し続ける
      const q = await open({ query: '&stopGuide=0' }); const edge = await q.evaluate(async () => { const F = skyFollowCamera; __game.P.yaw = Math.PI / 2; if (F.view) F.view.yaw = Math.PI / 2; let say = ''; const t = await go(12, () => skyControlNudge.turning, () => push(0, 1)); await go(.1, null, () => push(0, 1)); say = document.getElementById('firstNightSay').checkVisibility(); return { t, stage: skyFirstNight.stage, text: document.querySelector('#turnWay span')?.textContent, shown: seen('turnWay'), say, at: __game.P.pos.toArray().map(v => +v.toFixed(1)) }; }); await snap(q, 'turn');
      console.log('練習の端', JSON.stringify(edge)); assert.ok(edge.t > 0 && edge.shown && !edge.say, JSON.stringify(edge)); assert.equal(edge.text, '行き止まり。こっちへ'); await close(q);
    }
    if (only.includes('3')) for (const touch of [true, false]) {
      const p = await open({ touch }); assert.equal(await toLive(p), 'off'); await p.evaluate(() => { __game.keys.KeyW = false; }); await p.waitForFunction(() => skyFirstRunGuide.visible);
      const wait = await p.evaluate(async () => { const at = () => [__game.GAME.t, __game.P.life, ...__game.zombies.map(z => z.pos.x)].map(v => +v.toFixed(4)).join(), a = at(); await go(10); return { waiting: skyFirstNight.waiting, same: a === at(), title: document.getElementById('fgTitle')?.textContent, demo: seen('firstNightDemo'), blast: getComputedStyle(document.getElementById('blastHint')).display, say: seen('firstNightSay'), t: __game.GAME.t }; }); await snap(p, 'start-' + (touch ? 'phone' : 'pc'));
      assert.deepEqual(wait, { waiting: true, same: true, title: '本番！ 夜明けまで、生き延びろ', demo: true, blast: 'none', say: false, t: 0 }, '10 秒読んでいても、時計も追手も動かない');
      // 動き出したら始まる。真ん中の上の文が、重なって出ない
      const ran = await p.evaluate(async () => { const over = [], IDS = ['firstRunGuide', 'firstNightSay', 'controlNudge', 'turnWay', 'blastHint', 'entryCoach', 'hookMiss', 'hint', 'toast', 'firstEase', 'dawnLine', 'stopGuide'], box = id => { const e = id === 'firstRunGuide' ? document.querySelector('#firstRunGuide .fg-card') : id === 'firstEase' ? document.querySelector('#firstEase b') : id === 'stopGuide' ? document.querySelector('#stopGuide:not([hidden]) b') : document.getElementById(id); if (!e || !e.textContent || !e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true })) return null; const r = e.getBoundingClientRect(); return r.width > 2 ? [id, r.left, r.top, r.right, r.bottom] : null; };
        const look = () => { const b = IDS.map(box).filter(Boolean); for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) if (Math.min(b[i][3], b[j][3]) - Math.max(b[i][1], b[j][1]) > 4 && Math.min(b[i][4], b[j][4]) - Math.max(b[i][2], b[j][2]) > 4) over.push(b[i][0] + '+' + b[j][0]); };
        const start = await go(3, () => !skyFirstNight.waiting, () => { __game.keys.KeyW = true; }); __game.keys.KeyW = false; const t0 = __game.GAME.t; await go(6, null, i => { __game.P.life = 8; if (i % 6 === 0) look(); }); const t1 = __game.GAME.t; const walk = [];
        await go(45, () => __game.GAME.t > 33 || __game.GAME.over, i => { __game.P.life = 8; const on = i % 480 < 300; if (on) rounds(); else __game.keys.KeyW = false; if (skyFirstNight.frozen || skyStopGuide.frozen && i % 30 === 0) space(skyStopGuide.held?.press); if (i % 6 === 0) look(); const b = box('dawnLine'), c = document.getElementById('unityTime').textContent; if (b) walk.push(document.querySelector('#dawnLine b').textContent + '|' + c); });
        return { start, dt: +(t1 - t0).toFixed(1), over: [...new Set(over)], lines: [...new Set(walk)], goal: document.getElementById('nightGoal')?.textContent, end: __game.GAME.t }; });
      console.log(touch ? 'スマホ' : 'PC', JSON.stringify(ran)); assert.ok(ran.start >= 0 && ran.start < 1, '倒したらすぐ始まる ' + ran.start); assert.ok(ran.dt > 1, '始まったら時計が進む'); assert.deepEqual(ran.over, [], '文は 1 つずつ');
      assert.ok(ran.lines.length, '30 秒の鐘の 1 行'); for (const l of ran.lines) { const [a, b] = l.split('|'); assert.match(a, /^夜明けまで あと\d+秒$/); assert.ok(Math.abs(parseInt(a.match(/\d+/)[0]) - +b) <= 1, '時計と同じ数字 ' + l); } assert.equal(ran.goal, '目標達成！ 次は残り60秒まで'); await close(p);
      if (touch) { const q = await open(); assert.equal(await toLive(q), 'off'); const held = await q.evaluate(() => go(5, () => !skyFirstNight.waiting, () => { __game.keys.KeyW = true; })); assert.ok(held > .8 && held < 2, '倒し続けている人も、1 秒あまり止めて見せてから始まる ' + held); await close(q); }
    }
    if (only.includes('6')) {
      const p = await open({ query: '&firstNight=0&clearScene=0&climb=0&namegate=0' }); const end = async t => { await p.evaluate(t => { __game.GAME.t = t; __game.endGame('caught'); for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, t); await p.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await p.waitForTimeout(2500); return p.evaluate(() => { const g = document.getElementById('unityResultGoal'), start = ['unityNext', 'unityRetry'].filter(seen); return { goal: g.textContent, size: parseFloat(getComputedStyle(g.querySelector('b')).fontSize), start, retry: document.getElementById('unityRetry').textContent, unlock: seen('unityResultUnlock') ? document.getElementById('unityResultUnlock').textContent : '', in: document.getElementById('unityResultActions').getBoundingClientRect().bottom <= innerHeight, one: g.getBoundingClientRect().right <= innerWidth }; }); };
      const again = async () => { await (pc ? p.locator('#unityRetry').click() : p.locator('#unityRetry').tap()); await p.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); };
      let s = await end(24.6); await snap(p, 'result-1'); console.log(JSON.stringify(s)); assert.equal(s.goal, '目標まで あと5.4秒'); assert.ok(s.size >= 24 && s.in && s.one); assert.deepEqual(s.start, ['unityRetry']);
      await again(); s = await end(65); console.log(JSON.stringify(s)); await snap(p, 'result-2'); assert.deepEqual([s.goal, s.unlock, s.start], ['夜明けまで あと55.0秒', '目標達成！ 次は夜明けまで', ['unityRetry']], '始めるボタンは 1 つ');
      await again(); s = await end(118.9); console.log(JSON.stringify(s)); await snap(p, 'result-3'); assert.deepEqual([s.goal, s.retry, s.start], ['夜明けまで あと1.1秒', 'もう一度逃げる', ['unityRetry']]); await close(p);
    }
    console.log('PASS confusing-six');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
