// node bench/rule-flags-browser.cjs — 12/13 の抜け道の直し（docs/EXPLOITS_2026-12-13.md）を実ゲームで確かめる
//  1) 決まりを変える URL の切り替え（?hangChase=0）を付けたページの記録は channel:dev・ruleFlags 付きで送られる。見た目だけの切り替えは付かない
//  2) 落ちて戻った後の 3 秒の無敵の間にもう一度落ちると、ライフが減る（前は減らず、無敵のまま落ち続けられた）。
//     12/22 からノーマルの 1 回めは命綱（fall-save.js）が助ける＝ライフは減らない。助かった直後の無敵の間に落ちても、2 回めからは減る
const assert = require('assert');
const { open } = require('../tools/temple/harness.cjs');
const PORT = +process.env.PORT || 8893;
const sent = async (query, port) => {
  const h = await open({ page: 'index.html', port, difficulty: 'normal', query });
  const bodies = [];
  h.page.on('request', r => { if (r.method() === 'POST' && /workers\.dev\/runs/.test(r.url())) bodies.push(JSON.parse(r.postData() || '{}')); });
  await h.page.waitForFunction(() => window.skyRunRecording?.submit);
  // 検査のページ（?challengeDebug=1）は送らない決まりなので、この 1 件だけ送れる状態にする
  await h.page.evaluate(() => { try { window.skyChallenge.debug = false; } catch {} __game.S.sendLog = true; });
  await h.page.evaluate(() => window.skyRunRecording.submit({ v: 1, at: new Date().toISOString(), t: 1, reason: 'caught', kind: 'map', channel: 'production',
    challenge: { id: 'normal', version: window.skyRankedRules.version }, score: { total: 1 } }));
  for (let i = 0; i < 50 && !bodies.length; i++) await new Promise(r => setTimeout(r, 100));
  return { h, body: bodies[0] };
};
(async () => {
  let { h, body } = await sent('&hangChase=0&lang=ja', PORT);
  assert.ok(body, '記録が送られた');
  assert.strictEqual(body.channel, 'dev', '?hangChase=0 の記録は channel:dev');
  assert.deepStrictEqual(body.ruleFlags, ['challengeDebug', 'hangChase'], '検査のページの ?challengeDebug=1 と ?hangChase=0');
  assert.deepStrictEqual(h.errors, []);

  // 2) 落ちて戻った直後にもう一度落ちる（テレポートで縁の外へ出す）
  const r = await h.page.evaluate(() => {
    const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
    let x1 = -1e9; for (const n of g.NAV.nodes) x1 = Math.max(x1, n.x);
    g.startGame(); for (let i = 0; i < 60; i++) g.frameOnce(1 / 60);
    const rows = [{ life: c.life }];
    for (let k = 0; k < 4; k++) {
      g.placeAt({ x: x1 + 6, y: Math.max(1, c.pos.y), z: c.pos.z, yaw: 0 });
      const f0 = g.stats.falls, s0 = g.stats.fallSaves || 0, before = +(c.invuln - g.time).toFixed(2);
      // 落ちて戻るか、命綱で町へ降りるまで
      for (let i = 0; i < 400 && g.stats.falls === f0 && !((g.stats.fallSaves || 0) > s0 && !window.skyFallSave.flying) && !g.GAME.over; i++) g.frameOnce(1 / 60);
      rows.push({ life: c.life, falls: g.stats.falls, saves: g.stats.fallSaves || 0, before, after: +(c.invuln - g.time).toFixed(2) });   // before・after：無敵の残り（落とす前・戻った後）
    }
    return rows;
  });
  console.log('落ちるたびのライフ・無敵の残り（秒）', JSON.stringify(r));
  const [start, saved, second, third, fourth] = r;
  assert.ok(saved.saves === 1 && saved.falls === 0 && saved.life === start.life, 'ノーマルの 1 回めは命綱で助かり、ライフは減らない');
  assert.ok(second.before > .5, '命綱の後の無敵の間に、もう一度落とせている');
  assert.ok(second.saves === 1 && second.falls === 1 && second.life === start.life - 1, '命綱は 1 回だけ。無敵の間でも、2 回めはライフが 1 減る');
  assert.ok(second.after > 2.5, '戻った後は 3 秒の無敵');
  assert.ok(third.before > 2.5 && third.life === second.life - 1, '戻った後の無敵の間にもう一度落ちたら、ライフが減る');
  assert.strictEqual(fourth.life, third.life - 1, '続けて落ちても毎回減る');
  await h.close();

  // 見た目だけの切り替え・公開先が足す知らない名前は、ふつうの記録のまま
  ({ h, body } = await sent('&mood=dusk&tag=portal', PORT + 1));
  // 検査のページは ?challengeDebug=1 が付くので、それ以外（見た目・知らない名前）が数えられていないことを見る
  assert.ok(body, '記録が送られた');
  assert.deepStrictEqual(body.ruleFlags, ['challengeDebug'], '見た目の切り替え・公開先が足す名前は数えない');
  await h.close();
  console.log('rule-flags-browser ok');
})().catch(e => { console.error(e); process.exit(1); });
