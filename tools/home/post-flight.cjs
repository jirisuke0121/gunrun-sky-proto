// ホームのマップ一覧の「見渡しの動画」を、今の見た目で撮り直す（12/07、docs/TONIGHT_POST_2026-12-07.md 2 章）。
// 実ゲームの描画・夜（ハードの開始直後＝深い夜）・人と追手・拾い物は写さない。カメラを飛ばして 1 コマずつ撮る（世界は止めたまま）。
// 1 マップ 3 カット：① 空から回り込む全景 ② 走る高さで道をくぐる ③ そのマップだけの物へ。
//   node tools/home/post-flight.cjs <出力フォルダ>          → <出力フォルダ>/<マップ>/f0001.png …（960×540、24 コマ/秒）
//   python3 tools/home/post-video.py <出力フォルダ>          → assets/lobby/post/<マップ>.mp4 と <マップ>.webp（止め絵）
//   ONLY=old-town か temple で片方だけ。PREVIEW=5 で各カット 5 コマだけ撮る（道を試すとき）。CUTS='[{"keys":[[目,先],...],"fov":66,"seconds":2.6}]' で道を試す。
const path = require('node:path'), fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
const outDir = process.argv[2]; if (!outDir) throw new Error('出力フォルダ'); fs.mkdirSync(outDir, { recursive: true });
const FPS = 24, SIZE = { width: 960, height: 540 };

// 塔のトンネル（tower-tunnel.js の数字）：東の長い斜面を滑り降り、塔の中を U 字に抜けて、屋上の穴から真上へ出る。
// カメラは滑る面から 1.25 m 上を通る。u 0〜1 を「斜面 → U 字 → 打ち上げ」に割る。
const TUNNEL = { XB: 2.07, YB: 3.43, XT: 14, YT: 8, R: 5.1, TH: 77 * Math.PI / 180, Z: -8.3, UP: 1.25 };
function tunnelPoint(s) { // s: 道のり（m）。0 = 斜面の上（x 30）
  const T = TUNNEL, g = (T.YT - T.YB) / (T.XT - T.XB), len = Math.hypot(1, g), slope = (30 - T.XB) * len, arc = (T.R - T.UP) * T.TH;
  if (s <= slope) { const x = 30 - s / len; return [x, T.YB + g * (x - T.XB) + T.UP, T.Z]; }
  if (s <= slope + arc) { const th = (s - slope) / (T.R - T.UP); return [T.XB - (T.R - T.UP) * Math.sin(th), T.YB + T.R - (T.R - T.UP) * Math.cos(th), T.Z]; }
  const d = s - slope - arc, x0 = T.XB - (T.R - T.UP) * Math.sin(T.TH), y0 = T.YB + T.R - (T.R - T.UP) * Math.cos(T.TH);
  return [x0 - Math.cos(T.TH) * d, y0 + Math.sin(T.TH) * d, T.Z + d * .04];
}
const TUNNEL_LENGTH = 52; // 打ち上げの頂点（約 23 m）の手前まで
function tunnelCut(u) {
  const ease = u * u * (3 - 2 * u), s = TUNNEL_LENGTH * (.25 * u + .75 * ease), eye = tunnelPoint(s), ahead = tunnelPoint(s + 4);
  // 穴から出たら、進む先（真上）ではなく城（太陽の昇る側＝北北東）へ向き直る
  const T = TUNNEL, inside = (30 - T.XB) * Math.hypot(1, (T.YT - T.YB) / (T.XT - T.XB)) + (T.R - T.UP) * T.TH;
  const out = Math.min(1, Math.max(0, (s - inside + 2) / 9)), k = out * out * (3 - 2 * out);
  const castle = [eye[0] + 37, eye[1] - 4, eye[2] - 90];
  return { eye, look: ahead.map((v, i) => v + (castle[i] - v) * k), fov: 70 };
}

// 旧市街はゲームの座標（x 東・y 高さ・z 南）、寺は寺の座標（東・北・高さ。SKY_TEMPLE.at で直す）。keys は [目の位置, 見る先] の列。
const MAPS = {
  'old-town': { page: 'index.html', cuts: [
    { keys: [[[-34, 36, 60], [-4, 2, -8]], [[-6, 34, 62], [2, 2, -8]], [[20, 33, 58], [6, 2, -8]]], fov: 60, seconds: 2.6 },
    { keys: [[[-68, 7.5, .5], [-50, 7.6, .5]], [[-34, 7.8, .5], [-16, 8.5, .5]]], fov: 68, seconds: 2.6 },
    { fn: 'tunnel', seconds: 3.4 },
  ] },
  temple: { page: 'temple.html', cuts: [
    { keys: [[[-18, -12, 32], [42, 34, 3]], [[4, -22, 30], [45, 35, 3]], [[30, -24, 29], [48, 36, 3]]], fov: 60, seconds: 2.6 },
    { keys: [[[57.2, 47, 1.9], [69, 47, 2.4]], [[63, 47, 2.0], [74, 47.5, 3.2]], [[68.6, 47, 2.2], [75, 52, 6]]], fov: 70, seconds: 2.8 },
    { keys: [[[20, 8, 9], [69, 33, 9]], [[44, 18, 11], [69, 33, 12]]], fov: 66, seconds: 2.6 },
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
  if (cut.fn === 'tunnel') return tunnelCut(u);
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
