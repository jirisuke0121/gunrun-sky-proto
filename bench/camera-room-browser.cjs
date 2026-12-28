// カメラの居場所（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md の 4 章）を実ゲームで：壁を背にしても人が見えて、終わった時・止めた時・夜明けの場面でも壁だけにならず、撃てる。
//   node bench/camera-room-browser.cjs [touch|mouse]
const { open } = require('../tools/temple/harness.cjs');
const only = process.argv[2]; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const SPOTS = [[3, 0, -15, 0], [12, 0, -3, 90], [-12, 0, 12, 0]];   // 背中が壁の所（x, 足元, z, 向き＝北から時計回りの度）
(async () => { let port = +(process.env.PORT || 8953);
  for (const mode of only ? [only] : ['touch', 'mouse']) { const g = await open({ page: 'index.html', port: port++, difficulty: 'normal', touch: mode === 'touch', viewport: { width: 844, height: 390 }, query: '&paraglider=0&manualFire=1&autoDodge=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&trap=0' });
    try { const r = await g.page.evaluate(SPOTS => { const g = __game, I = __skyInternals, c = g.P, cam = g.debug.camera, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const see = () => ({ near: +cam.near.toFixed(2), d: +Math.hypot(cam.position.x - c.pos.x, cam.position.y - c.pos.y - 1.5, cam.position.z - c.pos.z).toFixed(2), view: document.body.dataset.skyHumanView });
        const wallAhead = () => { const o = window.skyCamRoom.start(cam, { x: c.pos.x, y: c.pos.y + 1.1, z: c.pos.z }), dx = c.pos.x - o.x, dy = c.pos.y + 1.1 - o.y, dz = c.pos.z - o.z, l = Math.hypot(dx, dy, dz) || 1; return !!I.raycast(o.x, o.y, o.z, dx / l, dy / l, dz / l, Math.max(.01, l - .3)); };   // 描き始める所から人まで、ふさぐ物があるか
        const yawOf = d => { const a = d * Math.PI / 180; return Math.atan2(-Math.sin(a), Math.cos(a)); };
        const put = ([x, y, z, deg], n = 40) => { const yaw = yawOf(deg); g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.over = false; g.GAME.overT = 0; g.GAME.t = 60; c.life = 3; c.state = 'normal'; g.placeAt({ x, y: y + .01, z, yaw }); window.skyFollowCamera?.reset?.(); for (let i = 0; i < n; i++) { c.yaw = yaw; c.vel.set(0, c.vel.y, 0); c.invuln = 1e9; g.frameOnce(1 / 60); } return yaw; };
        const out = [];
        for (const s of SPOTS) { const o = { at: s.join(',') }; let yaw = put(s); o.play = see(); o.playWall = wallAhead();
          // 噛まれた直後の点滅の間も、前 2.6 m の追手に狙いが合って当たる
          { Object.assign(g.S, { gunOn: true, aimAuto: true, weapon: 0, autoFire: false }); const a = s[3] * Math.PI / 180, fx = Math.sin(a), fz = -Math.cos(a), Z = new g.Zombie(c.pos.x + fx * 2.6, c.pos.y, c.pos.z + fz * 2.6); g.zombies.push(Z); let n = 0, lock = 0, off = 0, offLock = 0;
            const hold = () => { Z.dead = false; Z.remove = false; Z.hp = 1e6; Z.spawnT = 0; Z.pos.set(c.pos.x + fx * 2.6, c.pos.y, c.pos.z + fz * 2.6); Z.vel?.set?.(0, 0, 0); c.yaw = yaw; c.vel.set(0, c.vel.y, 0); c.life = 3; };
            for (let i = 0; i < 60; i++) { hold(); c.invuln = I.ceRef() + 1; g.frameOnce(1 / 60); hold(); const l = I.aimTarget() === Z; n++; lock += l; if (window.skyBite?.blinkOff) { off++; offLock += l; } } o.aim = { n, lock, off, offLock }; }
          // 止めた画面
          yaw = put(s); I.An('pause'); for (let i = 0; i < 6; i++) g.frameOnce(1 / 60); o.pause = { ...see(), wall: wallAhead() }; I.An('play'); g.frameOnce(1 / 60);
          // 時間切れ（逃げ切った）→ 夜明けの場面：1.5 m より寄らない・間に壁を描かない
          yaw = put(s); g.GAME.t = 119.99; let k = 0; for (; k < 12 && !g.GAME.over; k++) { c.yaw = yaw; g.frameOnce(1 / 60); } o.over = { ...see(), wall: wallAhead(), over: g.GAME.over }; if (!window.skyClearScene.active()) window.skyClearScene.start(); let min = 99, walls = 0, jump = 0; const was = cam.position.clone();
          for (let i = 0; i < 150; i++) { was.copy(cam.position); g.frameOnce(1 / 60); min = Math.min(min, see().d); walls += wallAhead() ? 1 : 0; jump = Math.max(jump, was.distanceTo(cam.position)); } o.scene = { min, walls, jump: +jump.toFixed(2), active: window.skyClearScene.active() }; I.An('menu'); g.frameOnce(1 / 60); o.menuNear = +cam.near.toFixed(2); I.An('play'); out.push(o); }
        // 開けた所へ出れば、描き始める近さは元どおり
        put([0, 8, 6, 0]); return { out, open: see(), base: cam.userData.skyNear }; }, SPOTS);
      for (const o of r.out) { const w = mode + ' ' + o.at + '：';
        check(o.play.d > 1.8 && o.play.near > .5 && o.play.view === 'third' && !o.playWall, w + '壁を背にしても、離れたまま人が見える ' + JSON.stringify(o.play));
        check(o.aim.lock >= o.aim.n * .95 && o.aim.offLock >= o.aim.off * .95 && o.aim.off > 5, w + '噛まれた直後の点滅の間も狙いが合う ' + JSON.stringify(o.aim));
        check(o.pause.near > .5 && !o.pause.wall, w + '止めた画面でも、後ろの壁を描かない ' + JSON.stringify(o.pause));
        check(o.over.over && o.over.near > .5 && !o.over.wall, w + '終わった瞬間も、後ろの壁を描かない ' + JSON.stringify(o.over));
        check(o.scene.active && o.scene.min > 1.5 && o.scene.walls === 0 && o.scene.jump < .9, w + '夜明けの場面で、目の前まで寄らない・壁が挟まらない・跳ばない ' + JSON.stringify(o.scene)); }
      check(Math.abs(r.open.near - r.base) < 1e-6 && r.open.d > 2.5, mode + '：開けた所では元の近さ ' + JSON.stringify(r.open));
      const err = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!err.length, mode + '：エラーなし ' + err.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
