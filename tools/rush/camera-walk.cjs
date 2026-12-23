// 疾走感のカメラ（rush-feel.js）の前後を、町じゅうを走らせて比べる：人が隠れるほど寄る割合・カメラが壁に入る割合・人の画面の位置・コマごとの跳び。
//   node tools/rush/camera-walk.cjs [index.html|temple.html] [本数=160]        かんたん操作（親指を画面の向きへ倒す。カメラの向きが操作に戻るので、跡は数 cm 変わる）
//   MODE=before node tools/rush/camera-walk.cjs …                              視点を自分で回す操作（カメラは操作に戻らない。前後で走った跡が 1 cm も変わらないこと）
const { open } = require('../temple/harness.cjs');
const MODE = process.env.MODE === 'before' ? 'before' : 'after', PAGE = process.argv[2] || 'index.html', RUNS = +process.argv[3] || 160;
(async () => {
  const rows = {};
  for (const [name, query] of [['前', '&rush=0&scarf=0'], ['後', '']]) {
    const { page, errors, close } = await open({ page: PAGE, port: 8881, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: '&paraglider=0&camera=' + MODE + query });
    rows[name] = await page.evaluate(async ([RUNS, MODE]) => {
      const g = __game, I = __skyInternals, c = g.P, rr = g.debug.renderer, cam = g.debug.camera; rr.render = () => {}; rr.clear = () => {};
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.life = 3; g.GAME.over = false; I.z.t = 5; for (const z of g.zombies) { z.dead = true; z.remove = true; } I.U.gunOn = false; };
      const nodes = g.NAV.nodes, V = cam.position.clone(), W = cam.position.clone(), out = { frames: 0, hidden: 0, inWall: 0, offX: 0, offY: 0, jerk: [], path: 0, sizes: [], falls: 0 };
      for (let r = 0; r < RUNS; r++) {
        const n = nodes[Math.floor(rnd() * nodes.length)]; let yaw = rnd() * 6.283, turn = (rnd() - .5) * 3; const jumpAt = 20 + Math.floor(rnd() * 80), slideAt = 40 + Math.floor(rnd() * 80);
        for (const k of Object.keys(g.keys)) g.keys[k] = false; quiet(); g.setMode('play'); try { g.placeAt({ x: n.x, y: n.y, z: n.z, yaw }); } catch { continue; } c.vel.set(0, 0, 0);
        Object.assign(c, { jumpBuf: 0, slideBuf: 0, hookPressed: false, crouchPressed: false }); let last = null, lastV = null;
        for (let i = 0; i < 150; i++) {
          quiet(); if (i % 45 === 0) turn = (rnd() - .5) * 3.4; yaw += turn / 60; if (MODE === 'before') { c.yaw = yaw; g.keys.KeyW = true; } else { const a = skyFollowCamera.view.yaw - yaw; Object.assign(I.inputState, { on: true, id: 1, x: Math.sin(a), y: -Math.cos(a) }); }
          if (i === jumpAt) c.jumpBuf = .15; if (i === slideAt) c.crouchPressed = true;
          g.frameOnce(1 / 60); if (i < 12) { last = null; continue; }
          out.frames++; if (document.body.dataset.skyHumanView !== 'third') out.hidden++;
          const p = cam.position; if (!I.oe(p.x, p.y - .08, p.z, .08, .16)) out.inWall++;
          cam.updateMatrixWorld(true); V.set(c.pos.x, c.pos.y + .9, c.pos.z).project(cam); if (Math.abs(V.x) > .75) out.offX++; if (Math.abs(V.y) > .8) out.offY++;
          W.copy(p).sub(c.pos); if (last) { const v = W.clone().sub(last); if (lastV) out.jerk.push(v.clone().sub(lastV).length()); lastV = v; } last = W.clone();
        }
        out.path += Math.round(c.pos.x * 100) + Math.round(c.pos.z * 100);
        if (r % 20 === 0) await new Promise(q => setTimeout(q));
      }
      out.jerk.sort((a, b) => a - b); const q = p => +(out.jerk[Math.floor(out.jerk.length * p)] * 100).toFixed(2);
      return { コマ: out.frames, '人が隠れる%': +(out.hidden / out.frames * 100).toFixed(2), 'カメラが壁の中%': +(out.inWall / out.frames * 100).toFixed(2), '人が左右の端%': +(out.offX / out.frames * 100).toFixed(2), '人が上下の端%': +(out.offY / out.frames * 100).toFixed(2), 'カメラの揺れcm（1コマの速さの変わり）50/95/99%': [q(.5), q(.95), q(.99)], 走った跡: out.path };
    }, [RUNS, MODE]);
    console.log(name, JSON.stringify(rows[name]), errors.length ? errors.slice(0, 3) : ''); await close();
  }
  if (MODE === 'before' && rows.前.走った跡 !== rows.後.走った跡) { console.error('動きが変わっている（見た目だけのはず）'); process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
