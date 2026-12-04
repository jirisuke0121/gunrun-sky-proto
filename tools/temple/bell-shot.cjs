// v19：鐘を撞いた瞬間を撮る（設計書用）。鐘楼の上に追手を 3 体置き、鐘を撞いて 0.2 秒後・0.5 秒後を撮る。撞ける間の光も 1 枚。
// node tools/temple/bell-shot.cjs [出力フォルダ]
const path = require('node:path'); const { open } = require('./harness.cjs');
const outDir = process.argv[2] || '/home/claude/work/out';
(async () => {
  const { page, errors, close } = await open({});
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  const shot = async (name, from, to, fov = 70) => { await page.evaluate(({ from, to, fov }) => { const d = __game.debug, T = SKY_TEMPLE, cam = d.camera.clone(), [x, y, z] = T.at(...from), [tx, ty, tz] = T.at(...to);
    cam.fov = fov; cam.near = 0.1; cam.far = 600; cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); d.renderer.render(d.scene, cam); }, { from, to, fov });
    await page.screenshot({ path: path.join(outDir, name + '.png') }); };
  await page.evaluate(() => { const g = __game, s = __skyInternals, c = g.P, T = SKY_TEMPLE; T.startAt = [36, 5.8, 9.6]; g.startGame(); T.startAt = null;
    for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
    g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true; Object.assign(g.S, { sendLog: false, autoFire: false, aimAuto: false, stalkerOn: false }); c.invuln = 1e9;
    for (const [e, n] of [[11.5, 28.4], [14.2, 25.0], [13.4, 27.6]]) { const [x, y, z] = T.at(e, n, 4.6), zb = new g.Zombie(x, y + .003, z); Object.assign(zb, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, speedMul: 1 }); zb.yaw = 1.2; g.zombies.push(zb); }
    for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); skyTempleBell.last = -1e9; });
  await shot('shot-v19-bell-ready', [24, 15, 9.5], [12.5, 26.5, 6], 62);
  await page.evaluate(() => { skyTempleBell.strike(); for (let i = 0; i < 9; i++) __game.frameOnce(1 / 60); });
  await shot('shot-v19-bell-strike', [24, 15, 9.5], [12.5, 26.5, 5], 62);
  await page.evaluate(() => { for (let i = 0; i < 30; i++) __game.frameOnce(1 / 60); });
  await new Promise(r => setTimeout(r, 120));
  await shot('shot-v19-bell-after', [24, 15, 9.5], [12.5, 26.5, 3], 62);
  console.log(JSON.stringify({ errors })); await close();
})().catch(e => { console.error(e); process.exit(1); });
