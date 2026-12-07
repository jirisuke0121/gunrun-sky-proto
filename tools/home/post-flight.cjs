// ホームのマップ一覧の「見渡しの動画」を、今の見た目で撮り直す（12/07、docs/TONIGHT_POST_2026-12-07.md 2 章）。
// 実ゲームの描画・夜（ハードの開始直後＝深い夜）・人と追手・拾い物は写さない。カメラを飛ばして 1 コマずつ撮る（世界は止めたまま）。
// 1 マップ 3 カット。どれも斜め上からの中くらいの距離（近すぎず離れすぎず）で、マップの西 → 中央 → 東を順に流す。
//   node tools/home/post-flight.cjs <出力フォルダ>          → <出力フォルダ>/<マップ>/f0001.png …（960×540、24 コマ/秒）
//   python3 tools/home/post-video.py <出力フォルダ>          → assets/lobby/post/<マップ>.mp4 と <マップ>.webp（止め絵）
//   ONLY=old-town か temple で片方だけ。PREVIEW=5 で各カット 5 コマだけ撮る（道を試すとき）。CUTS='[{"keys":[[目,先],...],"fov":66,"seconds":2.6}]' で道を試す。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
const FPS = 24, SIZE = { width: 960, height: 540 };

// 旧市街はゲームの座標（x 東・y 高さ・z 南）、寺は寺の座標（東・北・高さ。SKY_TEMPLE.at で直す）。keys は [目の位置, 見る先] の列。
// どのカットも「屋根から 10〜15 m 上・見下ろし 30〜40°」で、走る道（屋根・梁・鳥居の列）が続いて見える距離。カメラは道に沿って横へ流す。
// 合否（1 コマずつ）：つながった足場・仕掛けが 3 つ以上見える／1 枚の壁が画面の 1/3 を占めない／マップが画面の半分より小さくならない。
const MAPS = {
  'old-town': { page: 'index.html', cuts: [
    { keys: [[[-72, 20, 24], [-58, 5, 0]], [[-48, 18.5, 24], [-36, 5, -3]]], fov: 62, seconds: 2.7 },   // 西の町：梁と屋根の道。奥に城
    { keys: [[[-28, 21, 28], [-4, 7, 2]], [[-4, 19, 27], [10, 7, -4]]], fov: 62, seconds: 2.8 },        // 中央の屋上：溝・石段・渡り
    { keys: [[[10, 21, 26], [22, 9, -6]], [[36, 20, 24], [42, 8, -8]]], fov: 62, seconds: 2.8 },        // 東：長い斜面・塔・張り出した板の道。奥に城
  ] },
  temple: { page: 'temple.html', cuts: [
    { keys: [[[-16, 4, 19], [0, 26, 2]], [[6, 3, 18], [20, 28, 3]]], fov: 62, seconds: 2.7 },           // 雲の池・鐘楼・西の院
    { keys: [[[12, 3, 20], [30, 30, 4]], [[30, 2, 19], [43, 32, 4]]], fov: 62, seconds: 2.7 },          // 回廊の屋根・金堂の庭の灯籠。奥に五重塔
    { keys: [[[44, 58, 19], [60, 44, 5]], [[56, 58, 19], [70, 40, 7]]], fov: 62, seconds: 2.7 },        // 鳥居の列・大鳥居・五重塔
  ] },
};
const HIDE = ['JUMP item drops', 'DASH pickups and effects', 'Parkour weapon supplies', 'Rescue target mark', 'Unity human held weapon'];
const only = process.env.ONLY ? process.env.ONLY.split(',') : null, trial = process.env.CUTS ? JSON.parse(process.env.CUTS) : null, preview = +process.env.PREVIEW || 0;

// 通る点をなめらかにつなぐ（Catmull-Rom。点が 2 つなら直線）
function spline(points, u) {
  const n = points.length - 1; if (n < 1) return points[0];
  const f = Math.min(n - 1e-9, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
  const p = k => points[Math.min(n, Math.max(0, k))];
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
function shot(cut, u) {
  return { eye: spline(cut.keys.map(k => k[0]), u), look: spline(cut.keys.map(k => k[1]), u), fov: cut.fov || 66 };
}

(async () => {
  for (const [id, map] of Object.entries(MAPS)) {
    if (only && !only.includes(id)) continue;
    const { page, errors, close } = await open({ page: map.page, difficulty: 'hard', query: '&paraglider=0', viewport: SIZE });
    await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
    await page.evaluate(HIDE => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60);
      s.ue.traverse(o => { if (o.isSkinnedMesh) o.visible = false; }); s.ue.traverse(o => { if (o.name === 'Unity challenge human') o.visible = false; });
      s.ue.traverse(o => { if (HIDE.includes(o.name) || o.isSprite) o.visible = false; });
      for (const cv of document.querySelectorAll('canvas')) if (cv !== g.debug.renderer.domElement) cv.style.display = 'none'; }, HIDE);
    await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
    const dir = path.join(outDir, id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const cuts = trial || map.cuts; let n = 0; const marks = [];
    for (const [c, cut] of cuts.entries()) {
      const frames = preview || Math.round(cut.seconds * FPS); marks.push(n);
      for (let f = 0; f < frames; f++) {
        const u = frames > 1 ? f / (preview ? frames - 1 : frames) : 0; // 本番は最後の点の 1 コマ手前まで（次のカットへ切る）
        await page.evaluate(({ eye, look, fov, size }) => { const d = __game.debug, T = window.SKY_TEMPLE, cam = d.camera, at = p => T ? T.at(...p) : p;
          cam.fov = fov; cam.aspect = size.width / size.height; cam.position.set(...at(eye)); cam.lookAt(...at(look)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); d.renderer.render(d.scene, cam); }, { ...shot(cut, u), size: SIZE });
        await page.screenshot({ path: path.join(dir, preview ? `c${c + 1}-${f + 1}.png` : `f${String(++n).padStart(4, '0')}.png`) });
      }
    }
    if (!preview) fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ fps: FPS, frames: n, cuts: marks }));
    console.log(id, preview ? 'preview' : n + ' frames', errors.length ? 'errors ' + JSON.stringify(errors.slice(0, 3)) : '');
    await close();
  }
})().catch(e => { console.error(e); process.exit(1); });
