// フックに引かれる間・綱をつかむ／離す瞬間・緊急退避で、カメラが 1 コマで飛ばない（human-view.js の climbView・follow-camera.js の turn、docs/TRAP_SPOTS_2026-12-29.md の 4-2）。
//   node bench/view-turn-browser.cjs　　今と、前（?climbView=0&turnEase=0）を並べる。① フック：建物や塔の角のそばから引かれると、カメラが壁に詰まって頭の中へ入っていた（自動カメラ）
//   ② 綱・緊急退避：体の向きを 1 歩で行き先へ向けるので、マウス視点では画面が 1 コマで最大 180° 回っていた。人の動き（着く所）は、どちらも前と同じ
const assert = require('node:assert/strict'), { open } = require('../tools/stuck/ghost-walls.cjs');
// 的, 立つ点
const HOOKS = [[[-13.6, 9.6, 8], [0, 6.2, -5]], [[36.2, 5.6, -16.2], [25, 7.4, -20]], [[-49.5, 9, -1], [-50, 2.8, -5]], [[-49.5, 9, -1], [-50, 0, 5]], [[29, 13, -10], [45, 0, -15]], [[29, 13, -10], [35, 0, -10]], [[-55.75, 14, 11.2], [-55, 3.4, 5]], [[-68, 9.3, 13], [-60, 0, -5]]];
async function run(page, HOOKS) {
  return page.evaluate(async HOOKS => {
    const g = __game, s = __skyInternals, c = g.P, cam = g.debug.camera, V = cam.position.constructor, r2 = v => Math.round(v * 100) / 100, key = (k, t) => dispatchEvent(new KeyboardEvent(t, { code: k, bubbles: true })), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); window.__hold = true; g.debug.renderer.render = () => {};
    const human = () => g.debug.scene.children.find(o => o.name === 'Unity challenge human'); for (let i = 0; i < 300 && !human(); i++) { g.frameOnce(1 / 60); await new Promise(done => setTimeout(done, 100)); } const h = human()?.position, fc = window.skyFollowCamera, out = { hooks: [], ropes: [], rescues: [] }; if (!h) return out;
    let clock = 1e7; performance.now = () => clock;   // 緊急退避の待ちは実時間で数えるので、コマに合わせた仮の時計にする（混んだ端末で行き先が変わらないように。2 つのページで同じ値から）
    const tick = () => { clock += 1000 / 60; g.zombies.length = 0; c.invuln = 1e9; c.life = 9; g.frameOnce(1 / 60); }, stand = (at, yaw, n) => { for (const k of ['KeyW', 'Space']) key(k, 'keyup'); window.skyRopeSwing?.cancel?.(); window.skySwing?.reset?.(); g.GAME.t = 40; g.GAME.over = false; g.placeAt({ x: at[0], y: at[1] + .02, z: at[2], yaw }); Object.assign(c, { state: 'normal', jumpBuf: 0, hook: null, hookCD: 0, catchCD: 0, ledge: null }); c.vel.set(0, 0, 0); for (let i = 0; i < n; i++) { if (c.state === 'normal' && c.onGround) c.yaw = yaw; tick(); } };
    const look = () => { const d = cam.getWorldDirection(new V()); return Math.atan2(-d.x, -d.z); };
    fc.setMode('after', false); const HA = s.hookAssist();
    for (const [A, at] of HOOKS) { const pos = q => q.position || q.pos || q.p || q, near = q => { const p = pos(q); return Math.hypot((p.x ?? p[0]) - A[0], (p.y ?? p[1]) - A[1], (p.z ?? p[2]) - A[2]); }, hook = g.HOOKS.find(q => near(q) < .3), e = { at, on: false, head: 0, move: 0, end: null }; out.hooks.push(e); if (!hook) continue;
      stand(at, Math.atan2(at[0] - A[0], at[2] - A[2]), 20); const p0 = cam.position.clone(), q0 = cam.quaternion.clone(); cam.position.set(c.pos.x, c.pos.y + c.eye, c.pos.z); cam.lookAt(...A); cam.updateMatrixWorld(); const ok = HA.valid(hook); cam.position.copy(p0); cam.quaternion.copy(q0); if (!ok) continue;
      c.hookPick = hook; c.hookPressed = true; key('KeyW', 'keydown'); let last = null;
      for (let i = 0; i < 240; i++) { tick(); if (c.state === 'hook') e.on = true; else if (e.on || i > 8) break; const p = cam.position, now = [p.x - h.x, p.y - h.y - 1.35, p.z - h.z]; if (Math.hypot(...now) < .8) e.head++; if (last) e.move = Math.max(e.move, r2(Math.hypot(now[0] - last[0], now[1] - last[1], now[2] - last[2]))); last = now; }
      e.end = [c.pos.x, c.pos.y, c.pos.z].map(r2); key('KeyW', 'keyup'); }
    fc.setMode('before', false);
    for (const n of Object.values(window.skyRopeStations?.nodes || {})) for (const way of [1, -1]) for (const off of [-50, 0, 50]) { const S = n.s, a = off / 57.3, d = [S.dx * way, S.dz * way], dir = [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)], yaw = Math.atan2(-dir[0], -dir[1]), e = { id: S.id, way, off, on: false, body: 0, view: 0, end: null };
      stand([S.px - dir[0] * 3.8, S.fs, S.pz - dir[1] * 3.8], yaw, 24); key('KeyW', 'keydown'); let last = look(), was = c.yaw, rode = -1;
      for (let i = 0; i < 200; i++) { if (i === 22 || i === rode + 40 && rode >= 0) key('Space', 'keydown'); if (i === 26 || i === rode + 44 && rode >= 0) key('Space', 'keyup'); tick(); const on = !!window.skyRopeSwing.active(); if (on && rode < 0) { rode = i; e.on = true; } if (rode >= 0) { e.view = Math.max(e.view, r2(Math.abs(wrap(look() - last)) * 57.3)); e.body = Math.max(e.body, r2(Math.abs(wrap(c.yaw - was)) * 57.3)); } last = look(); was = c.yaw; if (rode < 0 && i > 50 || rode >= 0 && i > rode + 70) break; }
      e.end = [c.pos.x, c.pos.y, c.pos.z].map(r2); key('KeyW', 'keyup'); key('Space', 'keyup'); if (e.on) out.ropes.push(e); }
    const nodes = g.NAV.nodes.filter(n => n.y > -1 && n.y < 9 && Math.abs(n.x) < 50 && Math.abs(n.z) < 30 && g.NAV.out[n.id].length > 3); let v = 11; const rnd = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 40 && out.rescues.length < 12; i++) { const n = nodes[Math.floor(rnd() * nodes.length)], yaw = rnd() * 6.28; stand([n.x, n.y, n.z], yaw, 16); window.skyRescue.reset?.(); g.zombies.length = 0; if (!window.skyRescue.activate?.()) continue;   // 最後の 1 コマで湧いた追手が居ると、行き先がそれを避けて変わる
      const e = { body: r2(Math.abs(wrap(c.yaw - yaw)) * 57.3), view: 0 }; let last = look(); e.view = 0; const p0 = yaw; for (let k = 0; k < 50; k++) { tick(); const y = look(); e.view = Math.max(e.view, r2(Math.abs(wrap(y - (k ? last : p0))) * 57.3)); last = y; } e.end = [c.pos.x, c.pos.y, c.pos.z].map(r2); out.rescues.push(e); }
    return out;
  }, HOOKS);
}
(async () => {
  const port = +process.env.PORT || 8878, seen = await Promise.all(['', '&climbView=0&turnEase=0'].map(async (query, i) => {
    const w = await open({ page: 'index.html', port: port + i, difficulty: 'normal', viewport: { width: 844, height: 390 }, query: '&paraglider=0&fallSave=0&campRush=0&returnRush=0&loopRush=0&bigLap=0' + query });
    try { const r = await run(w.page, HOOKS); assert.deepEqual(w.errors, []); return r; } finally { await w.close(); } })), [now, old] = seen, ends = r => JSON.stringify([r.hooks, r.ropes, r.rescues].map(l => l.map(e => e.end)));
  const badHook = r => r.hooks.filter(e => e.head || e.move > .75).length, most = l => Math.max(0, ...l.map(e => e.view));
  for (const [i, e] of now.hooks.entries()) console.log('フック', e.at, `今 頭の中 ${e.head} コマ・1 コマに ${e.move} m｜前 ${old.hooks[i].head}・${old.hooks[i].move}`);
  console.log(`綱 ${now.ropes.length} 回：画面の回り 最大 今 ${most(now.ropes)}°・前 ${most(old.ropes)}°（体の向き ${Math.max(...now.ropes.map(e => e.body))}°）／緊急退避 ${now.rescues.length} 回：今 ${most(now.rescues)}°・前 ${most(old.rescues)}°`);
  assert.ok(now.hooks.every(e => e.on), 'フックが掛からない所がある'); assert.ok(now.ropes.length >= 6 && now.rescues.length >= 8, `綱 ${now.ropes.length}・緊急退避 ${now.rescues.length}`);
  assert.equal(ends(now), ends(old), '人の動き（着く所）が前と違う'); assert.equal(badHook(now), 0, `フックの間にカメラが飛ぶ ${badHook(now)} か所`); assert.ok(most(now.ropes) <= 12 && most(now.rescues) <= 12, '画面が 1 コマで回る');
  assert.ok(badHook(old) >= 5 && most(old.ropes) > 40 && most(old.rescues) > 90, `前の作りの飛びを見つけられない ${badHook(old)}・${most(old.ropes)}・${most(old.rescues)}`); console.log(`PASS view-turn（前の作りでは、フック ${badHook(old)} か所で飛ぶ）`);
})().catch(e => { console.error(e); process.exitCode = 1; });
