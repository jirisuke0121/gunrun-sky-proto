// カメラの居場所（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md の 4 章）を実ゲームで：壁を背にしても人が見えて、終わった時・止めた時・夜明けの場面でも壁だけにならず、撃てる。
//   node bench/camera-room-browser.cjs [touch|mouse]
const { open } = require('../tools/temple/harness.cjs');
const calm = s => s.active && s.min > Math.min(1.5, s.from - .1) && s.walls <= 3 && s.jump < .5 && s.step < .5;
const only = process.argv[2]; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const SPOTS = [[3, 0, -15, 0], [12, 0, -3, 90], [-12, 0, 12, 0]];   // 背中が壁の所（x, 足元, z, 向き＝北から時計回りの度）
const PRESSED = { 'index.html': [[61.52, 3.6, 1, 270], [-55.93, 0, 3, 270], [-58, 0, -.27, 180], [-50, 2.8, -5.17, 180], [-46.63, 0, -3, 270], [40.17, 0, 5, 270]], 'temple.html': [[-43, 0, 14, 90], [7, 0, -17, 0], [29, 0, -19, 270]] };   // 背中が壁にぴったり（体の端から 1 cm）の所。−30°・0°・30° を向く
const DAWNS = [[-42.8, 0, 11.05, 0], [-26.8, 0, 7.3, 60], [-47.26, 6.2, 1.36, 10], [21.74, -.35, -1.18, 8]];   // 前は、朝の場面でカメラが人の頭を通り抜けた・人が壁の中を引き上げられた所
(async () => { let port = +(process.env.PORT || 8953);
  for (const mode of only ? [only] : ['touch', 'mouse']) { const g = await open({ page: 'index.html', port: port++, difficulty: 'normal', touch: mode === 'touch', viewport: { width: 844, height: 390 }, query: '&paraglider=0&manualFire=1&autoDodge=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&trap=0' });
    try { const r = await g.page.evaluate(async ([SPOTS, DAWNS, PRESSED]) => { const g = __game, I = __skyInternals, c = g.P, cam = g.debug.camera, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const see = () => ({ near: +cam.near.toFixed(2), d: +Math.hypot(cam.position.x - c.pos.x, cam.position.y - c.pos.y - 1.5, cam.position.z - c.pos.z).toFixed(2), view: document.body.dataset.skyHumanView });
        const wallAhead = () => { const o = window.skyCamRoom.start(cam, { x: c.pos.x, y: c.pos.y + 1.1, z: c.pos.z }), dx = c.pos.x - o.x, dy = c.pos.y + 1.1 - o.y, dz = c.pos.z - o.z, l = Math.hypot(dx, dy, dz) || 1; return !!I.raycast(o.x, o.y, o.z, dx / l, dy / l, dz / l, Math.max(.01, l - .3)); };   // 描き始める所から人まで、ふさぐ物があるか
        const yawOf = d => { const a = d * Math.PI / 180; return Math.atan2(-Math.sin(a), Math.cos(a)); };
        const put = ([x, y, z, deg], n = 40) => { const yaw = yawOf(deg); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.over = false; g.GAME.overT = 0; g.GAME.t = 60; c.life = 3; c.state = 'normal'; g.placeAt({ x, y: y + .01, z, yaw }); window.skyFollowCamera?.reset?.(); for (let i = 0; i < n; i++) { c.yaw = yaw; c.vel.set(0, c.vel.y, 0); c.invuln = 1e9; g.frameOnce(1 / 60); } return yaw; };
        // 時間切れ（逃げ切った）→ 夜明けの場面を n コマ：近さ・間の壁・1 コマの動き（人から見たカメラ・人そのもの）・吊り上げられる間に体が壁に入るか
        const dawn = (s, yaw, o, n = 150) => { put(s); g.zombies.push(...[0, 1].map(q => new g.Zombie(c.pos.x + Math.sin(s[0] + q) * 5, c.pos.y, c.pos.z + Math.cos(s[0] + q) * 5))); g.GAME.t = 119.99; for (let k = 0; k < 12 && !g.GAME.over; k++) { c.yaw = yaw; g.frameOnce(1 / 60); } const over = { ...see(), wall: wallAhead(), over: g.GAME.over }; if (!window.skyClearScene.active()) window.skyClearScene.start();
          let min = 99, walls = 0, jump = 0, step = 0, inside = 0, hoist = 0; const was = cam.position.clone(), p = c.pos.clone(), S = window.skyClearScene, active = S.active();
          for (let i = 0; i < n && S.active(); i++) { was.copy(cam.position).sub(c.pos); p.copy(c.pos); g.frameOnce(1 / 60); if (!S.active()) break; min = Math.min(min, see().d); if (!S.hoisting()) walls += wallAhead() ? 1 : 0; jump = Math.max(jump, was.distanceTo(cam.position.clone().sub(c.pos))); step = Math.max(step, p.distanceTo(c.pos)); if (S.hoisting()) { hoist++; inside += !I.oe(c.pos.x, c.pos.y + .06, c.pos.z, .29, 1.6); } }
          o.scene = { from: over.d, min, walls, jump: +jump.toFixed(2), step: +step.toFixed(2), hoist, inside, active }; return over; };
        const out = [];
        for (const s of SPOTS) { const o = { at: s.join(',') }; let yaw = put(s); o.play = see(); o.playWall = wallAhead();
          // 噛まれた直後の点滅の間も、前 2.6 m の追手に狙いが合って当たる
          { Object.assign(g.S, { gunOn: true, aimAuto: true, weapon: 0, autoFire: false }); const a = s[3] * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), Z = new g.Zombie(c.pos.x + fx * 2.6, c.pos.y, c.pos.z + fz * 2.6); Z.kind = 'walker';   // 犬（6 体に 1 体）だと、(3, 0, −15) では前の板壁 0.95 m に隠れて狙えない（正しい動き。前の版も同じ）
            g.zombies.push(Z); let n = 0, lock = 0, off = 0, offLock = 0, shots = 0, hits = 0;
            const hold = () => { Z.dead = false; Z.remove = false; Z.hp = 1e6; Z.spawnT = 0; Z.pos.set(c.pos.x + fx * 2.6, c.pos.y, c.pos.z + fz * 2.6); Z.vel?.set?.(0, 0, 0); c.yaw = yaw; c.vel.set(0, c.vel.y, 0); c.life = 3; };
            for (let i = 0; i < 60; i++) { hold(); c.invuln = I.ceRef() + 1; const dim = !!window.skyBite?.blinkOff, s0 = g.stats.shots, h0 = g.stats.hits; Object.assign(I.Et, { ammo: 8, reloadT: 0, fireCD: dim ? 0 : 9, trigger: dim ? .25 : 0 });   // 体を描かないコマだけで撃つ
              g.frameOnce(1 / 60); shots += g.stats.shots - s0; hits += g.stats.hits > h0 ? 1 : 0; hold(); const l = I.aimTarget() === Z; n++; lock += l; if (window.skyBite?.blinkOff) { off++; offLock += l; } } I.Et.trigger = I.Et.fireCD = 0; o.aim = { n, lock, off, offLock, shots, hits }; }
          // 止めた画面
          yaw = put(s); I.An('pause'); for (let i = 0; i < 6; i++) g.frameOnce(1 / 60); o.pause = { ...see(), wall: wallAhead() }; I.An('play'); g.frameOnce(1 / 60);
          o.over = dawn(s, yawOf(s[3]), o); I.An('menu'); g.frameOnce(1 / 60); o.menuNear = +cam.near.toFixed(2); I.An('play'); out.push(o); }
        const dawns = DAWNS.map(s => { const o = { at: s.join(',') }; dawn(s, yawOf(s[3]), o, 410); I.An('menu'); g.frameOnce(1 / 60); I.An('play'); return o; });
        const dark = () => { const m = g.debug.scene.getObjectByName('Cut walls'); return m?.visible ? m.geometry.drawRange.count / 36 : 0; };
        // 背中が壁にぴったり：体が消えず、壁だけにならない
        const pressed = PRESSED.flatMap(s => [-30, 0, 30].map(t => { put([s[0], s[1], s[2], s[3] + t]); return { at: s.join(',') + (t ? (t > 0 ? '＋' : '−') + Math.abs(t) + '°' : ''), ...see(), wall: wallAhead() }; }));
        // 家の横（右の肩の側が家）：家を消して中を覗かず、肩の側を替える
        put([44, 0, 4.6, 90], 80); const beside = { ...see(), side: window.skyCamRoom.state.side };
        // せまい路地で後ろも壁：両側の家は、切れた所を暗い壁として描く（前に使っていた (−64, 0, 14) は、建物の角の直し＝map-prune.js の ARCHES で後ろが開いた）
        put([-57, 0, 8, 180]); const alley = { ...see(), dark: dark() };
        // 人のすぐ後ろ（描いていない所）に立つ追手：下向きの矢印が出る
        put([-49, 0, 8, 90]); { const Z = new g.Zombie(-50.2, c.pos.y, 7), yaw = yawOf(90); g.zombies.push(Z); window.__keep = () => { Z.dead = Z.remove = false; Z.spawnT = 0; Z.rise = null; Z.stun = 0; Z.pos.set(-50.2, c.pos.y, 7); Z.vel?.set?.(0, 0, 0); c.invuln = 1e9; c.yaw = yaw; c.vel.set(0, c.vel.y, 0); }; for (let i = 0; i < 4; i++) { window.__keep(); g.frameOnce(1 / 60); } window.__keep(); }
        const strip = await new Promise(done => { let n = 6; const tick = () => { if (--n > 0) return requestAnimationFrame(tick); const p = [...document.querySelectorAll('.edge-pin.pursuer')].filter(e => !e.hidden).map(e => { const q = e.getBoundingClientRect(); return [(q.x + q.width / 2) / innerWidth, (q.y + q.height / 2) / innerHeight].map(v => +v.toFixed(2)); }), e = cam.matrixWorld.elements, Z = g.zombies[0]; done({ ...see(), depth: +-((Z.pos.x - cam.position.x) * e[8] + (Z.pos.y + 1.1 - cam.position.y) * e[9] + (Z.pos.z - cam.position.z) * e[10]).toFixed(2), pins: p }); }; requestAnimationFrame(tick); });
        // 開けた所へ出れば、描き始める近さは元どおり
        put([0, 8, 6, 0]); return { out, dawns, pressed, beside, alley, strip, open: see(), openDark: dark(), base: cam.userData.skyNear }; }, [SPOTS, DAWNS, PRESSED['index.html']]);
      for (const o of r.out) { const w = mode + ' ' + o.at + '：';
        check(o.play.d > 1.8 && o.play.near > .5 && o.play.view === 'third' && !o.playWall, w + '壁を背にしても、離れたまま人が見える ' + JSON.stringify(o.play));
        check(o.aim.lock >= o.aim.n * .95 && o.aim.offLock >= o.aim.off * .95 && o.aim.off > 5 && o.aim.shots > 5 && o.aim.hits >= o.aim.shots * .9, w + '噛まれた直後の点滅の間も狙いが合い、撃てば当たる ' + JSON.stringify(o.aim));
        check(o.pause.near > .5 && !o.pause.wall, w + '止めた画面でも、後ろの壁を描かない ' + JSON.stringify(o.pause));
        check(o.over.over && o.over.near > .5 && !o.over.wall, w + '終わった瞬間も、後ろの壁を描かない ' + JSON.stringify(o.over));
        check(calm(o.scene), w + '夜明けの場面で、目の前まで寄らない・壁が挟まらない・跳ばない ' + JSON.stringify(o.scene)); }
      for (const o of r.dawns) check(calm(o.scene) && (!o.scene.hoist || o.scene.inside === 0), mode + ' ' + o.at + '：夜明けの場面で、人の頭を通り抜けない・跳ばない・壁の中を引き上げられない ' + JSON.stringify(o.scene));
      const squeezed = r.pressed.filter(o => o.d < 1.5 || o.view !== 'third' || o.wall); check(!squeezed.length, mode + '：背中が壁にぴったりでも、人が見える（' + r.pressed.length + ' 通り。だめ ' + squeezed.length + '）' + squeezed.slice(0, 3).map(o => JSON.stringify(o)).join(' '));
      check(r.beside.near < .3 && r.beside.d > 2.3 && r.beside.side < .9 && r.beside.view === 'third', mode + '：家の横では、家を消さずに肩の側を替える ' + JSON.stringify(r.beside));
      check(r.alley.near > .5 && r.alley.dark >= 1 && r.alley.view === 'third', mode + '：路地では、切れた家を暗い壁として描く ' + JSON.stringify(r.alley));
      check(r.strip.near > .5 && r.strip.depth < r.strip.near && r.strip.pins.length === 1 && r.strip.pins[0][1] > .5, mode + '：すぐ後ろの、描いていない所の追手に、下向きの矢印 ' + JSON.stringify(r.strip));
      check(Math.abs(r.open.near - r.base) < 1e-6 && r.open.d > 2.5 && r.openDark === 0, mode + '：開けた所では元の近さ ' + JSON.stringify(r.open));
      const err = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!err.length, mode + '：エラーなし ' + err.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  // 寺でも同じ（壁が何枚もの箱でできている）
  if (!only || only === 'touch') { const g = await open({ page: 'temple.html', port: port++, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: '&paraglider=0&manualFire=1&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' });
    try { const r = await g.page.evaluate(PRESSED => { const g = __game, I = __skyInternals, c = g.P, cam = g.debug.camera, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        return PRESSED.flatMap(s => [-30, 0, 30].map(t => { const a = (s[3] + t) * Math.PI / 180, yaw = Math.atan2(-Math.sin(a), Math.cos(a)); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 60; c.life = 3; c.state = 'normal'; g.placeAt({ x: s[0], y: s[1] + .01, z: s[2], yaw }); window.skyFollowCamera?.reset?.(); for (let i = 0; i < 40; i++) { c.yaw = yaw; c.vel.set(0, c.vel.y, 0); c.invuln = 1e9; g.frameOnce(1 / 60); }
          return { at: s.join(',') + ' ' + t + '°', near: +cam.near.toFixed(2), d: +Math.hypot(cam.position.x - c.pos.x, cam.position.y - c.pos.y - 1.5, cam.position.z - c.pos.z).toFixed(2), view: document.body.dataset.skyHumanView }; })); }, PRESSED['temple.html']);
      const bad = r.filter(o => o.d < 1.5 || o.view !== 'third'); check(!bad.length, '寺：背中が壁にぴったりでも、人が見える（' + r.length + ' 通り。だめ ' + bad.length + '）' + bad.slice(0, 3).map(o => JSON.stringify(o)).join(' ')); const err = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!err.length, '寺：エラーなし ' + err.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
