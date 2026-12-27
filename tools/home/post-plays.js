// マップ一覧の動画の「走者が実際に動くカット」の台本（ページの中で動く。tools/home/post-flight.cjs が読み込む）。
// 入力（前進・ジャンプ）だけを台本で決め、動きはゲームの物理のまま（promo/video/shots.js と同じ作り）。追手は写さない。
// 1 つの台本 = { pre: 撮る前に進める歩数（1/60 秒）, setup(), tick(i), cam(i) → [目, 見る先, 視野角] }。寺の座標は T(東, 北, 高さ)。
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U, D = g.debug;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), EAST = yawTo(1, 0), WEST = yawTo(-1, 0), NORTH = yawTo(0, -1);
  const T = (e, n, h) => window.SKY_TEMPLE.at(e, n, h);
  const st = {}, F = { x: 0, y: 0, z: 0 };
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC', 'KeyE', 'KeyQ']) K[k] = !!o[k]; };
  const place = (x, y, z, yaw) => { try { g.placeAt({ x, y, z, yaw }); } catch {} c.pos.set(x, y, z); c.vel.set(0, 0, 0); c.yaw = yaw; c.pitch = 0; c.onGround = true; c.state = 'normal'; c.lastGround?.copy(c.pos); c.safe?.copy(c.pos); F.x = x; F.y = y; F.z = z; };
  const jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
  // 鉄棒・綱を離すのはジャンプのキーの押し下げ（parkour-swing.js・rope-swing.js が keydown を聞いている）。3 歩あとに離す
  const key = (type) => { for (const t of [window, document]) t.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); };
  const tap = () => { if (st.tapK != null) return; key('keydown'); st.tapK = 3; };
  const untap = () => { if (st.tapK != null && --st.tapK <= 0) { key('keyup'); st.tapK = null; } };
  const top = (x, z, y = 40) => { const h = I.raycast(x, y, z, 0, -1, 0, 90); return h ? y - h.t : -99; };
  const turn = (target, rate = .08) => { const d = Math.atan2(Math.sin(target - c.yaw), Math.cos(target - c.yaw)); c.yaw += Math.max(-rate, Math.min(rate, d)); };
  // 通る点を順に走る（[x, z] の列）。着いたら true
  const drive = (path, r = .9) => { const wp = path[st.k || 0]; if (!wp) { keys({}); return true; } const dx = wp[0] - c.pos.x, dz = wp[1] - c.pos.z; turn(yawTo(dx, dz)); keys({ KeyW: true }); if (Math.hypot(dx, dz) < r) st.k = (st.k || 0) + 1; return false; };
  const follow = (lag = .16) => { F.x += (c.pos.x - F.x) * lag; F.y += (c.pos.y - F.y) * lag; F.z += (c.pos.z - F.z) * lag; };
  const reset = () => { for (const k of Object.keys(st)) delete st[k]; keys({}); };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));

  const PLAYS = {
    // ── 旧市街 ──────────────────────────────────────────────
    // 窓破り：北西の台から走って跳び、中央の建物の西の窓を破って屋内の通路へ（window-dive.js）
    dive: { pre: 6, setup() { window.skyWindowDive?.restore?.(); place(-20.3, 4.2, -12, EAST); },
      tick() { c.yaw = EAST; keys({ KeyW: true }); if (!st.j && c.pos.x >= -18.0 && c.onGround) { jump(); st.j = 1; } },
      cam() { const out = Math.max(0, Math.min(1, (-15 - F.x) / 4)); return [[F.x - 4.5 + .8 * out, F.y + 2.3 + 2 * out, -12 + 2.2 * out], [F.x + 3, F.y + 1.2, -12], 64]; } },
    // 鉄棒の 3 連：東の足場から、3 本の鉄棒を渡って東の端のデッキへ（old-town-swing.js。離すのは前へ振れたとき）
    bars: { pre: 0, setup() { place(20.25, 5.7, 3, EAST); },
      tick(i) { const a = window.skySwing.active; if (!a) c.yaw = EAST; keys({ KeyW: true }); if (i === 12) jump(); if (a && a.angle >= .7 && a.omega > 1.1) tap(); },
      cam() { return [[F.x - 1.5, F.y + 3.2, 13.5], [F.x + 2.2, F.y + 1.0, 1.5], 60]; } },
    // 滑り台：東の長い斜面をしゃがんで滑り、塔の中の U 字を抜けて、屋上の穴から打ち上がる（tower-tunnel.js）
    slide: { pre: 0, setup() { place(37, 13.8, -8, WEST); },
      tick(i) { c.yaw = WEST; if (i === 0) c.crouchPressed = true; K.KeyW = !(st.r = st.r || c.pos.x < 34); },
      // 斜面は走者の真後ろ上から追い（先に塔の口と町）、塔に入ったら屋上の穴のそばから、打ち上がるのを見上げて追う（奥に城）
      cam() { return c.pos.x > 6 && !st.out ? [[F.x + 6.5, F.y + 5, F.z + .8], [F.x - 6, F.y - 1.5, F.z], 62] : (st.out = 1, [[-12.5, Math.max(10.5, F.y - 3), 1.5], [F.x, Math.max(9.5, F.y + .6), F.z], 62]); } },
    // ── 暁鐘の寺 ────────────────────────────────────────────
    // 撞木の大スイング：鐘楼の南西の角から、雲の池を越えて池の門の屋根へ（rope-stations.js。振り子 8.5 m）
    pond: { pre: 0, setup() { const [x, , z] = T(13.2, 26.5, 0); place(x, top(x, z, 6.5) + .02, z, WEST); },
      tick() { const RS = window.skyRopeStations, r = RS?.current?.(); if (!r) c.yaw = WEST; keys({ KeyW: true });
        if (!st.j && c.pos.x + 36 <= 10.4 && c.onGround) { jump(); st.j = 1; }
        // 離すのは、ゲームが「着地できる」と緑で知らせている間（前へ振れている）
        if (r && !st.rel && r.th > .2 && r.w > 0 && RS.landing(RS.nodes[r.id].s, r.th, r.w, U.gravity, r.e).ok) { tap(); st.rel = 1; } },
      // 池の南西の上で待って、鐘楼から池の門の屋根へ振れていく走者を目で追う
      cam() { return [T(1.5, 19.5, 6.8), [F.x - .8, F.y + .5, F.z], 62]; } },
    // 堂の中：参道から金堂の正面の口へ走り込み、須弥壇の西を回って北の口から出る
    hall: { pre: 0, setup() { const [x, , z] = T(36, 16.2, 0); place(x, top(x, z, 3) + .02, z, NORTH); st.path = [[36, 24], [36, 28.9], [30.7, 29.4], [30.7, 35], [33, 36.6], [33, 43]].map(([e, n]) => [e - 36, 32 - n]); },
      tick() { drive(st.path); },
      // 口をくぐるまでは後ろから追い、中に入ったら口の内側で止まって、須弥壇の西を回る走者を目で追う
      cam() { st.in = st.in || 32 - c.pos.z > 28.4; return st.in ? [T(37.7, 29.3, 2.95), [F.x, F.y + 1.2, F.z], 76] : [[F.x, F.y + 1.35, F.z + 4.2], [F.x, F.y + 1.3, F.z - 4], 66]; } },   // 12/26：前は高さ 2.2 m で、参道の灯籠と門の床板の中を通っていた
    // 12/26 鉄棒と滑る坂（docs/TEMPLE_GIMMICKS_2026-12-26.md）。名前の後ろに -play＝プレイ中のカメラのまま
    // 滑った勢いの通し：五重塔の三層 → 滑り板 → 鳥居の棒 → 裏山 → 滑滝 → 滝口 → 滝見の鳥居 → 講堂の大屋根。fling1・fling2 は外からの前半・後半
    fling: { pre: 0, setup() { place(...T(70.05, 35.02, 10.62), Math.atan2(-.4229, .9062)); },
      tick() { const a = window.skySwing.active, e = c.pos.x + 36, n = 32 - c.pos.z; if (a) { st.b = a.bar.id; if (a.angle >= .76 && a.omega > 1.1) tap(); return; } keys({ KeyW: true });
        if (!st.b) { c.yaw = Math.atan2(-.4229, .9062); if (!st.s && (e - 71.3) * .4229 + (n - 37.7) * .9062 > .55) { c.crouchPressed = true; st.s = 1; } return; }
        if (st.b === 'ita-torii') { if (c.onGround) st.l = 1; if (!st.l) return; if (!st.s2) turn(e > 76.5 ? Math.atan2(e - 73.5, 55.95 - n) : WEST, .12); if (!st.s2 && e < 75.7 && window.skySlopeSlide.canStart()) { c.crouchPressed = true; st.s2 = 1; c.yaw = WEST; } return; }
        if (c.onGround && 1) { st.z = (st.z || 0) + 1; if (st.z > 40) keys({}); } },
// 外から：走者のすぐ横を並んで動く（前半は西、後半は南から）
      cam() { const e = F.x + 36, n = 32 - F.z; st.m = (st.m || 0) + (st.l && e < 77.5 ? 1 : 0); const A = [e - 5.2, n + 2.6, F.y + 2.1], B = [Math.max(47.5, e - 2.2), 51.75, Math.max(7.2, F.y + 1.6)], t = Math.min(1, st.m / 24), k = t * t * (3 - 2 * t); return [T(...mix(A, B, k)), [F.x, F.y + .9, F.z], 68]; } },
    // 12/27 滑って飛ぶ通し：上の fling の続き。講堂の大屋根 → 越屋根を飛び込んで越える → 瓦の滑り板 → 幡竿の大車輪 → 西僧房の屋根 → 滑り板 → 小堂 → 渡り廊下の梁 2 本 → 池の門
    long: { pre: 0, setup() { PLAYS.fling.setup(); },
      tick(i) { const a = window.skySwing.active, e = c.pos.x + 36, n = 32 - c.pos.z, to = (x, y) => Math.atan2(e - x, y - n), Z = window.skySlopeSlide; st.t = (st.t || 0) + 1;
        if (a) { st.b = a.bar.id; st.g = 0; st.sw = st.sw === a ? a : (st.t0 = st.t, a); if (a.bar.giant ? st.t - st.t0 > 18 && !a.want : a.angle >= .76 && a.omega > 1.1) tap(); return; }
        if (!st.b || st.b === 'ita-torii') return PLAYS.fling.tick(i); keys({ KeyW: true }); if (c.onGround) st.g = (st.g || 0) + 1;
        if (st.b === 'taki-torii') { if (!st.g) return; if (st.s3) return turn(WEST, .12); if (e > 31.8) { turn(to(Math.min(e - 1.2, 43), 52.5), .1); if (e < 35.95 && !st.j1) { tap(); st.j1 = 1; } } else { turn(WEST, .12); if (e < 28.8 && Z.canStart()) { c.crouchPressed = true; st.s3 = 1; } } return; }
        if (st.b === 'hata-sao') { if (!st.g) return; if (!st.s4) { turn(to(-3.2, 54.5), .12); if (e < -2.5 && Z.canStart()) { c.crouchPressed = true; st.s4 = 1; } return; } if (e > -8) return;
          turn(to(-14.6, n > 44 ? 43 : 36.4), .15); if (c.onGround) { if (n < 48.2 && n > 46 && !st.j2) { tap(); st.j2 = 1; } if (n < 39.3 && !st.j3) { tap(); st.j3 = 1; } } return; }
        turn(NORTH + Math.PI, .12); if (st.b === 'rouka-2' && c.onGround && n < 17) keys({}); },
      cam() { const e = F.x + 36, n = 32 - F.z; if (!st.b || e > 47.6 && st.b !== 'hata-sao') return PLAYS.fling.cam(); const q = [e + 1.2, n - 6, Math.max(5.4, F.y + 1.5)]; st.c = st.c ? mix(st.c, q, .09) : [47.5, 51.75, 7.2]; return [T(...st.c), [F.x, F.y + .8, F.z], 64]; } },
    // 12/27 その 2 南の道：経蔵の小堂の屋根 → 池の塀 → 池の鳥居 → 弁天堂 → 滑り板 → 南の回廊 → 中門 → 滑り板 → 参道の幡竿の大車輪 → 山門の楼の屋根
    south: { pre: 0, setup() { place(...T(-14.6, 18.6, 4.12), NORTH + Math.PI); },
      tick() { const a = window.skySwing.active, e = c.pos.x + 36, n = 32 - c.pos.z, h = c.pos.y, to = (x, y) => Math.atan2(e - x, y - n), Z = window.skySlopeSlide, g0 = c.onGround; st.t = (st.t || 0) + 1; keys({ KeyW: true });
        if (a) { if (st.sw !== a) { st.sw = a; st.b2 = a.bar.id; st.t0 = st.t; st.p = { 'ike-torii': 1, 'yake-1': 3 }[a.bar.id] || 5; } if (a.bar.giant ? st.t - st.t0 > 18 && !a.want : a.angle >= .76 && a.omega > 1.1) tap(); return; }
        if (!st.p) { turn(to(...(e < -10.2 ? [-9, 16] : e < -9 ? [-8, 13] : [0, 12.4])), .12); if (g0 && e > -7.95 && !st.q1) { tap(); st.q1 = 1; } }
        else if (st.p === 1) { turn(EAST, .12); if (g0) { turn(to(Math.max(e + 2, 8), 13.4), .12); if (e > 7.9 && Z.canStart()) { c.crouchPressed = true; st.p = 2; } } }
        else if (st.p === 2) { turn(to(24, 17), .12); if (g0 && e > 14 && c.state === 'normal') st.p = 3; }
        else if (st.p === 3) { turn(to(e < 24 ? 30 : Math.min(e + 3, 34), 17), .12); if (e > 21.2 && e < 23 && g0 && !st.q0) { tap(); st.q0 = 1; } /* 回廊の端 → 焼け残りの梁 */ if (e > 31.05 && g0 && h < 5.6 && !st.q2) { tap(); st.q2 = 1; } if (e > 32.3 && g0 && h > 6 && c.state === 'normal') st.p = 4; }
        else if (st.p === 4) { turn(e < 34.4 ? to(36.5, 17) : NORTH + Math.PI, .15); if (n < 16.6 && Math.abs(e - 36) < 1.1 && Z.canStart() && !st.q3) { c.crouchPressed = true; st.q3 = 1; } }
        else { turn(NORTH + Math.PI, .12); if (g0) { st.z = (st.z || 0) + 1; if (st.z > 6) keys({}); } } },
      cam() { const e = F.x + 36, n = 32 - F.z, q = e < 27 ? [e - 1, n - 8.5, Math.max(5.2, F.y + 2)] : [Math.min(28.5, e - 5), 11.4, Math.max(7, F.y + 1.4)]; st.c = st.c ? mix(st.c, q, .07) : [-13, 9.5, 6]; return [T(...st.c), [F.x, F.y + .8, F.z], 66]; } },
    // 五重塔 → 池の門 → 山門の楼まで、全部つないで
    all: { pre: 0, setup() { PLAYS.fling.setup(); },
      tick(i) { if (!st.nx) { PLAYS.long.tick(i); if (st.b === 'rouka-2' && !window.skySwing.active && c.onGround) { st.nx = 1; st.t = 0; } return; } PLAYS.south.tick(i); },
      cam() { return st.nx ? PLAYS.south.cam() : PLAYS.long.cam(); } },
    // 山の鳥居：東僧房の屋根から跳んで、鳥居の貫にぶら下がって裏山へ
    torii: { pre: 0, setup() { place(...T(84.2, 34.5, 6.12), NORTH); },
      tick() { const a = window.skySwing.active; if (a) { if (a.angle >= .7 && a.omega > 1.1) tap(); return; } c.yaw = NORTH; keys({ KeyW: true }); if (!st.j && 32 - c.pos.z > 39.1 && c.onGround) { tap(); st.j = 1; } },
      cam() { return [T(77.5, 47.5, 10.6), [F.x, F.y + .9, F.z], 64]; } },
    // 朽ちた渡り廊下：西僧房の屋根から、残った梁 2 本を渡って、池の門を越え、経蔵の屋根へ
    rouka: { pre: 0, setup() { place(...T(-14.6, 43.2, 3.52), Math.PI + NORTH); },
      tick() { const a = window.skySwing.active; if (a) { if (a.angle >= .72 && a.omega > 1.1) tap(); return; } c.yaw = Math.PI + NORTH; keys({ KeyW: true }); if (!st.j && 32 - c.pos.z < 39.4 && c.onGround) { tap(); st.j = 1; } },
      cam() { return [T(-6.4, 30.5 + (32 - F.z - 30.5) * .25, 6.4), [F.x, F.y + .8, F.z], 66]; } },
  };

  let play = null, k = 0, hidden = null;
  const runner = show => { if (!hidden) { hidden = []; I.ue.traverse(o => { if (o.isSkinnedMesh || o.name === 'Unity challenge human') hidden.push([o, o.visible]); }); }
    for (const [o, was] of hidden) o.visible = show ? was : false; };
  const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 99; c.life = Math.max(c.life || 0, 5); if (window.__foes) return; for (const z of g.zombies) { z.pos.set(0, -150, 0); if (z.m?.root) z.m.root.visible = false; } };
  const step = () => { play.tick(k); untap(); quiet(); g.frameOnce(1 / 60); follow(play.lag); k++; };
  window.POST_PLAY = {
    names: Object.keys(PLAYS), hide() { runner(false); },
    start(name) { play = PLAYS[name.replace(/-play$/, '')]; play && (play = { ...play, own: /-play$/.test(name) }); if (!play) throw new Error('no play ' + name); reset(); runner(true); U.gunOn = false; play.setup(); k = -(play.pre || 0); while (k < 0) step(); },
    // steps 歩進めて、台本のカメラで 1 コマ描く
    frame(steps, size) { for (let s = 0; s < steps; s++) step(); const own = play.own, [eye, look, fov] = own ? [] : play.cam(k), cam = D.camera; if (!own) {
      cam.fov = fov; cam.aspect = size.width / size.height; cam.position.set(...eye); cam.up.set(0, 1, 0); cam.lookAt(...look); cam.updateMatrixWorld(true); cam.updateProjectionMatrix(); D.renderer.render(D.scene, cam); }
      return { k, p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), s: c.state, g: c.onGround, bar: window.skySwing?.active?.bar?.id || '', rope: !!window.skyRopeSwing?.active?.() }; },
    end() { keys({}); runner(false); play = null; },
  };
})();
