// 描く前の行列の計算で、見えない枝を飛ばす直し（three-core.js の skyMatrix、12/24、docs/DEVICE_FPS_2026-12-24.md）：
//   (1) 走っている間（7 コマに 1 回）、描かれる側（見えている）の部品の行列が、全部を計算した場合と 1 ビットも違わない（見えなかった物が見えたコマも含む）
//   (2) 計算する数が減っている・?hiddenMatrix=1 では前のまま全部計算する
//   (3) 隠した枝を動かしてから見せると、そのコマで正しい所に描かれる（隠れている間は止まっている）
//   node bench/hidden-matrix-browser.cjs [秒=12]
const assert = require('node:assert/strict'); const { serve, launch } = require('../tools/entry/browser.cjs'), { open } = require('../tools/device-fps/same-run.cjs');
const SECONDS = +process.argv[2] || 12;
const run = ({ seconds }) => {
  const g = __game, r = g.debug.renderer, scene = g.debug.scene, real = r.render, player = window.__sameRun(1), Base = Object.getPrototypeOf(Object.getPrototypeOf(scene)), work = Base.updateMatrixWorld; let count = 0, frames = 0, checks = 0, counted = 0, visible = 0, woke = 0, total = 0, bad = null; const was = new Set();
  Base.updateMatrixWorld = function (f) { count++; return work.call(this, f); };
  const list = () => { const out = []; (function walk(o) { if (!o.visible) return; out.push(o); for (const c of o.children) walk(c); })(scene); return out; };
  // 比べるのは、行列を計算した直後・描く前のフックの前（フックの中で大きさを変える部品は、前から次のコマで反映される）。全部を計算し直すと隠れた物も新しくなって
  // しまうので、比べるのは 7 コマに 1 回だけ＝その間に隠れた物は古くなっている。
  const usual = scene.onBeforeRender; let check = false;
  scene.onBeforeRender = function (...q) {
    if (check) {
      const now = list(), kept = now.map(o => Float64Array.from(o.matrixWorld.elements)); visible += now.length; checks++; for (const o of now) if (!was.has(o)) woke++; was.clear(); for (const o of now) was.add(o);
      const n = count; scene.updateMatrixWorld(true); count = n; now.forEach((o, i) => { const e = o.matrixWorld.elements; for (let k = 0; k < 16; k++) if (e[k] !== kept[i][k] && !bad) bad = { frame: frames, name: o.name || o.type, parent: o.parent?.name || o.parent?.type, k, was: kept[i][k], now: e[k] }; });
    }
    return usual?.apply(this, q);
  };
  r.render = function (s, c) { if (s !== scene) return real.call(this, s, c); check = frames % 7 === 0; count = 0; real.call(this, s, c); if (!check) { total += count; counted++; } frames++; };
  for (let i = 0; i < seconds * 30 && !g.GAME.over; i++) { player.press(i / 30); g.frameOnce(1 / 30); window.__vclock.step(1000 / 30); }
  player.stop(); r.render = real; scene.onBeforeRender = usual;
  // (3)
  const Group = __skyInternals.Geom.Group, a = new Group(), b = new Group(); a.add(b); b.position.x = 2; scene.add(a); real.call(r, scene, g.debug.camera); const x0 = b.matrixWorld.elements[12];
  a.visible = false; a.position.x = 5; real.call(r, scene, g.debug.camera); const x1 = b.matrixWorld.elements[12]; a.visible = true; real.call(r, scene, g.debug.camera); const x2 = b.matrixWorld.elements[12]; a.visible = false; a.position.x = 9; real.call(r, scene, g.debug.camera);
  const hook = scene.onBeforeRender; scene.onBeforeRender = function (...q) { hook?.apply(this, q); a.visible = true; }; real.call(r, scene, g.debug.camera); const x3 = b.matrixWorld.elements[12]; scene.onBeforeRender = hook; scene.remove(a); Base.updateMatrixWorld = work;
  let nodes = 0; scene.traverse(() => nodes++);
  return { frames, bad, woke, checks, visible: Math.round(visible / checks), worked: Math.round(total / counted), nodes, x: [x0, x1, x2, x3], draws: window.__draws };
};
(async () => {
  const server = await serve(+process.env.PORT || 23144), browser = await launch();
  try {
    for (const map of ['index.html', 'temple.html']) for (const query of ['', '&hiddenMatrix=1']) {
      const { page, context, errors, start } = await open(browser, server.url, { map, query, realRender: true }); await start(); const r = await page.evaluate(run, { seconds: SECONDS });
      console.log(`${map}${query}：コマ ${r.frames}（比べた ${r.checks}）・違い ${r.bad ? JSON.stringify(r.bad) : 'なし'}・部品 ${r.nodes}（見える ${r.visible}）・計算した数 ${r.worked}・新しく見えた物 ${r.woke}・見せ直し ${r.x.join('/')}・描画命令 ${r.draws}`);
      assert.equal(r.bad, null); assert.ok(r.frames > 100 && r.checks > 20 && r.woke > r.visible + 20); assert.deepEqual(r.x, query ? [2, 7, 7, 11] : [2, 2, 7, 11]); assert.deepEqual(errors, []);
      if (query) assert.ok(r.worked > r.nodes * .5); else assert.ok(r.worked < r.visible * 1.1); await context.close();
    }
  } finally { await browser.close(); server.stop(); }
  console.log('PASS hidden-matrix');
})().catch(e => { console.error(e); process.exit(1); });
