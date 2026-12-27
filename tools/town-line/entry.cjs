// 塔の口（?line=1）：塔の上・斜面の途中から西へ走ってジャンプを押す（輪が光ってからの押す所・向き・横のずれをばらつかせる）。飛び込めたか・筒で上がったか・落ちたか
//   node tools/town-line/entry.cjs [回数 60] [press|slide|run]   press＝ジャンプ、slide＝今までの滑るボタン、run＝押さずに走って下りる   LINE=0 で前の町
const { open } = require('../temple/harness.cjs');
(async () => { const N = +process.argv[2] || 60, how = process.argv[3] || 'press', { page, close, errors } = await open({ page: 'index.html', port: +process.env.PORT || 9461, difficulty: process.env.LV || 'normal', query: (process.env.LINE === '0' ? '' : '&line=1') + '&campRush=0&returnRush=0&loopRush=0&unlock=all', viewport: { width: 480, height: 270 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
  const out = await page.evaluate(({ N, how }) => { const g = __game, c = g.P, K = F.K; let s = 7; const R = () => { s = s * 16807 % 2147483647; return s / 2147483647; }, res = [];
    const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
    for (let r = 0; r < N; r++) { const top = r % 2 === 0, x0 = top ? 44.6 - R() * .8 : 21.5 + R() * 17, z0 = top ? -9.6 + R() * 3.2 : -8 + (R() - .5) * .9, y0 = top ? 14.4 : 14.4 - .246 * (40 - x0) + .15, at = top ? 42.7 - R() * 8 : x0 - .8 - R() * 2, off = (R() - .5) * .3, falls = g.stats.falls | 0;
      const T = window.skyTowerTunnel, n0 = g.stats.towerTunnel | 0, d0 = window.skyTownLine?.stats.dives | 0; g.GAME.t = 5; if (window.skyTownLine) { skyTownLine.last = 5; skyTownLine.count = 0; }   // 大飛びはためない：入口だけを見る
      F.reset(x0, y0, z0, F.yawTo(-1, 0)); let did = 0, slidAt = null, spd = null, done = 'まだ', ring = 0;
      for (let i = 0; i < 60 * 11; i++) { F.quiet(); K.KeyW = true; c.yaw = F.yawTo(-6, (-8 - c.pos.z) * .9 + off * 6 * (did ? 0 : 1)); ring += window.skyTownLine?.ready ? 1 : 0;
        if (!did && c.pos.x < at && how !== 'run' && (how !== 'press' || !window.skyTownLine || skyTownLine.ready || c.pos.x < 24)) { did = i + 1; if (how === 'press') key('keydown'); else c.crouchPressed = true; } if (did && i === did + 3 && how === 'press') key('keyup');
        g.advance(1 / 60); if (c.state === 'slide' && slidAt === null) slidAt = +c.pos.x.toFixed(1); if (spd === null && c.pos.x < 14) spd = +Math.hypot(c.vel.x, c.vel.z).toFixed(1);
        if ((g.stats.falls | 0) > falls) { done = '落ちた'; break; } if ((g.stats.towerTunnel | 0) > n0) { done = '上がった'; break; } if (c.pos.x < 6 && c.onGround && !T.active() && Math.hypot(c.vel.x, c.vel.z) < 5) { done = '上がらない'; break; } if (c.pos.x < -12) { done = '通り過ぎた'; break; } }
      key('keyup'); K.KeyW = false; res.push({ top, x0: +x0.toFixed(1), z0: +z0.toFixed(1), at: +at.toFixed(1), dive: (window.skyTownLine?.stats.dives | 0) - d0, slidAt, spd, done, ring, end: c.pos.toArray().map(v => +v.toFixed(1)) }); }
    return res; }, { N, how });
  if (process.env.TR) for (const r of out) console.log(JSON.stringify(r)); for (const top of [true, false]) { const a = out.filter(r => r.top === top), t = {}; for (const r of a) t[r.done] = (t[r.done] || 0) + 1; console.log(how, top ? '塔の上から' : '斜面の途中から', a.length, '回', JSON.stringify(t), '飛び込み', a.filter(r => r.dive).length); }
  for (const r of out.filter(r => r.done !== '上がった').slice(0, 12)) if (how === 'press') console.log(JSON.stringify(r)); console.log(errors.filter(e => !/404/.test(e)).slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
