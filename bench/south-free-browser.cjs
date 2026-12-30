// 南回り：技の間は指が離れる人でも、輪を見て押せば次が出る（12/30、docs/SOUTH_LINE_2026-12-29.md 8 章）。node bench/south-free-browser.cjs
//   ① 指を離したまま・遅い反応（0.25〜0.7 秒）で最後まで ② 着いて 0.3 秒で倒し直す人も ③ 連打では最後まで行かない ④ 押さなければ足場に残る ⑤ 別の方へ倒した押しは、ふつうのジャンプ ⑥ ?lineFree=0 は、離していると足場から次が出ない
const { open } = require('../tools/temple/harness.cjs'), assert = require('assert');
const run = async (q, port) => { const { page, close, errors } = await open({ page: 'index.html', port, difficulty: 'normal', query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&manualFire=1&unlock=all' + q, viewport: { width: 480, height: 270 } });
  try { await page.addScriptTag({ path: __dirname + '/../tools/south-line/ring.js' });
    const r = await page.evaluate(() => { const g = __game, c = g.P, K = g.keys, S = skySouth, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; let s = 7919; const rnd = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
      const alone = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 12; c.life = 9; for (const z of g.zombies) z.dead = z.remove = true; }, step = () => { alone(); g.advance(1 / 60); };
      const put = (x, y, z, yaw) => { alone(); S.active = S.queued = null; skySwing.reset?.(); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; for (const k in K) K[k] = false; for (let i = 0; i < 70; i++) step(); g.placeAt({ x, y, z, yaw }); S.last = -1e9; S.props?.reset?.(); };
      const lap = (o, n) => { const out = []; for (let i = 0; i < n; i++) { const P = SOUTH_RING({ delay: () => .25 + rnd() * .45, err: () => (rnd() + rnd() + rnd() - 1.5) * .12, x: -3 + rnd() * 3, z: 9.9 + rnd() * 1.2, ...o }); put(...P.start()); while (!P.done) { P.tick(); step(); } out.push(P.done.replace(/ @.*/, '')); } return out; };
      // 荷揚げで足場に立った所：press＝着いて何秒後に押すか・way＝その時に倒している向き（無ければ離したまま）
      const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
      const deck = (press, way) => { put(-65.8, 4.4, 2.5, 0); K.KeyW = true; let up = 0, n = 0, t = null, done = false; const s0 = S.stats.tsuna; const hit = () => { key('keydown'); up = 3; };
        for (let i = 0; i < 60 * 9; i++) { if (up && --up === 0) key('keyup'); if (S.active) K.KeyW = false; if (n < 2 && S.ready && !up && S.next() === ['tsuri', 'ageru'][n]) { hit(); n++; } if (S.stats.ageru && n === 2 && !S.active && c.onGround && c.pos.y > 16 && t === null) t = 0; if (t !== null) { t += 1 / 60; if (way != null && !done) { c.yaw = way; K.KeyW = true; } if (press != null && !done && t >= press) { done = true; hit(); } if (S.stats.tsuna > s0) return 'tsuna'; if (t > 1.2) break; } step(); }
        for (const k in K) K[k] = false; return t === null ? 'not up' : c.onGround && c.pos.y > 16 ? 'deck' : 'jump'; };
      return { free: lap({ lag: 9 }, 4), back: lap({ lag: .3 }, 3), mash: lap({ mash: true, lag: 9 }, 2), press: deck(.32), still: deck(null), away: deck(.12, Math.PI / 2) }; });
    return { ...r, errors: errors.filter(e => !/404/.test(e)) }; } finally { await close(); } };
(async () => { const n = await run('', 9496); console.log(JSON.stringify(n)); assert.deepStrictEqual(n.errors, []); for (const k of ['free', 'back']) assert(n[k].every(d => d === '終点'), k + ' 最後まで'); assert(n.mash.every(d => d !== '終点'), '連打では通らない');
  assert.strictEqual(n.press, 'tsuna', '足場に着いて 0.32 秒後、離したままの押し（本人の記録）'); assert.strictEqual(n.still, 'deck', '押さなければ足場に残る'); assert.notStrictEqual(n.away, 'tsuna', '別の方へ倒した押しでは出ない');
  const o = await run('&lineFree=0', 9497); console.log(JSON.stringify(o)); assert.notStrictEqual(o.press, 'tsuna', '前は、ふつうのジャンプ'); assert(o.free.some(d => d !== '終点'), '前は、離していると途切れた'); console.log('ok'); })().catch(e => { console.error(e); process.exit(1); });
