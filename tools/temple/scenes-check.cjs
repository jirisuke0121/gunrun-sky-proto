// 暁鐘の寺：プレイ前後の演出（旧市街と同じ部品）の確認。
//   クリアの場面（clear-scene.js）：成功したランで、追手が焦げて崩れ、ヘリが来て走者を吊り上げ、結果画面が約7秒待つ。失敗は従来の1.4秒。
//   node tools/temple/scenes-check.cjs [出力フォルダ]   （写真を撮る。撮らないときはフォルダを省く）
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const { open } = require('./harness.cjs');
const outDir = process.argv[2] || null; if (outDir) fs.mkdirSync(outDir, { recursive: true });
(async () => {
  const results = {};
  // ── クリアの場面 ──
  for (const [name, spot, reason] of [['clear-kodo', [36, 52.5, 8.8], 'time'], ['clear-sanmon', [36, 5.8, 9.6], 'time'], ['lost', [36, 52.5, 8.8], 'dead']]) {
    const { page, errors, close } = await open({ difficulty: 'normal', query: '&lang=ja', viewport: { width: 844, height: 390 } });
    const r = await page.evaluate(async ([spot, reason]) => {
      const G = window.__game, g = window.__skyInternals, T = window.SKY_TEMPLE; window.__hold = true; G.P.invuln = 999;
      const [x, y, z] = T.at(...T.snap(spot)); G.placeAt({ x, y: y + .05, z, yaw: 0 });
      for (let k = 0; k < 20; k++) { G.frameOnce(1 / 60); await new Promise(r => requestAnimationFrame(r)); }
      const roof = G.P.pos.y, live = g.Jt.filter(e => !e.dead); live.slice(0, 3).forEach((e, i) => e.pos.set(G.P.pos.x + 2 + i, G.P.pos.y, G.P.pos.z));
      if (reason === 'time') g.z.t = 119.9; else for (let k = 0; k < 10 && !g.z.over; k++) { G.P.invuln = -1; G.hurtPlayer(live[0]); }
      const out = { classOn: false, burnt: 0, heli: false, hoisted: false, seal: null, top: roof };
      let n = 0;
      for (; n < 60 * 10 && G.mode === 'play'; n++) {
        G.frameOnce(1 / 60); await new Promise(r => requestAnimationFrame(r));
        if (document.documentElement.classList.contains('sky-clear-scene')) out.classOn = true;
        out.burnt = Math.max(out.burnt, g.Jt.filter(e => e.dawnBurn?.length).length);
        if (window.skyClearScene?.helicopter?.()?.visible) out.heli = true; if (window.skyClearScene?.hoisting?.()) out.hoisted = true;
        const s = document.querySelector('#dawnSeal b'); if (s && !out.seal) out.seal = s.textContent;
        if (G.mode === 'play') out.top = Math.max(out.top, G.P.pos.y);
      }
      out.overT = +g.z.overT.toFixed(2); out.reason = g.z.reason; out.lifted = +(out.top - roof).toFixed(2); out.mode = G.mode;
      return out;
    }, [spot, reason]);
    results[name] = { ...r, errors: errors.slice(0, 3) };
    await close();
  }
  console.log(JSON.stringify(results, null, 1));
  const a = results['clear-kodo'], b = results['clear-sanmon'], l = results.lost;
  assert.equal(a.reason, 'time'); assert.ok(a.classOn && a.heli && a.seal === '夜を越えた', 'クリアで場面・ヘリ・成功の印');
  assert.equal(a.mode, 'over'); assert.ok(a.hoisted && a.lifted > 4, '講堂の棟から吊り上げ（頭上が空いている）'); assert.ok(a.overT > 6.5 && a.overT < 7.5, '結果まで約7秒');
  assert.ok(b.classOn && b.hoisted, '山門の楼の棟でも吊り上げ（頭上のフックの点は当たりが無いので邪魔しない）');
  assert.notEqual(l.reason, 'time'); assert.ok(!l.classOn && !l.heli && !l.seal, '失敗（捕まった）では場面を出さない');
  for (const k in results) assert.deepEqual(results[k].errors, [], k + ' のエラー');
  console.log('PASS temple clear scene');
})().catch(e => { console.error(e); process.exit(1); });
