// ぶら下がり（ledge-hang.js）を実ゲームの物理で確かめる。docs/FACADE_LINE_2026-12-08.md
//   node bench/ledge-hang-browser.cjs
// 中央の建物の西の壁（x = −14、外は −x）に試しの取っ手を 3 本付け、キー入力だけで動かす（追手なし）。
//   T1：高さ 3.0 m・z −10〜−6 ／ T2：その上 4.6 m・z −9.5〜−7 ／ T3：右へ 1.5 m 先・3.2 m・z −4.5〜−2.5
// 1) 地面から壁へ跳ぶ → T1 をつかむ（手の高さ＝取っ手）
// 2) 横に伝う（右・左）／端で止まる
// 3) 上へ跳び移る（T2）→ 下へ降りる（T1）→ 右の端から横へ跳び移る（T3）
// 4) 後ろ（壁から離れる向き）へ跳んで壁から 3 m 以上離れて着く
// 5) 西の広場の低い屋根（2.6 m）の縁で、つかんで → 壁へ倒し続けてよじ登る
// 6) 人の見た目（human-view.js）：ぶら下がりの姿勢で、両手が取っ手に届く
// （12/27 から前に倒し続けると上へ登る。この検査は &hangUp=0 で、つかんで留まる前提の動きを測る）
// 7) ?hang=0 ではつかまない／北の倉の取っ手を外した地図（?facade=0）には、取っ手が 0 本（北の倉の道は bench/facade-line-browser.cjs）
const { open } = require('../tools/temple/harness.cjs');
const fail = []; const check = (ok, label, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + label + (detail ? '  ' + detail : '')); if (!ok) fail.push(label); };
const scenario = () => {
  const g = __game, I = __skyInternals, c = I.c, dt = 1 / 120, H = window.skyLedgeHang, log = {};
  g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  g.GAME.over = false; g.GAME.t = 0; g.setMode('play'); for (const z of g.zombies) I.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  c.life = 99; c.invuln = 1e9;
  log.holdsAtStart = H ? H.holds.length : -1;
  if (!H) return log;
  H.add([{ id: 'T1', a: [-14, -10], b: [-14, -6], y: 3.0, n: [-1, 0] }, { id: 'T2', a: [-14, -9.5], b: [-14, -7], y: 4.6, n: [-1, 0] }, { id: 'T3', a: [-14, -4.5], b: [-14, -2.5], y: 3.2, n: [-1, 0] },
    { id: 'M', a: [-36.5, -9.3], b: [-36.5, -7.7], y: 2.6, n: [1, 0] }]);
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const run = (sec, fn) => { for (let i = 0; i < sec * 120; i++) { fn?.(i); c.invuln = 1e9; g.advance(dt); } };
  const press = (code, sec) => { key(code, 'keydown'); run(sec); key(code, 'keyup'); };
  const st = () => ({ x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2), state: c.state, hang: H.current()?.hold.id ?? null, s: H.current() ? +H.current().s.toFixed(2) : null, ground: c.onGround });
  g.placeAt({ x: -15.3, y: .02, z: -8, yaw: -Math.PI / 2 }); c.vel.set(0, 0, 0); run(.2); log.placed = st();
  c.yaw = -Math.PI / 2; key('KeyW', 'keydown'); c.jumpBuf = .15; run(.5); key('KeyW', 'keyup'); log.grab = st();
  for (let i = 0; i < 12; i++) { c.invuln = 1e9; g.frameOnce(1 / 60); }
  const d = document.body.dataset; log.view = { clip: d.skyHumanClip, action: d.skyHumanAction, err: +d.skyHumanGripError, view: d.skyHumanView };
  press('KeyD', .5); log.right = st();
  press('KeyA', .9); log.left = st();
  press('KeyA', 2.0); log.leftEnd = st();
  c.jumpBuf = .15; run(.6); log.up = st();
  key('KeyC', 'keydown'); run(.05); key('KeyC', 'keyup'); run(.6); log.down = st();
  press('KeyD', 2.2); run(.3); log.side = st();   // 12/27 から、倒し続けるだけで端から次の取っ手へ移る（ジャンプなし。?hangAuto=0 で前）
  key('KeyS', 'keydown'); c.jumpBuf = .15; run(.05); key('KeyS', 'keyup'); run(1.2); log.eject = st();
  const m0 = H.stats.mantles;
  g.placeAt({ x: -35.6, y: .02, z: -8.5, yaw: Math.PI / 2 }); c.vel.set(0, 0, 0); run(.2);
  c.yaw = Math.PI / 2; key('KeyW', 'keydown'); c.jumpBuf = .15; run(.45); log.mGrab = st(); run(1.0); key('KeyW', 'keyup'); run(.3); log.mTop = st();
  log.mantled = H.stats.mantles - m0; log.stats = { ...H.stats };
  return log;
};
(async () => {
  const a = await open({ page: 'index.html', port: 8973, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&facade=0&hangWalls=0&hangUp=0' });   // 倒したまま つかんで伝う基本の動きを測るので、上の自動は切る（自動は hang-auto-browser）
  const r = await a.page.evaluate(scenario); const errs = a.errors.slice(); await a.close();
  check(r.holdsAtStart === 0, '?facade=0 の地図には取っ手が無い（試しの取っ手だけで測る）', `取っ手 ${r.holdsAtStart}`);
  check(r.grab.hang === 'T1' && Math.abs(r.grab.y - 1) < .05 && Math.abs(r.grab.x + 14.34) < .05, '地面から跳んで T1 をつかむ（足は取っ手の 2.0 m 下・壁から 0.34 m）', JSON.stringify(r.grab));
  check(r.view.view !== 'third' || (r.view.clip === 'hang' && r.view.action === 'parkourCatch' && r.view.err < .25), '人の見た目：ぶら下がりの姿勢（つかみの最初のコマ）・両手が取っ手から 0.25 m 以内', JSON.stringify(r.view));
  check(r.right.hang === 'T1' && r.right.z > r.grab.z + .8, '右へ伝う', `z ${r.grab.z} → ${r.right.z}`);
  check(r.left.hang === 'T1' && r.left.z < r.right.z - 1.5, '左へ伝う', `z ${r.right.z} → ${r.left.z}`);
  check(r.leftEnd.hang === 'T1' && Math.abs(r.leftEnd.z + 9.78) < .05, '端で止まる（落ちない）', `z ${r.leftEnd.z}`);
  check(r.up.hang === 'T2' && Math.abs(r.up.y - 2.6) < .05, '上へ跳び移る（T2）', JSON.stringify(r.up));
  check(r.down.hang === 'T1' && Math.abs(r.down.y - 1) < .05, '下へ降りる（T1）', JSON.stringify(r.down));
  check(r.side.hang === 'T3' && Math.abs(r.side.y - 1.2) < .05, '右へ倒し続けると、端から次の取っ手へ自分で移る（T3、1.5 m 先。ジャンプなし）', JSON.stringify(r.side));
  check(!r.eject.hang && r.eject.ground && r.eject.x < -17, '後ろへ跳んで壁から 3 m 以上離れて着く', JSON.stringify(r.eject));
  check(r.mantled === 1 && r.mTop.ground && Math.abs(r.mTop.y - 2.6) < .05, '低い屋根の縁をつかんで、壁へ倒し続けてよじ登る', JSON.stringify({ grab: r.mGrab, top: r.mTop }));
  check(errs.length === 0, 'ページのエラーなし', errs.slice(0, 3).join(' / '));
  const b = await open({ page: 'index.html', port: 8974, query: '&autoDodge=0&campRush=0&returnRush=0&loopRush=0&hang=0&facade=0&hangWalls=0' });
  const r0 = await b.page.evaluate(scenario); await b.close();
  check(!r0.grab?.hang && !r0.stats?.grabs, '?hang=0 ではつかまない', JSON.stringify(r0.grab));
  console.log(fail.length ? `\n${fail.length} 件 FAIL` : '\nledge-hang-browser: ok');
  process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
