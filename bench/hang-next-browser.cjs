// ジャンプで次の取っ手へ（12/12、ledge-hang.js の NEXT、docs/HANG_NEXT_2026-12-12.md）を、実ゲームの物理で確かめる。
//   node bench/hang-next-browser.cjs            （旧市街と寺。?hangNext=0 の前の作りと並べる）
// 道の最初の取っ手の 3 か所（左の端・真ん中・右の端）にぶら下がり、パッドを使わずにジャンプだけを押す：
//   tap    ＝0.15 秒おきに連打（跳んでいる間の押しを覚えて、着いた瞬間に次へ）
//   slow   ＝0.6 秒おきに 1 回
//   thumb  ＝連打しながら、親指が前 ±70° の範囲でふらつく・ときどきスライドボタンに触れる（スマホの押し間違い）
// 合格：全部が上の床に立つ（8 秒以内）・途中で落ちない。寺の塔は 1 層 1.7 秒以内（連打、最初の押しから。前は横に倒して伝い 1.35〜2.9 秒）。
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
const setup = () => {
  const g = __game, I = __skyInternals, c = I.c;
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); c.life = 99; c.invuln = 1e9;
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
};
const climb = ({ hold, top, mode, where, seed }) => {
  const g = __game, I = __skyInternals, c = I.c, H = skyLedgeHang, inp = I.inputState, dt = 1 / 120;
  for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 0; g.GAME.over = false;
  let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const h = H.holds.find(q => q.id === hold), s = where === 'a' ? 0 : where === 'b' ? h.len : h.len / 2;
  const p = H.place(h, s); g.placeAt({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(h.n.x, h.n.z) }); c.vel.set(0, 0, 0);
  H.grabAt(hold, s); const y0 = c.pos.y, every = mode === 'slow' ? .6 : .15, seen = [hold];
  let t = 0, next = .2, fell = false, done = null, slide = 0;
  Object.assign(inp, { on: false, x: 0, y: 0, slideHeld: false });
  for (let i = 0; i < 8 * 120; i++) {
    c.invuln = 1e9; c.life = 99; t += dt;
    if (t >= next) { next += every; c.jumpBuf = .15;
      if (mode === 'thumb') { const a = (rnd() - .5) * Math.PI * 7 / 9, m = .4 + rnd() * .6; Object.assign(inp, { on: true, x: Math.sin(a) * m, y: -Math.cos(a) * m }); if (rnd() < .2) slide = .08; } }
    inp.slideHeld = slide > 0; slide -= dt;
    g.advance(dt);
    const now = H.current()?.hold.id; if (now && seen[seen.length - 1] !== now) seen.push(now);
    if (c.onGround && c.pos.y > top - .15) { done = +(t - .2).toFixed(2); break; }   // 最初の押し（0.2 秒）から
    if (!H.current() && !H.active() && c.state === 'normal' && c.pos.y < y0 - .5) { fell = true; break; }
  }
  Object.assign(inp, { on: false, x: 0, y: 0, slideHeld: false });
  return { done, fell, seen: seen.join('>'), stats: { nexts: H.stats.nexts, none: H.stats.nextNone, queued: H.stats.queued } };
};
const TOWN = [['北の倉', 'fw-sill', 8.6], ['西の塔', 'tw-sill', 13], ['東の橋', 'br-ledge', 12], ['北東の家', 'ne-sill', 11.4]];
const TEMPLE = [['塔 初層（正面）', 'pg1-rim', 7.6], ['塔 初層（西の端）', 'pg1-rim-w', 7.6], ['塔 初層（東の端）', 'pg1-rim-e', 7.6],
  ['塔 二層（正面）', 'pg2-rim', 10.6], ['塔 二層（北の端）', 'pg2-rim-n', 10.6], ['塔 二層（南の端）', 'pg2-rim-s', 10.6],
  ['塔 三層（正面）', 'pg3-rim', 13.6], ['塔 三層（西の端）', 'pg3-rim-w', 13.6], ['塔 三層（東の端）', 'pg3-rim-e', 13.6], ['塔の頂', 'pg-top-eave', 17.0]];
(async () => {
  const report = {};
  for (const [page, list, port] of [['index.html', TOWN, 8991], ['temple.html', TEMPLE, 8993]]) {
    const a = await open({ page, port, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0' }), b = await open({ page, port: port + 1, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hangNext=0' });
    await a.page.evaluate(setup); await b.page.evaluate(setup);
    for (const [name, hold, top] of list) {
      const rows = [];
      for (const mode of ['tap', 'slow', 'thumb']) for (const where of ['a', 'm', 'b']) for (const seed of mode === 'thumb' ? [1, 2, 3] : [1]) rows.push({ mode, where, seed, ...await a.page.evaluate(climb, { hold, top, mode, where, seed }) });
      const old = []; for (const where of ['a', 'm', 'b']) old.push({ where, ...await b.page.evaluate(climb, { hold, top, mode: 'tap', where, seed: 1 }) });
      const bad = rows.filter(q => q.done == null || q.fell), tap = rows.filter(q => q.mode === 'tap').map(q => q.done), slowest = Math.max(...tap.map(x => x ?? 99));
      report[name] = { tap, slow: rows.filter(q => q.mode === 'slow').map(q => q.done), thumb: rows.filter(q => q.mode === 'thumb').map(q => q.done), old: old.map(q => q.done ?? (q.fell ? '落' : '×')), path: rows[0].seen };
      check(!bad.length, `${name}：ジャンプだけで上の床へ（連打・ゆっくり・親指のふらつき＋スライドの押し間違い、${rows.length} 回）・落ちない`,
        `連打 ${tap.join('/')} 秒（前 ${report[name].old.join('/')}）${bad.length ? ' 失敗 ' + JSON.stringify(bad.slice(0, 2)) : ''} ${rows[0].seen}`);
      if (/^塔 /.test(name)) check(slowest <= 1.7, `${name}：連打で 1.7 秒以内`, `${tap.join('/')} 秒`);
    }
    const errs = [...a.errors, ...b.errors]; await a.close(); await b.close();
    check(!errs.length, page + '：ページのエラーなし', errs.slice(0, 3).join(' / '));
  }
  if (process.env.OUT) require('node:fs').writeFileSync(process.env.OUT, JSON.stringify(report, null, 1));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nhang-next-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
