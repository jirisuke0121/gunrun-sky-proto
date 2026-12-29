// 押しと結果の動画（前と今を同じ操作で比べる。12/29、docs/WALL_KICKS_2026-12-28.md 11 章）。プレイ中のカメラ・追手なし。
//   ROOT=<版のフォルダ> OUT=<フォルダ> SCENE=barStraight|barLean|kick|west|angle node tools/wall-kicks/press-film.cjs   → 連番の jpg と log.json（コマごとの倒す向き・押し）
const path = require('path'), fs = require('fs'), E = process.env, ROOT = E.ROOT || path.resolve(__dirname, '../..'), { open } = require(path.join(ROOT, 'tools/temple/harness.cjs')), FPS = 30;
(async () => { const { page, close, errors } = await open({ page: 'index.html', port: +E.PORT || 9760, difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&unlock=all&paraglider=0&manualFire=1' + (E.QUERY || ''), viewport: { width: 844, height: 390 } });
  await page.evaluate(() => { const R = __game.debug.renderer; window.__r = R.render; window.__c = R.clear; });   // lib.js が描画を空にするので、先に覚える
  await page.addScriptTag({ path: path.join(ROOT, 'tools/flow/lib.js') }); await page.waitForTimeout(2500);
  for (const name of E.SCENE.split(',')) { const OUT = path.join(E.OUT, name); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
    await page.evaluate(name => { const g = __game, c = g.P, R = g.debug.renderer; 
      const route = n => __skyWallRunRoutes.find(r => r.name === n), at = (r, back, off) => { const [x, y, z] = r.at, [nx, nz] = r.normal, [dx, dz] = r.direction, px = x - dx * back + nx * off, pz = z - dz * back + nz * off; return [px, g.st(px, pz).filter(v => v <= y + .6 && v > y - 2.6).sort((a, b) => b - a)[0], pz]; }, turn = (r, A) => { const a = A * Math.PI / 180, [nx, nz] = r.normal, [dx, dz] = r.direction; return [dx * Math.cos(a) - nx * Math.sin(a), dz * Math.cos(a) - nz * Math.sin(a)]; };
      const bar = { at: [36.2, 7, -.1], dir: [.2, -1], jumpAt: p => p.z < -1.4, sec: 5 }, E = route('東の隙間'), W = route('リング西壁');
      const S = { barStraight: { ...bar, bar: true }, barLean: { ...bar, bar: true, lean: true, kick: .3, sec: 5.5 }, kick: { at: at(E, 4, .9), dir: turn(E, 8), jumpT: .25, wall: .8, sec: 3 }, west: { at: at(W, 9, .6), dir: turn(W, 6), jumpT: .45, wall: .2, sec: 3.6 }, angle: { at: at(E, 4, 1.3), dir: turn(E, -10), jumpT: .25, sec: 3 } }[name];
      g.GAME.t = 30; F.reset(...S.at, F.yawTo(...S.dir)); g.placeAt({ x: S.at[0], y: S.at[1], z: S.at[2], yaw: F.yawTo(...S.dir) }); R.render = R.clear = () => {}; for (let i = 0; i < 30; i++) { F.quiet(); g.frameOnce(1 / 60); }   // 続けて描くと WebGL が切れて、ベージュ一色になる
      c.pos.set(S.at[0], S.at[1] + .01, S.at[2]); c.vel.set(0, 0, 0); for (const k in skyWallKicks.list) skyWallKicks.last[k] = -1e9; if (name === 'kick' || name === 'west') skyWallKicks.last.window = g.GAME.t; if (name === 'west') skyWallKicks.last.alley = g.GAME.t;
      window.__S = { ...S, i: 0, up: 0, t0: null, k0: null, n: 0, flash: 0, tail: 0 }; }, name);
    const log = []; const sec = await page.evaluate(() => __S.sec);
    for (let k = 0; k < sec * FPS; k++) { const d = await page.evaluate(() => { const g = __game, c = g.P, K = g.keys, S = __S, R = g.debug.renderer, key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); }, press = () => { key('keydown'); S.up = 4; S.flash = 14; S.n++; };
        for (let j = 0; j < 2; j++) { F.quiet(); const a = window.skySwing?.active, busy = skyWallKicks.active; K.KeyW = true; K.KeyD = !!(S.lean && a); if (!busy && !(S.n > 1)) c.yaw = a ? F.yawTo(...a.direction) : F.yawTo(...S.dir); if (S.up && --S.up === 0) key('keyup');
          if (S.n === 0 && (S.jumpAt ? S.jumpAt(c.pos) && c.onGround : S.i / 60 >= S.jumpT)) press();
          else if (S.n === 1 && S.bar && a && a.angle > .55 && a.omega > .9) press(); else if (S.n === 2 && S.kick && busy?.id === 'wall' && busy.t > busy.p.T0 + S.kick) press();
          if (S.wall && c.state === 'wallrun' && S.t0 === null) S.t0 = S.i; if (S.n === 1 && S.wall && S.t0 !== null && S.i >= S.t0 + S.wall * 60) press();
          if (S.flash) S.flash--; R.render = j ? __r : () => {}; R.clear = j ? __c : () => {}; g.frameOnce(1 / 60); S.i++; }
        return { press: S.flash > 0, n: S.n, lean: !!K.KeyD, state: skyWallKicks.active ? skyWallKicks.active.k + '.' + skyWallKicks.active.id : window.skySwing?.active ? 'swing' : c.state, ground: c.onGround, p: c.pos.toArray().map(v => +v.toFixed(1)), falls: g.stats.falls | 0 }; });
      log.push(d); fs.writeFileSync(`${OUT}/${String(k).padStart(4, '0')}.jpg`, await page.screenshot({ type: 'jpeg', quality: 90 })); }
    await page.evaluate(() => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true })); __game.keys.KeyW = __game.keys.KeyD = false; });
    fs.writeFileSync(OUT + '/log.json', JSON.stringify(log)); let was = ''; console.log(name, log.map((l, i) => { const s = l.state + (l.ground ? '床' : '') + ' 押' + l.n; if (s === was) return ''; was = s; return (i / FPS).toFixed(1) + ':' + s + l.p; }).filter(Boolean).join('  ')); }
  const bad = errors.filter(e => !/404|ERR_/.test(e)); if (bad.length) console.log(bad.slice(0, 2)); await close(); })().catch(e => { console.error(e); process.exit(1); });
