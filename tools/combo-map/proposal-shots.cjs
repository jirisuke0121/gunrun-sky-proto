// 案の見え方を、遊ぶ視点で前後に並べて撮る（ゲームのファイルは変えない。ページの中に見た目だけの物を足して撮る）。docs/COMBO_PLAN_2026-12-17.md 12 章
//   node tools/combo-map/proposal-shots.cjs <保存先> [port]      TAG=bar1 QUERY='&combo=bar1' で試作の地図そのものを撮る・ONLY='[[名前,x,y,z,[dx,dz]],…]' で視点を替える
// 案 A＝北の鉄棒 3 本（外周の北東の角 → 北の階段の北の奈落 → 東の倉の台）／案 C＝綱⑥の台と窓の台の間の板。当たり・経路は足していない（絵だけ）。
const { open } = require('../temple/harness.cjs'); const fs = require('fs'); const dir = process.argv[2] || '/tmp/proposal-shots';
const VIEWS = (process.env.ONLY ? JSON.parse(process.env.ONLY) : [   // [名前, x, y, z, 向き(dx,dz), 案]
  ['a1-ring-ne', 60.9, 3.62, -15.4, [-1, 0], 'A'], ['a2-ne-roof', 29.5, 7.42, -18.6, [1, .12], 'A'], ['a3-platform', 35.4, 3.42, -15.4, [1, 0], 'A'], ['a4-bridge-north', 31, 12.02, -5.4, [.75, -1], 'A'],
  ['r1-se-roof', 44, 4.42, 10.4, [-1, 0], 'A'], ['r2-central-ne', 12, 8.02, 2, [1, -.55], 'A'], ['r3-bridge-south', 26.5, 12.02, -4, [0, 1], 'A'], ['r4-bridge-east', 31, 12.02, -3.6, [1, 0], 'A'],
  ['c1-rope-land', -25.2, 4.22, -16.95, [.866, .5], 'C'], ['c2-platform-east', -23.2, 4.22, -14.6, [1, .35], 'C'],
]);
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const { page, close } = await open({ page: 'index.html', query: process.env.QUERY || '', port: +process.argv[3] || 9360, difficulty: 'normal', viewport: { width: 844, height: 390 } });
  const shoot = async tag => { for (const v of VIEWS) {
    await page.evaluate(v => { const g = __game, c = g.P; g.setMode('play'); const yaw = Math.atan2(-v[4][0], -v[4][1]);
      g.placeAt({ x: v[1], y: v[2], z: v[3], yaw }); c.vel.set(0, 0, 0);
      const rr = g.debug.renderer, R = window.__R || (window.__R = { render: rr.render, clear: rr.clear }); g.S.sendLog = false;
      for (let i = 0; i < 40; i++) { const last = i >= 38; rr.render = last ? R.render : () => {}; rr.clear = last ? R.clear : () => {};   // 落ち着くまでは描かない（描くと遅い）。最後の 2 コマだけ描く
        g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } c.yaw = yaw; c.pitch = 0; c.vel.x = c.vel.z = 0; g.frameOnce(1 / 60); } }, v);
    await page.screenshot({ path: `${dir}/${v[0]}_${tag}.jpg`, type: 'jpeg', quality: 82 }); } };
  if (process.env.TAG) { await shoot(process.env.TAG); await close(); return; }   // TAG=… QUERY=&combo=bar1：試作の切り替えを入れた地図をそのまま撮る（絵は足さない）
  await shoot('now');
  await page.evaluate(() => { const I = __skyInternals, G = I.Geom, scene = I.ue; const grp = new G.Group(); grp.name = 'proposal-preview'; scene.add(grp);
    const steel = new G.Standard({ color: 0x243c52, metalness: .65, roughness: .4 }), grip = new G.Standard({ color: 0xffaa35, emissive: 0x633509, roughness: .5 }), wood = new G.Standard({ color: 0x8ea4bd, roughness: .9 }), beam = new G.Standard({ color: 0x64513f, roughness: .9 });
    const box = (x0, y0, z0, x1, y1, z1, m) => { const o = new G.Mesh(new G.Box(x1 - x0, y1 - y0, z1 - z0), m); o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); grp.add(o); return o; };
    // 案 A：鉄棒 3 本（今ある鉄棒と同じ作り＝鋼の棒・橙の握り）。支えは北の階段の石の壁から出した木の腕（当たりなし）
    for (const [x, y] of [[55.6, 6.6], [48.6, 6.9], [42, 6.9]]) { const z = -15.4;
      const tube = new G.Mesh(new G.Cylinder(.065, .065, 2.9, 8), steel); tube.rotation.x = Math.PI / 2; tube.position.set(x, y, z); grp.add(tube);
      for (const o of [-.35, .35]) { const gm = new G.Mesh(new G.Cylinder(.078, .078, .24, 8), grip); gm.rotation.x = Math.PI / 2; gm.position.set(x, y, z + o); grp.add(gm); }
      if (x > 46) { box(x - .09, y + .02, -14.2, x + .09, y + .2, -13.95, beam); box(x - .07, y + .05, -16.9, x + .07, y + .19, -14.2, beam); box(x - .06, y - 1.1, -14.32, x + .06, y + .05, -14.2, beam); }
      else { box(x - .12, 0, -17.05, x + .12, y + .2, -16.85, beam); box(x - .12, 0, -13.95, x + .12, y + .2, -13.75, beam); box(x - .07, y + .05, -17, x + .07, y + .19, -13.8, beam); } }
    // 案 C：綱⑥の台の東の縁から窓の台へ、綱の向きのまま走れる木の板（今の台と同じ高さ 4.2 m）
    box(-21.5, 3.95, -15.6, -19.4, 4.2, -12.5, wood); box(-19.4, 3.95, -14.2, -18, 4.2, -12.5, wood);
  });
  await shoot('plan');
  await close();
})().catch(e => { console.error(e); process.exit(1); });
