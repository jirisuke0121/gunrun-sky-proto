// 屋根の町の試作（roof-town.js、?roofs=1、docs/ROOF_TOWN_2026-12-22.md）
//   (1) 付けない地図は前と同じ（当たりの箱・経路の点の数）  (2) どの屋根も、人が軒から棟まで走って上がれる・追手の経路の点が棟まで続く
//   (3) しゃがむと滑り降りる・立っているだけでは滑らない  (4) 中央屋上の通し 2 本（溝を跳んで次の屋根へ）を入り方をばらつかせて走る
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const RUNS = +process.argv[2] || 24;
const LINES = { // 走る点の列。技＝滑り（s）・跳び（j）
  '北西の屋根→溝→南西の屋根→南の縁': [[-7.6, -11.6], [-7.6, -2.3, 's'], [-7.5, 2.5], [-7.3, 8.3, 's'], [-7.3, 12.6]],
  '南から棟へ→溝→南東の屋根→東の縁': [[-7.3, 13], [-7.3, 8.2], [-2.8, 7.9], [7.4, 7.9, 's'], [12.6, 7.9]],
  '通し：北西→南西の棟→南東→東の縁': [[-7.6, -11.6], [-7.6, -2.3, 's'], [-7.5, 2.5], [-7.2, 7.6], [-2.8, 7.9], [7.4, 7.9, 's'], [12.6, 7.9]],
  '町を横切る：西の家の屋根→板の坂→南西の棟→南東の棟→溝→石段→東の橋': [[-26.5, 1.4, '', 6.42], [-14.6, 1.4], [-12.2, 6], [-7.4, 7.9], [-2.8, 7.9], [6.6, 7.6], [6.4, 1.5], [4.8, -1.2], [4.7, -3.1, 'u'], [8.9, -3.1, 'u'], [13, -3.1, 'u'], [19, -3.4, 'u']],
};
const QUIET = () => { const I = __skyInternals; for (const z of I.Jt) { z.dead = true; z.remove = true; } };
(async () => {
  const a = await open({ page: 'index.html', query: '&roofs=0' }), base = await a.page.evaluate(() => [__game.solids.length, __game.NAV.nodes.length, SKY_ROOF_TOWN.built]); await a.close();
  // gapTrick=0：見るのは「ふつうのジャンプで屋根をつなげるか」。この走者は段の手前で 0.13 秒おきに押すので、決め技（12/24 夜から既定・早めの押しを縁まで持ち越す）が
  // 石段を登る代わりに横の隙間へ跳び、「町を横切る」が 24 回中 13 回になる（12/25、docs/OLD_CHECKS_2026-12-24.md の 2 章）
  const b = await open({ page: 'index.html', query: '&roofs=1&gapTrick=0&gapAuto=0' });   // 屋根の形を測る：縁で自分で押す走者なので、走るだけの跳びと、一緒に入る落下の守り（keep60）は切る（12/25）
  try {
    const now = await b.page.evaluate(() => [__game.solids.length, __game.NAV.nodes.length, SKY_ROOF_TOWN.built]); console.log('箱・点・屋根', JSON.stringify(base), '→', JSON.stringify(now)); assert.equal(base[2], 0); assert.equal(now[2], 7);
    const d = await open({ page: 'index.html' }); assert.equal(await d.page.evaluate(() => SKY_ROOF_TOWN.built), 2, '既定は町の家 2 軒だけ'); await d.close();
    const roofs = await b.page.evaluate(q => { const quiet = eval('(' + q + ')'), g = __game, I = __skyInternals, c = I.c, r = g.debug.renderer; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9; const out = [];
      const stop = () => { for (const k of Object.keys(I.keys)) I.keys[k] = false; }, put = (x, y, z, yaw) => { stop(); c.pos.set(x, y, z); c.vel.set(0, 0, 0); c.state = 'normal'; c.ledge = c.hook = null; c.h = 1.75; c.slideBuf = c.jumpBuf = 0; c.yaw = yaw; c.onGround = true; c.invuln = 1e9; c.lastGround.set(x, y, z); };
      for (const f of SKY_ROOF_TOWN.ROOFS) { const x = f.ridge === 'x', mid = x ? (f.z0 + f.z1) / 2 : (f.x0 + f.x1) / 2, along = x ? (f.x0 + f.x1) / 2 : (f.z0 + f.z1) / 2, a0 = x ? f.z0 : f.x0, P = (a, y) => x ? [along, y, a] : [a, y, along], yaw = x ? Math.PI : -Math.PI / 2;
        put(...P(a0 + .35, f.y + .3), yaw); let t = 0, top = 0; for (; t < 180 && (x ? c.pos.z : c.pos.x) < mid; t++) { quiet(); I.keys.KeyW = true; g.advance(1 / 60); top = Math.max(top, c.pos.y); } const up = +(top - f.y).toFixed(2), sec = +(t / 60).toFixed(2);
        put(...P(mid + .7, f.y + f.h), yaw); for (let i = 0; i < 30; i++) { quiet(); g.advance(1 / 60); } const s0 = { ...c.pos }; for (let i = 0; i < 90; i++) { quiet(); g.advance(1 / 60); } const creep = +Math.hypot(c.pos.x - s0.x, c.pos.z - s0.z).toFixed(2);
        const ready = skySlopeSlide?.canStart?.(); I.keys.KeyW = true; for (let i = 0; i < 6; i++) { quiet(); g.advance(1 / 60); } I.keys.KeyC = true; c.crouchPressed = true; let slid = false, v = 0; for (let i = 0; i < 50; i++) { quiet(); g.advance(1 / 60); if (c.state === 'slide') { slid = true; v = Math.max(v, Math.hypot(c.vel.x, c.vel.z)); } } stop();
        const top2 = g.NAV.nodes.filter(n => n.x > f.x0 && n.x < f.x1 && n.z > f.z0 && n.z < f.z1 && n.y > f.y + f.h * .55 && n.y <= f.y + f.h + .1).length;
        out.push({ id: f.id, up, sec, creep, ready, slid, v: +v.toFixed(1), navTop: top2 }); }
      return out; }, QUIET.toString());
    for (const r of roofs) console.log(JSON.stringify(r));
    const lines = await b.page.evaluate(({ LINES, RUNS, q }) => { const quiet = eval('(' + q + ')'), g = __game, I = __skyInternals, c = I.c, out = {}; let seed = 20261222; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1, stop = () => { for (const k of Object.keys(I.keys)) I.keys[k] = false; };
      const floor = (x, z, y) => I.near(x - .1, z - .1, x + .1, z + .1).some(s => s.solid && !s.off && x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ && s.maxY <= y + .5 && s.maxY >= y - .6);
      for (const [name, pts] of Object.entries(LINES)) { const secs = [], cut = []; let slides = 0, jumps = 0;
        for (let r = 0; r < RUNS; r++) { stop(); g.GAME.t = 5; // 2 分で終わらせない
          const [x0, z0, , y0 = 8.02] = pts[0]; c.pos.set(x0 + sym() * .4, y0, z0 + sym() * .4); c.vel.set(0, 0, 0); c.state = 'normal'; c.h = 1.75; c.onGround = true; c.invuln = 1e9; c.lastGround.copy(c.pos); const ahead = .5 + rnd() * 1.1; let k = 1, t = 0, idle = 0, js = g.stats.jumps;
          const p1 = pts[1]; c.yaw = Math.atan2(-(p1[0] - c.pos.x), -(p1[1] - c.pos.z)) + sym() * .1;
          for (; t < 60 * 24 && k < pts.length; t++) { quiet(); const [x, z, how] = pts[k], dx = x - c.pos.x, dz = z - c.pos.z, d = Math.hypot(dx, dz); const want = Math.atan2(-dx, -dz), e = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); c.yaw += Math.max(-.09, Math.min(.09, e)); I.keys.KeyW = true;
            if (c.onGround && !floor(c.pos.x - Math.sin(c.yaw) * ahead, c.pos.z - Math.cos(c.yaw) * ahead, c.pos.y)) { c.jumpBuf = .1; I.keys.KeyC = false; }
            if (how === 'u' && c.onGround && d < 3 && t % 8 === 0) c.jumpBuf = .1; if (c.state === 'ledge' && t % 10 === 0) c.jumpBuf = .1;
            if (c.state === 'slide') slides++; if (d < .9) { if (how === 's') { I.keys.KeyC = true; c.crouchPressed = true; } k++; } if (c.pos.y < 6) break; if (I.keys.KeyC && c.state !== 'slide' && ++idle > 6) { I.keys.KeyC = false; idle = 0; } g.advance(1 / 60); }
          jumps += g.stats.jumps - js; if (k >= pts.length) secs.push(+(t / 60).toFixed(1)); else cut.push(k + '@' + [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)).join(',')); }
        out[name] = { ok: secs.length, of: RUNS, sec: secs.sort((a, b) => a - b)[secs.length >> 1], slides: +(slides / RUNS / 60).toFixed(2), jumps: +(jumps / RUNS).toFixed(1), cut: cut.slice(0, 5) }; }
      stop(); return out; }, { LINES, RUNS, q: QUIET.toString() });
    console.log(JSON.stringify(lines, null, 1)); assert.deepEqual(b.errors, []);
    for (const r of roofs) { assert.ok(r.navTop >= 2, r.id + ' 棟に経路の点が無い'); assert.ok(r.up > .8, r.id + ' 棟まで上がれない'); assert.ok(r.creep < .05, r.id + ' 立っていて滑る'); assert.ok(r.slid, r.id + ' 滑れない'); }
    for (const [n, l] of Object.entries(lines)) assert.ok(l.ok >= l.of * .75, n);
  } finally { await b.close(); }
  console.log('PASS roof-town');
})().catch(e => { console.error(e); process.exit(1); });
