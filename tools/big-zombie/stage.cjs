// 大物（docs/BIG_ZOMBIE_2026-12-25.md）を実ページで撮る・測るための土台。shots.cjs・bench から使う。
//   const { page, close } = await require('./stage.cjs')({ query: '...', map: 'index.html' });
// ページの中：window.BZ = { place(f), boss, spot, shot({from,to,fov}), film({from,to,fov}|{own}), step(n) } を用意する。
const { chromium } = require('playwright');
module.exports = async ({ query = '', map = 'index.html', width = 960, height = 540, level = 'hard', port = 18960, js = true } = {}) => {
  const base = await require('../qa-server.cjs')(port);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width, height } });
  await ctx.addInitScript(l => { window.__hold = true; try { localStorage.setItem('gunrun-challenge-difficulty-v1', l); } catch {} }, level);
  await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
  const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(300000);
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + map + '?unlock=all&campRush=0&returnRush=0&loopRush=0&shakeMoment=0' + (query ? '&' + query : ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && window.skyBossZombie && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 240000 });
  await page.evaluate(() => { window.__skyWantEvolved = true; window.__skyLoadEvolved?.(); });   // 本編は 30 コマ描いてから読む。ここは止めたまま進めるので、先に頼む
  await page.waitForFunction(() => (window.__skyInternals?.zombieModels?.() || []).some(m => m.kind === 'unity-evolved'), null, { timeout: 240000 });
  await page.waitForFunction(() => window.skyStartReadiness?.ready, null, { timeout: 240000 });   // 12/25：シェーダーがそろうとボタンが開く（shader-load.js）
  await page.evaluate(() => document.getElementById('bStart').click());
  await page.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.length >= 1, null, { timeout: 240000 });
  if (js) await page.evaluate(() => {
    const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, V = c.pos.constructor;
    g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
    const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
    const openDirs = (x, y, z, R) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
      for (let d = .3; d <= R && ok; d += .3) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.2) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
    // 前へ front m・後ろへ back m、幅 ±1.2 m の平らな床が続く所を探す（yaw はその向き）。
    const nodes = g.NAV.nodes.filter(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45); let spot = null, yaw = 0, best = null;
    for (const [front, back] of [[8, 8], [7.5, 6.5], [6.5, 6.5], [6, 5], [5.5, 4]]) { for (const n of nodes) { for (let k = 0; k < 8 && !spot; k++) { const a = k * Math.PI / 4, fx = -Math.sin(a), fz = -Math.cos(a); let ok = true;
      for (let d = -back; d <= front && ok; d += .4) for (const q of [-1.2, 0, 1.2]) { const x = n.x + fx * d - fz * q, z = n.z + fz * d + fx * q; if (!s.oe(x, n.y + .1, z, .35, 3) || !floorAt(x, z, n.y)) { ok = false; break; } }
      if (ok) { spot = n; yaw = a; best = [front, back]; } } if (spot) break; } if (spot) break; }
    const clear = () => { for (const z of s.Jt) { z.dead = true; z.remove = true; z.m?.root && (z.m.root.visible = false); } };
    const add = (x, y, z, boss) => { let q; if (boss) { const b = window.skyBossZombie; q = b.build ? b.build(g, x, y, z) : new g.Zombie(x, y, z); b.dress(q, 12); } else { q = new g.Zombie(x, y, z); q.kind = 'walker'; }
      q.spawnT = 0; q.onGround = true; g.zombies.push(q); return q; };
    const at = { x: spot.x, y: spot.y + .001, z: spot.z }, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const p = (front, right = 0, up = 0) => [at.x + f.x * front + r.x * right, at.y + up, at.z + f.z * front + r.z * right];   // 人の置き場から前へ・右へ・上へ（m）
    const home = () => { c.pos.set(at.x, at.y, at.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.pitch = -.05; c.state = 'normal'; c.onGround = true; c.h = 1.75; c.invuln = 0; c.life = 3; c.jumpBuf = 0; g.GAME.over = false; s.z.t = Math.min(s.z.t, 60); };
    const G = g.debug.camera, cam = new (G.constructor)(50, 16 / 9, .05, 900);
    const shot = ({ from, to, fov = 42, own = false }) => {
      const keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov };
      if (!own) { cam.position.set(...from); cam.lookAt(new V(...to)); cam.updateMatrixWorld(true); G.position.copy(cam.position); G.quaternion.copy(cam.quaternion); G.fov = fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true); }
      for (const z of s.Jt) if (!z.remove && z.m?.root) z.m.root.visible = true;
      g.debug.renderer.render(g.debug.scene, G); const url = g.debug.renderer.domElement.toDataURL('image/jpeg', .9);
      G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true); return url; };
    // 1 コマ進めて、そのコマの描画のカメラだけを差し替えて撮る。shot は同じコマをもう 1 回描くので、反応・着地などの姿勢のずれが 2 重に掛かる（体が床に沈んで見える）。
    let view = null; const R = g.debug.renderer, draw = R.render;
    R.render = function (scene, camera) {
      if (!view || view.own || camera !== G) return draw.call(this, scene, camera);
      const keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov }, v = typeof view.from === 'function' ? view.from() : view;
      cam.position.set(...v.from); cam.lookAt(new V(...v.to)); G.position.copy(cam.position); G.quaternion.copy(cam.quaternion); G.fov = v.fov || 42; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
      for (const z of s.Jt) if (!z.remove && z.m?.root) z.m.root.visible = true;   // プレイ中のカメラの外の体は、エンジンが描かない
      draw.call(this, scene, camera); G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
    };
    const film = v => { view = v; g.frameOnce(dt); const url = R.domElement.toDataURL('image/jpeg', .9); view = null; return url; };
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    window.BZ = { g, c, s, dt, V, at, yaw, f, r, p, best, clear, add, home, shot, film, key, floorAt, step(n = 1) { for (let i = 0; i < n; i++) g.frameOnce(dt); } };
    clear(); home();
  });
  return { page, errors, base, close: () => browser.close() };
};
