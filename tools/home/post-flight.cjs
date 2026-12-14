// ホームのマップ一覧の「見渡しの動画」を、今の見た目で撮り直す（12/07、docs/TONIGHT_POST_2026-12-07.md 2 章）。
// 実ゲームの描画・夜（ハードの開始直後＝深い夜）。追手・拾い物は写さない。カメラだけのカットは世界を止めたまま、走者のカットは 1/60 秒ずつ進めて撮る。
// 1 マップ 4 カット：全体の形 → 見どころ 3 つ（旧市街＝屋内通路・鉄棒・滑り台／寺＝池・灯り・堂の中）。
//   node tools/home/post-flight.cjs <出力フォルダ>          → <出力フォルダ>/<マップ>/f0001.png …（960×540、24 コマ/秒）
//   python3 tools/home/post-video.py <出力フォルダ>          → assets/lobby/post/<マップ>.mp4 と <マップ>.webp（止め絵）
//   ONLY=old-town か temple で片方だけ。PREVIEW=5 で各カット 5 コマだけ撮る（道を試すとき）。CUTS='[{"keys":[[目,先],...],"fov":66,"seconds":2.6},{"play":"bars","seconds":3.4}]' で道を試す。TRACE=1 で走者の位置を 1 コマずつ出す。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
const FPS = 24, SIZE = { width: 960, height: 540 };

// 旧市街はゲームの座標（x 東・y 高さ・z 南）、寺は寺の座標（東・北・高さ。SKY_TEMPLE.at で直す）。keys は [目の位置, 見る先] の列。
// 1 カットめは全体の形（カメラだけ・斜め上から回り込む）。あとの 3 カットは、そのマップの見どころ（走者が実際に通る＝post-plays.js の台本、か、カメラだけ）。
// カットごとに向き・距離・動きを変える（どれも同じ画角にしない）。{ keys } はカメラだけ、{ play } は走者のカット（skip は撮る前に進めておく秒数）。
const MAPS = {
  'old-town': { page: 'index.html', cuts: [
    { keys: [[[-46, 30, 48], [-10, 3, -5]], [[-22, 30, 53], [-2, 3, -6]], [[0, 29, 54], [4, 3, -6]]], fov: 62, seconds: 2.0 }, // 全体：南西の空から。雲海の上の町と、奥に城
    { play: 'dive', seconds: 2.4, skip: .25 },   // 屋内通路：窓を破って飛び込み、中を走り抜ける
    { play: 'bars', seconds: 3.4 },              // 鉄棒の 3 連
    { play: 'slide', seconds: 3.0, skip: 2.0 },  // 滑り台：斜面 → 塔の中 → 屋上の穴から打ち上がる
  ] },
  temple: { page: 'temple.html', cuts: [
    { keys: [[[-10, 4, 27], [32, 32, 2]], [[16, 2, 27], [40, 34, 2]]], fov: 62, seconds: 2.0 },                  // 全体：南西の空から。伽藍と五重塔
    { play: 'pond', seconds: 2.3, skip: .45 },   // 池：鐘楼から撞木の綱で雲の池を越える
    { keys: [[[30.5, 20.5, 3.5], [40, 30, 4.8]], [[35, 21.5, 3.8], [44, 31, 5.8]]], fov: 66, seconds: 2.2 },    // 灯り：中庭から。金堂の軒の灯りと、五重塔へ上がる提灯の綱
    { play: 'hall', seconds: 3.1, skip: .7 },    // 堂の中：参道から金堂の正面の口へ走り込む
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
    await page.addScriptTag({ path: path.join(__dirname, 'post-plays.js') });
    await page.evaluate(HIDE => { const g = __game, s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60);
      POST_PLAY.hide(); // 走者は、走者の出るカットの間だけ見せる
      s.ue.traverse(o => { if (HIDE.includes(o.name) || o.isSprite) o.visible = false; });
      for (const cv of document.querySelectorAll('canvas')) if (cv !== g.debug.renderer.domElement) cv.style.display = 'none'; }, HIDE);
    await page.waitForFunction(() => !window.skyTempleDress?.textures || window.skyTempleDress.textures.loaded >= 3, null, { timeout: 30000 }).catch(() => {});
    const dir = path.join(outDir, id); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const cuts = trial || map.cuts; let n = 0; const marks = [];
    for (const [c, cut] of cuts.entries()) {
      const full = Math.round(cut.seconds * FPS), frames = cut.play ? full : preview || full; marks.push(n);
      const keep = f => !preview || !cut.play || Math.round(f * (preview - 1) / (full - 1)) !== Math.round((f - 1) * (preview - 1) / (full - 1)) || f === 0; // 走者のカットは全部進めて、試し撮りでは間引いて残す
      // 撮る前に進める分は 10 歩ずつに分ける：1 回の呼び出しで 120 回続けて描くと、ソフト描画のブラウザが WebGL のコンテキストを失い、
      // そのあとのコマがページの地の色一色・屋上の床が真っ黒になる（12/14。旧市街の滑り台のカット＝skip 2.0 で起きた。docs/TOWN_LOOK_2026-12-14.md 8 章）
      if (cut.play) { await page.evaluate(name => POST_PLAY.start(name), cut.play);
        for (let hold = Math.round((cut.skip || 0) * 60); hold > 0; hold -= 10) await page.evaluate(n => { for (let i = 0; i < n; i++) POST_PLAY.frame(1, { width: 16, height: 9 }); }, Math.min(10, hold)); }
      let kept = 0;
      for (let f = 0; f < frames; f++) {
        if (cut.play) { // 1 コマ = 2.5 歩（1/60 秒）。2 歩と 3 歩を交互に
          const info = await page.evaluate(([steps, size]) => POST_PLAY.frame(steps, size), [Math.floor((f + 1) * 60 / FPS) - Math.floor(f * 60 / FPS), SIZE]);
          if (process.env.TRACE) console.log(cut.play, f, JSON.stringify(info));
        } else {
          const u = frames > 1 ? f / (preview ? frames - 1 : frames) : 0; // 本番は最後の点の 1 コマ手前まで（次のカットへ切る）
          await page.evaluate(({ eye, look, fov, size }) => { const d = __game.debug, T = window.SKY_TEMPLE, cam = d.camera, at = p => T ? T.at(...p) : p;
            cam.fov = fov; cam.aspect = size.width / size.height; cam.position.set(...at(eye)); cam.up.set(0, 1, 0); cam.lookAt(...at(look)); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); d.renderer.render(d.scene, cam); }, { ...shot(cut, u), size: SIZE });
        }
        if (!keep(f)) continue;
        await page.screenshot({ path: path.join(dir, preview ? `c${c + 1}-${++kept}.png` : `f${String(++n).padStart(4, '0')}.png`) });
      }
      if (cut.play) await page.evaluate(() => POST_PLAY.end());
    }
    if (!preview) fs.writeFileSync(path.join(dir, 'cuts.json'), JSON.stringify({ fps: FPS, frames: n, cuts: marks }));
    if (await page.evaluate(() => __game.debug.renderer.getContext().isContextLost())) throw new Error(id + '：WebGL のコンテキストを失った（撮ったコマは使えない）');
    console.log(id, preview ? 'preview' : n + ' frames', errors.length ? 'errors ' + JSON.stringify(errors.slice(0, 3)) : '');
    await close();
  }
})().catch(e => { console.error(e); process.exit(1); });
