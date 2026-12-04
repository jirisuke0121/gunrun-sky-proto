// 暁鐘の寺：開幕（輸送機→パラグライダー）に付いてくる演出が寺でも出るかの確認（旧市街と同じ部品）。
//   1. 滑空中に城の鐘が1回鳴る（dawn.js の descentBell）。
//   2. 着地のあと、最初の補給の直前に輸送機が頭上を越える（weapon-drops.js → skyParaglider.flyover）。
//   3. 頭上の狭い所（五重塔の初層の縁：真上に二層の床）でクリア：吊り上げず、輸送機が通る場面になる。
//   node tools/temple/opening-check.cjs
const assert = require('node:assert/strict');
const { open } = require('./harness.cjs');
(async () => {
  const { page, errors, close } = await open({ query: '&paraglider=1&lang=ja', viewport: { width: 844, height: 390 } });
  const r = await page.evaluate(async () => {
    const G = window.__game, g = window.__skyInternals, P = window.skyParaglider, T = window.SKY_TEMPLE, out = { phase0: P.phase };
    const tick = async n => { for (let i = 0; i < n; i++) { G.P.invuln = 999; G.frameOnce(1 / 60); if (i % 10 === 0) await new Promise(r => requestAnimationFrame(r)); } };
    for (let i = 0; i < 60 * 25 && P.phase !== 'off'; i++) { G.P.invuln = 999; G.frameOnce(1 / 60); if (P.phase === 'glide' && !out.glided) out.glided = true; if (i % 30 === 0) await new Promise(r => requestAnimationFrame(r)); }
    out.landed = P.phase === 'off'; out.descentBell = !!window.skyDawn?.state?.descentBell;
    // 追手を遠ざけて、補給（10 秒ごと）の直前まで進める
    for (const e of g.Jt) e.pos.set(e.pos.x, e.pos.y - 200, e.pos.z);
    for (let i = 0; i < 60 * 11 && !out.flyover; i++) { G.P.invuln = 999; for (const e of g.Jt) if (!e.dead) e.pos.y = -200; G.frameOnce(1 / 60); if (P.picking) out.flyover = +g.z.t.toFixed(2); if (i % 30 === 0) await new Promise(r => requestAnimationFrame(r)); }
    // 3. 頭上の狭い所でクリア
    await tick(60 * 9);
    const [x, y, z] = T.at(...T.snap([66, 28.4, 4.6])); G.placeAt({ x, y: y + .05, z, yaw: 0 }); await tick(20);
    out.overhead = (() => { const h = g.raycast(G.P.pos.x, G.P.pos.y + 1.9, G.P.pos.z, 0, 1, 0, 30); return h ? +h.t.toFixed(2) : null; })();
    g.z.t = 119.9; out.plane = false; out.hoisted = false; out.heli = false; out.seal = null;
    for (let n = 0; n < 60 * 10 && G.mode === 'play'; n++) { G.frameOnce(1 / 60); if (n % 10 === 0) await new Promise(r => requestAnimationFrame(r));
      if (P.picking) out.plane = true; if (window.skyClearScene?.hoisting?.()) out.hoisted = true; if (window.skyClearScene?.helicopter?.()?.visible) out.heli = true; const sb = document.querySelector('#dawnSeal b'); if (sb && !out.seal) out.seal = sb.textContent; }
    out.reason = g.z.reason; out.overT = +g.z.overT.toFixed(2);
    return out;
  });
  console.log(JSON.stringify(r)); await close();
  assert.equal(r.phase0, 'plane'); assert.ok(r.glided && r.landed, '滑空して着地');
  assert.ok(r.descentBell, '滑空中に城の鐘'); assert.ok(r.flyover > 7 && r.flyover <= 10, '最初の補給の直前に輸送機が頭上を越える');
  assert.equal(r.reason, 'time'); assert.ok(r.overhead != null && r.overhead < 6, '頭上が狭い所で試している');
  assert.ok(r.plane && !r.hoisted, '狭い所では吊り上げず、輸送機が通る'); assert.equal(r.seal, '夜を越えた'); assert.ok(r.overT > 3.9 && r.overT < 4.6, '輸送機の場面は約4.2秒');
  assert.deepEqual(errors, []); console.log('PASS temple opening extras');
})().catch(e => { console.error(e); process.exit(1); });
