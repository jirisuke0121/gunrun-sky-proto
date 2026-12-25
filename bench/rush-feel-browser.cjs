// 疾走感（rush-feel.js・runner-scarf.js、docs/RUSH_FEEL_2026-12-23.md）
//   1. 走った跡が、切ったとき（?rush=0&scarf=0）と 1 mm も変わらない（速さ・跳び・当たりに触っていない）
//   2. 曲がりで水平線が内側へ傾き、横のずれと傾きが上限の中・まっすぐ走ると戻る・止まると 0
//   3. 走り出しで引き離され、走り続ければ元の距離へ戻る。速い滑りで視野が広がり、人の大きさは保つ
//   4. 足音の刻みが脚の絵と同じ（走り）
//   5. 動きを減らす設定では傾けない／瞬間移動でずれが残らない／一時停止で動かない
//   6. 布：長さが伸びない・体と一緒に消える・瞬間移動で付いてくる・描画は 1 回
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
const PAGES = (process.env.MAPS || 'index.html,temple.html').split(',');
const run = async (page, name) => page.evaluate(async () => {
  const g = __game, I = __skyInternals, c = g.P, rr = g.debug.renderer, cam = g.debug.camera, real = rr.render.bind(rr); rr.render = () => {};
  const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.life = 3; c.invuln = 0; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } I.U.gunOn = false; };
  // 広い床：まわり 5 m が同じ高さで空いている経路の点（寺は 12/25 に地面を遣水で切ったので、この広さの床はもう無い。カメラと首巻きの検査なので、流れの無い地形で測る）
  const wide = g.NAV.nodes.filter(n => { for (let a = 0; a < 16; a++) for (const r of [2, 4, 5]) { const x = n.x + Math.cos(a / 16 * 6.283) * r, z = n.z + Math.sin(a / 16 * 6.283) * r; if (!g.st(x, z).some(v => Math.abs(v - n.y) < .06) || !I.oe(x, n.y + .1, z, .3, 1.8)) return false; } return true; })[0];
  const S = () => window.skyRush?.state, rollOf = () => { const e = cam.matrixWorld.elements; return Math.atan2(e[1], Math.hypot(e[0], e[2])); };
  const start = yaw => { for (const k of Object.keys(g.keys)) g.keys[k] = false; quiet(); g.setMode('play'); g.placeAt({ x: wide.x, y: wide.y, z: wide.z, yaw }); c.vel.set(0, 0, 0); Object.assign(c, { jumpBuf: 0, crouchPressed: false, slideBuf: 0 }); for (let i = 0; i < 60; i++) { quiet(); g.frameOnce(1 / 60); } };
  const go = (n, f) => { const rows = []; for (let i = 0; i < n; i++) { quiet(); f?.(i); g.frameOnce(1 / 60); rows.push({ roll: rollOf(), ...(S() || {}), fov: cam.fov, d: Math.hypot(cam.position.x - c.pos.x, cam.position.z - c.pos.z), v: Math.hypot(c.vel.x, c.vel.z), bob: c.bob, view: document.body.dataset.skyHumanView }); } return rows; };
  const out = { track: [], on: !!window.skyRush, scarf: !!window.skyScarf };
  const mark = () => out.track.push(c.pos.x, c.pos.y, c.pos.z);
  // 右へ円、左へ円（向きは c.yaw を直に）
  for (const [key, sign] of [['right', -1], ['left', 1]]) { start(0); let yaw = 0; g.keys.KeyW = true; const r = go(100, () => { yaw += sign * 2.2 / 60; c.yaw = yaw; }); out[key] = r.slice(40).map(v => v.roll).sort((a, b) => a - b)[30]; out[key + 'Max'] = Math.max(...r.map(v => Math.abs(v.roll))); mark(); }
  // 走り出し → 止まる（円の中だけなので短く）
  start(0); g.keys.KeyW = true; const go1 = go(36); out.pull = Math.max(...go1.map(v => v.back || 0)); out.steps = (go1[35].bob - go1[20].bob) / Math.PI / ((36 - 21) / 60); g.keys.KeyW = false; go(120); out.rest = { roll: rollOf(), state: S() }; mark();
  // 滑り
  start(0); g.keys.KeyW = true; go(14); c.crouchPressed = true; const sl = go(26); out.slide = { fov: Math.max(...sl.map(v => v.fov)), state: c.state, speed: Math.max(...sl.map(v => v.v)) }; mark();
  // 一時停止で動かない
  if (window.skyRush) { start(0); g.keys.KeyW = true; go(12); const a = JSON.stringify(S()); g.setMode('pause'); g.frameOnce(1 / 60); g.frameOnce(1 / 60); out.paused = a === JSON.stringify(S()); g.setMode('play'); }
  // 瞬間移動
  if (window.skyRush) { start(0); g.keys.KeyW = true; go(12); const far = g.NAV.nodes.reduce((b, n) => Math.hypot(n.x - wide.x, n.z - wide.z) > Math.hypot(b.x - wide.x, b.z - wide.z) ? n : b); const before = S(); g.placeAt({ x: far.x, y: far.y, z: far.z, yaw: 0 }); g.keys.KeyW = false; g.frameOnce(1 / 60); const after = S(); out.warp = { before: before.back, after: Math.max(Math.abs(after.back), Math.abs(after.side), Math.abs(after.up)), tail: window.skyScarf?.state.tail.map(p => Math.hypot(...p)).at(-1) }; }
  if (window.skyScarf) {
    start(0); g.keys.KeyW = true; let long = 0, far = 0; go(40, () => { const t = skyScarf.state.tail; let L = 0; for (let i = 1; i < t.length; i++) L += Math.hypot(t[i][0] - t[i - 1][0], t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]); long = Math.max(long, L); }); const back = skyScarf.state.tail.at(-1);
    out.cloth = { long, behind: back[0] * -Math.sin(c.yaw) + back[2] * -Math.cos(c.yaw), visible: skyScarf.mesh.visible };
    const holder = g.debug.scene.children.find(o => o.name === 'Unity challenge human'); out.cloth.body = holder?.visible;
    const calls = v => { skyScarf.mesh.visible = v; rr.info.autoReset = false; rr.info.reset(); real(g.debug.scene, cam); return rr.info.render.calls; }; calls(true); calls(false); const a = calls(false), b = calls(true); out.cloth.calls = b - a; rr.info.autoReset = true;
    // 1 コマの重さ（ms）
    const t0 = performance.now(); for (let i = 0; i < 400; i++) skyScarf.frame(1 / 60, true, { x: c.pos.x + i * .1, y: c.pos.y + 1.45, z: c.pos.z }, 0); out.cloth.ms = +((performance.now() - t0) / 400).toFixed(3);
  }
  return out;
});
(async () => {
  for (const file of PAGES) {
    const q = '&paraglider=0&camera=before' + (file === 'temple.html' ? '&tv=nostreams' : ''), size = { width: 640, height: 360 }, port = +process.env.SKY_TEST_PORT || 8885;
    const A = await open({ page: file, port, query: q, viewport: size }), on = await run(A.page); assert.deepEqual(A.errors, [], file); await A.close();
    const B = await open({ page: file, port, query: q + '&rush=0&scarf=0', viewport: size }), off = await run(B.page); assert.deepEqual(B.errors, [], file); await B.close();
    console.log(file, JSON.stringify({ ...on, track: undefined }), JSON.stringify({ ...off, track: undefined }));
    assert.ok(on.on && on.scarf && !off.on && !off.scarf, '切り替えが効く');
    assert.deepEqual(on.track, off.track, '走った跡が変わった（見た目だけのはず）');
    assert.ok(on.right < -.03 && on.left > .03, `曲がりの内側へ傾く ${on.right} ${on.left}`); assert.ok(on.rightMax < .2 && on.leftMax < .2, '傾きの上限');
    assert.ok(Math.abs(off.right) < .01 && Math.abs(off.left) < .01, '?rush=0 では傾かない');
    assert.ok(on.pull > .25, `走り出しで引き離される ${on.pull}`); assert.ok(Math.abs(on.rest.roll) < .01 && Math.abs(on.rest.state.back) < .1 && Math.abs(on.rest.state.side) < .02, '止まると戻る');
    assert.ok(on.steps > 3.7 && on.steps < 4.8, `足音 ${on.steps} 歩/秒`); assert.ok(off.steps < 3.2, `前の足音 ${off.steps}`);
    if (on.slide.speed > 8) assert.ok(on.slide.fov > off.slide.fov + 2, `滑りで視野が広がる ${on.slide.fov} / ${off.slide.fov}`);
    assert.ok(on.paused, '一時停止の間は動かない'); assert.ok(on.warp.after < .3, `瞬間移動でずれが残る ${JSON.stringify(on.warp)}`); assert.ok(on.warp.tail < 1.6, '布が瞬間移動に付いてくる');
    assert.ok(on.cloth.long < 1.08 * 1.35, `布が伸びた ${on.cloth.long}`); assert.ok(on.cloth.behind < -.3, `布が後ろへなびく ${on.cloth.behind}`); assert.equal(on.cloth.visible, !!on.cloth.body); assert.equal(on.cloth.calls, 1, `描画 ${on.cloth.calls} 回`);
  }
  // 動きを減らす設定：傾けない
  const R = await open({ page: 'index.html', port: 8886, query: '&paraglider=0&camera=before', viewport: { width: 640, height: 360 }, difficulty: null }); await R.page.emulateMedia({ reducedMotion: 'reduce' }); await R.page.reload();
  await R.page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyStartReadiness?.ready); await R.page.evaluate(() => document.querySelector('#bStart').click()); await R.page.waitForFunction(() => __game.mode === 'play');
  const calm = await run(R.page); await R.close(); assert.ok(calm.rightMax < .03 && calm.leftMax < .03, `動きを減らす設定で傾いた ${calm.rightMax}`);
  console.log('rush-feel browser checks passed');
})().catch(e => { console.error(e); process.exit(1); });
