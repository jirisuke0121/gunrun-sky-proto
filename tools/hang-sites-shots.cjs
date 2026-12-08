// 取っ手を置いた所（北の倉・西の塔・東の橋・北東の家）が町のどこにあるかを、実ゲームの絵で示す。docs/HANG_SITES_2026-12-08.md
//   node tools/hang-sites-shots.cjs [出力フォルダ=browser-evidence/hang-sites]
// 1) overview.png：町を南の上空から見下ろし、4 か所に番号の印
// 2) tower.png・bridge.png・northeast.png：その場所を近くから。走者を踏み切りの床に立たせ、道（立つ床 → 取っ手 → 上の床）を番号の点と矢印で
const fs = require('fs'), path = require('path');
const { open } = require(path.join(__dirname, 'temple/harness.cjs'));
const outDir = path.resolve(process.argv[2] || path.join(__dirname, '../browser-evidence/hang-sites'));
fs.mkdirSync(outDir, { recursive: true });
// 道の点：[文言, x, y, z]（y は床・取っ手の高さ）
const SITES = {
  tower: {
    title: '② 西の塔：フックで上がる屋根 → 窓台 → 小窓 → 軒 → 塔の上',
    player: [-48.6, 6.2, 4.2, -Math.PI / 2], cam: [[-56.5, 9.6, 10.5], [-46.5, 10, 4]],
    path: [['屋根 6.2 m', -48.3, 6.2, 4.2], ['窓台 9.6 m', -47.1, 9.6, 4.2], ['小窓 11.4 m', -47.1, 11.4, 4.2], ['軒 13 m → よじ登って塔の上', -47.1, 13, 4.2]],
  },
  bridge: {
    title: '③ 東の橋：鉄棒④の踊り場から走って跳ぶ → 石の持ち送り 2 段 → 軒の石 → 橋の上',
    player: [20.7, 5.5, 3.2, 0], cam: [[26.5, 8.2, 9.5], [20.5, 8.6, -1]],
    path: [['踊り場 5.5 m', 20.7, 5.5, 2.6], ['持ち送り 8.9 m', 20.9, 8.9, -1.4], ['10.75 m', 20.9, 10.75, -1.4], ['軒の石 12 m → よじ登って橋の上', 20.9, 12, -1.4]],
  },
  northeast: {
    title: '④ 北東の家：台 → 東の窓台 → 左へ跳び移る → 中の窓台 → 小窓 → 左へ → 西の窓台 → 軒 → 屋根（11.4 m）',
    player: [37.2, 3.4, -16.4, 0], cam: [[29.5, 15.5, -6.5], [34.6, 7.2, -19.5]],
    path: [['東の倉の台 3.4 m', 37.2, 3.4, -16.8], ['東の窓台 6.0 m', 37.25, 6, -18.4], ['左へ → 中の窓台 6.9 m', 33.95, 6.9, -18.4], ['小窓 8.7 m', 33.95, 8.7, -18.4], ['左へ → 西の窓台 9.6 m', 32.3, 9.6, -18.4], ['軒 11.4 m', 32.3, 11.4, -18.4], ['屋根', 32.6, 11.4, -20.6]],
  },

};
(async () => {
  const a = await open({ page: 'index.html', port: 8968, query: '&autoDodge=0&campRush=0', viewport: { width: 1280, height: 720 } });
  const p = a.page;
  await p.evaluate(() => {
    const g = __game; g.startGame(); g.setMode('play');
    for (const z of g.zombies) __skyInternals.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
    const sc = g.debug.scene; if (sc.fog) { sc.fog.near = 250; sc.fog.far = 600; }
    // 画面の上の HUD を隠す（描画のキャンバスだけ残す）
    const cv = g.debug.renderer.domElement, keep = new Set(); for (let e = cv; e; e = e.parentElement) keep.add(e);
    for (const e of document.querySelectorAll('body *')) if (!keep.has(e) && !e.contains(cv) && e !== cv && e.parentElement && keep.has(e.parentElement)) e.style.visibility = 'hidden';
    const ov = document.createElement('div'); ov.id = 'shotOverlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;font:600 20px/1.3 "Noto Sans CJK JP","Hiragino Sans",sans-serif;visibility:visible';
    document.body.appendChild(ov);
  });
  // カメラを置いて描き、世界の点を画面の点にする
  const frame = async (cam, look, fov, pts, player) => p.evaluate(([cam, look, fov, pts, player]) => {
    const g = __game, I = __skyInternals, c = I.c, C = g.debug.camera, R = g.debug.renderer, T = g.debug.THREE;
    if (player) { g.placeAt({ x: player[0], y: player[1] + .02, z: player[2], yaw: player[3] }); c.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) { c.invuln = 1e9; g.frameOnce(1 / 60); } }
    C.fov = fov; C.position.set(...cam); C.lookAt(...look); C.updateProjectionMatrix(); C.updateMatrixWorld(); R.render(g.debug.scene, C);
    const W = R.domElement.clientWidth, H = R.domElement.clientHeight, r = R.domElement.getBoundingClientRect();
    return pts.map(q => { const v = C.position.clone().set(q[1], q[2], q[3]).project(C); return [q[0], r.left + (v.x + 1) / 2 * W, r.top + (1 - v.y) / 2 * H, v.z < 1]; });
  }, [cam, look, fov, pts, player]);
  const draw = async (html) => p.evaluate(h => { document.getElementById('shotOverlay').innerHTML = h; }, html);
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const label = (x, y, text, color, size = 20) => `<div style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%);padding:3px 9px;border-radius:6px;background:rgba(0,0,0,.72);color:${color};font-size:${size}px;white-space:nowrap;border:2px solid ${color}">${esc(text)}</div>`;
  const banner = text => `<div style="position:absolute;left:16px;top:12px;padding:6px 12px;border-radius:8px;background:rgba(0,0,0,.72);color:#fff;font-size:22px">${esc(text)}</div>`;

  // 1) 全体図
  // [文言, x, y, z, 札のずらし dx, dy]
  const ov = [['① 北の倉', 19.5, 8.6, -18.5, -40, -6], ['② 西の塔', -45.8, 13, 4.2, 0, 0], ['③ 東の橋', 21, 12, -3.5, 70, 64], ['④ 北東の家', 35, 11.4, -20.7, 40, 0], ['開始（中央の屋上）', 2, 8, 0, 0, 0]];
  const pts = await frame([0, 120, 70], [-2, 0, -4], 50, ov, [2, 8, 0, 0]);
  let html = banner('取っ手を置いた所（南の上空から。上が北）');
  pts.forEach(([t, x, y, on], i) => { if (!on) return; const [dx, dy] = ov[i].slice(4);
    const start = t.startsWith('開始'), col = start ? '#9fd3ff' : '#7dff9a';
    html += `<div style="position:absolute;left:${x - 16}px;top:${y - 16}px;width:28px;height:28px;border-radius:50%;border:4px solid ${col};box-shadow:0 0 0 2px #000"></div>` + label(x + dx, y - 22 + dy, t, col, start ? 18 : 24);
  });
  await draw(html); await p.screenshot({ path: path.join(outDir, 'overview.png') });

  // 2) 近くから
  for (const [id, S] of Object.entries(SITES)) {
    const q = await frame(S.cam[0], S.cam[1], 55, S.path, S.player);
    let h = banner(S.title), svg = '';
    for (let i = 1; i < q.length; i++) svg += `<line x1="${q[i - 1][1]}" y1="${q[i - 1][2]}" x2="${q[i][1]}" y2="${q[i][2]}" stroke="#7dff9a" stroke-width="5" stroke-dasharray="10 7" marker-end="url(#ar)"/>`;
    h += `<svg width="1280" height="720" style="position:absolute;inset:0"><defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#7dff9a"/></marker></defs>${svg}</svg>`;
    q.forEach(([t, x, y], i) => { h += `<div style="position:absolute;left:${x - 13}px;top:${y - 13}px;width:26px;height:26px;border-radius:50%;background:#7dff9a;color:#000;font-size:16px;text-align:center;line-height:26px;box-shadow:0 0 0 3px #000">${i + 1}</div>`;
      h += label(x + (i === q.length - 1 ? 0 : i % 2 ? 80 : -80), y + (i === q.length - 1 ? -16 : 12), t, '#fff', 17); });
    await draw(h); await p.screenshot({ path: path.join(outDir, id + '.png') });
  }
  console.log(outDir, a.errors.slice(0, 2));
  await a.close();
})().catch(e => { console.error(e); process.exit(1); });
