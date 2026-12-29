// よじ登り・縁つかみ・乗り越え・はしごの間、カメラが 1 コマで飛ばない・人の頭の中へ入らない（human-view.js の climbView・flow-smooth.js、docs/TRAP_SPOTS_2026-12-29.md の 4-2）。
//   node bench/climb-view-browser.cjs　　町と寺の決まった所で走って登り、今と ?climbView=0（前）を並べる。前は、縁つかみの全部と、1.4 m より高いよじ登りの多くで、登り切る前にカメラが頭の中まで寄って戻っていた。
const assert = require('node:assert/strict'), { open } = require('../tools/stuck/ghost-walls.cjs');
// 名前, 立つ点, 向き（0＝−Z・1.571＝−X）, 跳ぶコマ（0＝跳ばない）
const TOWN = [
  ['縁つかみ 北の外周', [-35, -3.5, -32], 4.712, 16], ['縁つかみ 西の広場', [-65, 0, 15], 3.142, 16], ['縁つかみ 南の通り', [-12, 0, 17], 1.571, 16], ['縁つかみ 北の下段', [-20, -3.5, -33], 0, 16],
  ['よじ登り 西の段', [-39, 2.6, 7], 3.142, 16], ['よじ登り 西の台', [-31, 2.8, 6], 3.142, 16], ['よじ登り 西の塔の横', [-54, 3.4, 4], 3.142, 16], ['乗り越え 西の屋根', [-52, 4.6, 8], 0, 16], ['乗り越え 西の塔の頭', [-48, 12.1, 13], 1.571, 16], ['乗り越え 西の小屋', [-30, 5.5, 3], 4.712, 16],
  ['はしご 中央の戸口', [1, 0, 13.55], 0, 0],
];
const TEMPLE = [['遣水から上がる 西', [-32.96, -1.8, -14.96], 0, 16], ['遣水から上がる 東', [27, -1.8, 14], 4.712, 16], ['石段の上へ', [-3, 2.2, 0], 4.712, 16], ['乗り越え 北の塀', [2, 0, -22], 0, 16]];
async function run(page, list) {
  return page.evaluate(async list => {
    const g = __game, c = g.P, cam = g.debug.camera, draw = g.debug.renderer.render, r2 = v => Math.round(v * 100) / 100, key = (k, t) => dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true })), out = []; window.__hold = true; g.debug.renderer.render = () => {};
    const human = () => g.debug.scene.children.find(o => o.name === 'Unity challenge human'); for (let i = 0; i < 300 && !human(); i++) { g.frameOnce(1 / 60); await new Promise(done => setTimeout(done, 100)); } const h = human()?.position; let limbs = null; const strike = window.skyStrike, frame = strike.frame; strike.frame = (dt, on, f) => { limbs = f; return frame?.call(strike, dt, on, f); };   // 手足の先の点（human-view.js の limbWorld）
    for (const [name, at, yaw, jump] of h ? list : []) {
      for (const k of ['KeyW', 'Space']) key(k, 'keyup'); g.zombies.length = 0; window.skySwing?.reset?.(); g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw }); Object.assign(c, { state: 'normal', jumpBuf: 0, slideCD: 0, edgeOff: null, ledge: null, camY: undefined }); c.vel.set(0, 0, 0); g.GAME.t = 70; g.GAME.over = false;
      for (let i = 0; i < 14; i++) { c.yaw = yaw; g.zombies.length = 0; g.frameOnce(1 / 60); } key('KeyW', 'keydown');
      const e = { name, kind: '', body: 0, camera: 0, near: 9, limb: 0 }; let last = null, tips = null, n = 0;
      for (let i = 0; i < 110 && n < 60; i++) {
        c.yaw = yaw; g.zombies.length = 0; c.invuln = 1e9; if (jump && i === jump) key('Space', 'keydown'); if (jump && i === jump + 4) key('Space', 'keyup'); g.frameOnce(1 / 60);
        const p = cam.position, now = [h.x, h.y, h.z, p.x, p.y, p.z]; if (!e.kind && (c.state === 'ledge' || c.state === 'ladder')) e.kind = c.ledge?.kind || c.state; if (e.kind) n++;
        if (e.kind && last) { e.body = Math.max(e.body, r2(Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]))); e.camera = Math.max(e.camera, r2(Math.hypot(now[3] - last[3], now[4] - last[4], now[5] - last[5]))); e.near = Math.min(e.near, r2(Math.hypot(p.x - h.x, p.y - h.y - 1.35, p.z - h.z))); }
        // 登り終わった後（着地・走り出し）の手足の先が、人から見て 1 コマで動く量
        const q = limbs?.(), tip = q ? ['rh', 'lh', 'rf', 'lf'].map(k => [q[k].x - c.pos.x, q[k].y - c.pos.y, q[k].z - c.pos.z]) : null; if (e.kind && c.state === 'normal' && tip && tips) e.limb = Math.max(e.limb, r2(Math.max(...tip.map((a, j) => Math.hypot(a[0] - tips[j][0], a[1] - tips[j][1], a[2] - tips[j][2]))))); tips = c.state === 'normal' ? tip : null;
        last = now;
      }
      key('KeyW', 'keyup'); key('Space', 'keyup'); out.push(e);
    }
    g.debug.renderer.render = draw; strike.frame = frame; return out;
  }, list);
}
(async () => {
  const pages = [['index.html', TOWN], ['temple.html', TEMPLE]], port = +process.env.PORT || 8874, seen = {};
  for (const [i, [page, list]] of pages.entries()) await Promise.all(['', '&climbView=0'].map(async (query, j) => {   // vault=0：段の手前で押すと出る技（flow-vault.js）を止めて、ふつうの登りだけを見る
    const w = await open({ page, port: port + i * 2 + j, difficulty: 'normal', viewport: { width: 844, height: 390 }, query: '&paraglider=0&vault=0&campRush=0&returnRush=0&loopRush=0&bigLap=0' + (page === 'temple.html' ? '&tv=noambush' : '') + query });
    try { seen[page + query] = await run(w.page, list); assert.deepEqual(w.errors, []); } finally { await w.close(); }
  }));
  let bad = 0;
  for (const [page, list] of pages) { const now = seen[page], old = seen[page + '&climbView=0'];
    for (const [i, e] of now.entries()) { const o = old[i], text = x => `体 ${x.body} カメラ ${x.camera} 頭まで ${x.near} 後の手足 ${x.limb}`; console.log(page, e.name, e.kind, '｜今', text(e), '｜前', text(o)); assert.ok(e.kind && e.kind === o.kind, `${e.name}：登っていない ${e.kind}/${o.kind}`); assert.ok(e.body <= .55, `${e.name}：体の絵が 1 コマで ${e.body} m`); assert.ok(e.camera <= .9, `${e.name}：カメラが 1 コマで ${e.camera} m`); assert.ok(e.near >= 1.2, `${e.name}：カメラが頭まで ${e.near} m`); assert.ok((e.limb > 0 || e.kind === 'ladder') && e.limb <= .45, `${e.name}：登り終わった後、手足が 1 コマで ${e.limb} m`); if (o.camera > .9 || o.near < 1.2 || o.body > .55) bad++; }
    assert.equal(now.length, list.length); }
  assert.ok(bad >= 12, `前の作りの飛びを見つけられない ${bad}`); console.log(`PASS climb-view（?climbView=0 では ${bad} か所で飛ぶ）`);
})().catch(e => { console.error(e); process.exitCode = 1; });
