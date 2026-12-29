// 滑って筒に入れば、押さなくても西の塔へ（12/29、town-line.js の auto・holds・steer、docs/TOWN_LINE_2026-12-27.md 14 章）
//   node bench/far-auto-browser.cjs
// (1) スライドボタンで滑るだけ・坂のどこでジャンプを押しても・フックを押しても、西の歩廊 (-31.6, 11.9, -9.6) に着く。滑っている間はフックの印が出ない・輪も出ない
// (2) スティックを後ろへ倒していれば広場側へ。奈落へは落ちない   (3) たまるまで（60 秒）は広場・入口の矢印が消えて、たまったら戻る
// (4) 斜面の下の地面での滑りは対象外   (5) ?farAuto=0 は前と同じ：押さなければ広場・坂の途中の押しで滑りが切れる・矢印は消えない
const { open } = require('../tools/temple/harness.cjs'), assert = require('assert');
(async () => {
  const probe = async query => { const { page, close, errors } = await open({ page: 'index.html', port: 8973, difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' + query, viewport: { width: 480, height: 270 } });
    await page.addScriptTag({ path: __dirname + '/../tools/flow/lib.js' });
    const r = await page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, K = F.K, L = skyTownLine; const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
      const arrows = () => I.ue.getObjectByName('Line mouth arrows').visible;
      const go = (o = {}) => { F.reset(o.x0 ?? 44.3, o.x0 ? 14.4 - .246 * (40 - o.x0) + .15 : 14.4, o.z ?? -8, F.yawTo(-1, 0)); g.GAME.t = 61; for (let i = 0; i < 2; i++) { F.quiet(); g.advance(1 / 60); } L.last = o.ago != null ? g.GAME.t - o.ago : -1e9;
        const n0 = g.stats.towerTunnel | 0, f0 = g.stats.falls | 0, h0 = g.stats.hooks | 0, list = [...(o.p || [])]; let slid = false, up = null, rel = -1, top = 0, marks = 0, rings = 0, end = null, gone = null;
        for (let i = 0; i < 60 * 14; i++) { F.quiet(); if (up === null) c.yaw = F.yawTo(-6, (-8 - c.pos.z) * .9); const back = o.back && c.pos.x < 20; K.KeyW = !back; K.KeyS = !!back;
          if (!slid && !o.dive && c.pos.x < Math.min(39, (o.x0 ?? 99) - .3)) { slid = true; c.crouchPressed = true; } if (o.dive && !slid && L.canDive()) { slid = true; key('keydown'); rel = i + 4; }
          if (list.length && c.pos.x < list[0]) { list.shift(); key('keydown'); rel = i + 4; } if (i === rel) key('keyup');
          if (o.hook && c.state === 'slide' && i % 12 === 0) { c.hookPressed = true; c.skyHookSource = 'key'; }
          g.advance(1 / 60); if (c.state === 'slide' && c.pos.x < 38) { if (I.hookAssist().target()) marks++; if (L.ready) rings++; } if (gone === null && up !== null) gone = arrows();
          if (up === null && (g.stats.towerTunnel | 0) > n0) up = i; if (up !== null) { top = Math.max(top, c.pos.y); if (i > up + 20 && (c.onGround || c.state !== 'normal')) { end = 1; break; } } else if (c.onGround && c.state === 'normal' && c.pos.x < 8 && slid) break; if ((g.stats.falls | 0) > f0) break; }
        key('keyup'); K.KeyW = K.KeyS = false; const p = c.pos.toArray().map(v => +v.toFixed(1)); return { up: up !== null, deck: Math.hypot(p[0] + 31.6, p[2] + 9.6) < 1.5 && p[1] > 11.5, fell: (g.stats.falls | 0) - f0, hooks: (g.stats.hooks | 0) - h0, top: +top.toFixed(1), marks, rings, arrows: gone, p }; };
      const out = { slide: go(), dive: go({ dive: 1 }), late: go({ x0: 27 }), press: [38, 36, 30, 24, 21, 19, 8].map(x => go({ p: [x] })), hook: go({ hook: 1 }), diveHook: go({ dive: 1, hook: 1 }), side: [-9.2, -8.6, -7.4, -6.8].map(z => go({ z })), back: [-9, -8, -7].map(z => go({ z, back: 1 })), wait: go({ ago: 30 }) };
      L.last = g.GAME.t - 61; g.advance(1 / 60); out.returned = arrows();
      F.reset(34, 0, -8, F.yawTo(-1, 0)); let ground = 0; for (let i = 0; i < 60; i++) { F.quiet(); K.KeyW = true; if (i === 20) { c.vel.set(-9, 0, 0); I.startSlide?.(); } g.advance(1 / 60); if (c.pos.y < 4 && L.holds()) ground++; } K.KeyW = false; out.ground = ground;
      return out; });
    await close(); return { ...r, errors: errors.filter(e => !/404/.test(e)) }; };
  const on = await probe(''), off = await probe('&farAuto=0'); for (const [n, r] of [['今', on], ['前', off]]) for (const k in r) for (const v of [r[k]].flat()) console.log(n, k, JSON.stringify(v));
  for (const [k, v] of Object.entries({ slide: on.slide, dive: on.dive, late: on.late, hook: on.hook, diveHook: on.diveHook, ...on.press.map(v => v), ...Object.fromEntries(on.side.map((v, i) => ['side' + i, v])) })) assert.ok(v.up && v.deck && !v.fell && !v.hooks && !v.marks && !v.rings, k + ' ' + JSON.stringify(v));
  assert.ok(on.back.every(v => v.up && !v.deck && !v.fell), '後ろへ倒せば広場側 ' + JSON.stringify(on.back)); assert.ok(on.wait.up && !on.wait.deck && on.wait.arrows === false && on.returned === true, 'たまるまで ' + JSON.stringify([on.wait, on.returned])); assert.ok(on.slide.arrows === false); assert.strictEqual(on.ground, 0);
  assert.ok(off.slide.up && !off.slide.deck && off.slide.rings > 0 && off.slide.arrows === true && !off.press[2].up && off.press[5].deck, '?farAuto=0 は前と同じ');
  assert.deepStrictEqual([...on.errors, ...off.errors], []); console.log('far-auto-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });
