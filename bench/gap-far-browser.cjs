// 広い隙間・高台の決め技（12/26 から既定、docs/GAP_FAR_2026-12-26.md）を実ゲームで：node bench/gap-far-browser.cjs
const { open } = require('../tools/temple/harness.cjs'), path = require('node:path'); let bad = 0; const ok = (v, m) => { console.log(v ? 'ok  ' : 'NG  ', m); if (!v) bad++; };
const Q = '&paraglider=0&campRush=0&returnRush=0&loopRush=0&fallSave=0&autoDodge=0';
// s：{ from, dir, press（縁の何 m 手前で押すか。-1＝縁で止まって 0.6 秒押し付けてから） }
const run = (page, s) => page.evaluate(s => { const g = __game, c = g.P, F = skyFlowVault, I = __skyInternals; I.Ut.ctx = null; const l = Math.hypot(...s.dir), d = [s.dir[0] / l, s.dir[1] / l]; let edge = 9; for (let k = .1; k < 9; k += .05) if (F.world.top(s.from[0] + d[0] * k, s.from[2] + d[1] * k, s.from[1] - .35, s.from[1] + .3) === null) { edge = k; break; }
  VAULT.start({ from: s.from, dir: s.dir, edge, sec: 9 }, { press: -1, fast: true }); const falls = g.stats.falls || 0, tr = g.stats.gapTricks || 0, clips = new Set(); let pressed = -1, land = null, light = false, show = false;
  for (let k = 0; k < 260; k++) { const gone = (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1]; if (pressed < 0 && (s.press < 0 ? k > 70 : edge - gone <= s.press)) { light = F.ready; show = !!F.farNext; pressed = k; c.jumpBuf = I.U.jumpBuffer || .15; }
    VAULT.one(false); const P = F.pose(); if (P) clips.add(P.kind); if (pressed >= 0 && !F.active && (g.stats.gapTricks || 0) > tr && !land) land = { at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)), k, inv: c.invuln > I.ceRef() }; if (land && k - land.k > 30) break; }
  return { edge: +edge.toFixed(2), light, show, land, clips: [...clips], falls: (g.stats.falls || 0) - falls, last: F.last, why: F.gapWhy }; }, s);
(async () => {
  const a = await open({ page: 'index.html', port: 8886, difficulty: 'normal', query: Q }); await a.page.addScriptTag({ path: path.join(__dirname, '../tools/vault/runner.js') });
  const roof = r => r.land && Math.abs(r.land.at[1] - 8.6) < .05 && r.land.at[0] > 18.8 && r.falls === 0;
  let r = await run(a.page, { from: [8.4, 8, -12.2], dir: [.97, -.24], press: 1.2 }); ok(roof(r) && r.clips.includes('gapSwan'), `中央屋上の北東の角 → 隣の白い屋根（走って押す） ${JSON.stringify(r.land)}`); ok(r.light && r.show, '押す前に、足元の輪と向こうの縁が光る'); ok(r.land?.inv, '着いた直後は噛まれない');
  r = await run(a.page, { from: [12.6, 8, -13.2], dir: [.93, -.36], press: -1 }); ok(roof(r), `同じ角に斜めに押し付けたまま押しても渡れる ${JSON.stringify(r.land)} ${r.why}`);
  r = await run(a.page, { from: [8.4, 8, -12.2], dir: [.97, -.24], press: 2.2 }); ok(roof(r), `早めに押したら、縁の手前まで走ってから跳ぶ ${JSON.stringify(r.land)}`);
  r = await run(a.page, { from: [-12, 8, -6], dir: [-1, 0], press: 1 }); ok(r.land && r.land.at[1] < 1 && r.clips.includes('gapSwanFlip') && r.falls === 0, `高台（8 m）から飛び込んで地面へ ${JSON.stringify(r.land)}`);
  r = await run(a.page, { from: [-10.5, 8, -8.35], dir: [1, 0], press: 1.1 }); ok(r.clips.includes('gapTuck') && !r.clips.some(k => /Swan/.test(k)), `いつもの溝は、いつもの低い前宙 ${r.clips}`);
  // 追手も同じ隙間を跳ぶ：屋根の上に人を置き、追手を角に置く
  //   ノーマルの追手は、時々わざと跳び損ねる（zombie-routing.js の LEAP_LOAD）ので 6 回試す
  const zs = []; for (let n = 0; n < 6; n++) zs.push(await a.page.evaluate(() => { const g = __game, c = g.P, I = __skyInternals; g.GAME.spawnT = g.GAME.surgeT = 1e9; I.Jt.length = 0; g.placeAt({ x: 21.5, y: 8.65, z: -17.5, yaw: 0 }); for (const k in g.keys) g.keys[k] = false; const e = g.spawnZombie({ x: 12.5, y: 8, z: -12.5 }) || g.zombies.at(-1); if (e?.pos) e.pos.set(12.5, 8.01, -12.5); let leap = null, t = 0; for (let k = 0; k < 60 * 14; k++) { c.invuln = I.ceRef() + 9; c.life = 3; g.advance(1 / 60); const q = g.zombies.find(o => !o.dead && o.pos.y > 8.4 && o.pos.x > 18.8); for (const o of g.zombies) if (o.act?.kind === 'leap' && Math.hypot(o.act.sx - o.act.tx, o.act.sz - o.act.tz) > 5) leap = [o.act.sx, o.act.sz, o.act.tx, o.act.tz].map(v => +v.toFixed(1)); if (q) { t = k / 60; break; } } return { leap, t: +t.toFixed(1), short: window.skyZombieRouting?.stats?.fellShort }; }));
  // 1 回までは跳ばなくてもよい（12/27：80 回ずつ数えると、追手は 1〜3% で別の道へ行く・湧き直す。公開中の版でも同じ）
  ok(zs.filter(z => z.leap).length >= 5 && zs.filter(z => z.t > 0 && z.t < 6).length >= 3, `追手も角から屋根へ跳んで来る ${JSON.stringify(zs.map(z => [z.t, z.short]))}`);
  ok(await a.page.evaluate(() => skyGapFar.added >= 150 && skyGapFar.skipped === 0), `追手の跳びの辺が全部足せている（地図を変えたら tools/gap/far-pairs.cjs） ${await a.page.evaluate(() => JSON.stringify({ added: skyGapFar.added, skipped: skyGapFar.skipped }))}`);
  ok(!a.errors.filter(e => !/ERR_|Failed to load|403/.test(e)).length, 'エラーなし'); await a.close();
  const b = await open({ page: 'index.html', port: 8887, difficulty: 'normal', query: Q + '&gapFar=0' }); await b.page.addScriptTag({ path: path.join(__dirname, '../tools/vault/runner.js') });
  ok(await b.page.evaluate(() => !window.skyGapFar && !SKY_VAULT.far), '?gapFar=0 では、表も技も入らない'); r = await run(b.page, { from: [8.4, 8, -12.2], dir: [.97, -.24], press: 1.2 }); ok(!r.clips.some(k => /Swan/.test(k)), '?gapFar=0 では飛び込まない'); await b.close();
  const t = await open({ page: 'temple.html', port: 8888, difficulty: 'normal', query: Q }); ok(await t.page.evaluate(() => skyGapFar.added >= 85 /* 12/27：使われていない塀をやめて 96 組、南の道を足して 90 組（前は 135 組） */ && skyGapFar.skipped === 0), `寺も辺が全部足せている ${await t.page.evaluate(() => skyGapFar.added)}`); await t.close();
  console.log(bad ? `NG ${bad}` : 'gap-far-browser OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
