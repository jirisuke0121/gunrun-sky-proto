// 寺の鉄棒と滑る坂（12/26、docs/TEMPLE_GIMMICKS_2026-12-26.md）を使って回り続ける走者。temple-summit.js と同じ助け（道のり・綱・フック）に、滑る・鉄棒の段を足した物。
//   PAGE=temple.html START='[34.6,10.61,-4.8,"A"]' node tools/loop-bot/run.cjs tools/loop-bot/temple-gimmicks.js live 8 hard
//   A＝三層から滑り板 → 鳥居 → 裏山 → 走って三層へ／S＝同じ → 奥の院のフック → 山頂の綱で四層へ／F＝A に続けて滑滝 → 講堂の屋根 → 走って三層へ／L＝F に続けて西の道で池の門まで（12/27）→ 走って三層へ／M＝L に続けて南の道で山門の楼まで（12/27 その 2）／N＝南の道だけを回る／B＝西僧房 → 渡り廊下の鉄棒 2 本 → 経蔵 → 走って戻る／C＝滑滝 → 講堂の屋根 → 走って上がる
(() => {
  const g = window.__game, I = window.__skyInternals, c = g.P, K = g.keys, U = I.U;
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz), EAST = yawTo(1, 0), WEST = yawTo(-1, 0);
  const keys = (o = {}) => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC']) K[k] = !!o[k]; };
  const jump = () => { c.jumpBuf = U.jumpBuffer || .15; };
  const key = type => { for (const t of [window, document]) t.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true })); };
  const st = { tapK: null };
  const tap = () => { if (st.tapK != null) return; key('keydown'); st.tapK = 3; };
  const untap = () => { if (st.tapK != null && --st.tapK <= 0) { key('keyup'); st.tapK = null; } };
  const turn = (target, rate = .12) => { const d = Math.atan2(Math.sin(target - c.yaw), Math.cos(target - c.yaw)); c.yaw += Math.max(-rate, Math.min(rate, d)); };
  const aim = a => { c.yaw = yawTo(a[0] - c.pos.x, a[2] - c.pos.z); c.pitch = Math.atan2(a[1] - c.pos.y - 1.6, Math.hypot(a[0] - c.pos.x, a[2] - c.pos.z)) * .8; };
  const fire = (a, every = 20) => { if (c.state !== 'hook' && c.onGround) { aim(a); if (st.i % every === 1) { const A = I.hookAssist(); (st.dbg = st.dbg || []).push({ p: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), why: A.inspect?.(a)?.reason, a: a.slice(0, 3) }); if (st.dbg.length > 6) st.dbg.shift(); c.hookPick = a; c.hookPressed = true; } } };
  const steer = L => { if (c.state === 'hook') { keys({}); return; } const d = Math.hypot(L[0] - c.pos.x, L[2] - c.pos.z); c.yaw = yawTo(L[0] - c.pos.x, L[2] - c.pos.z); keys({ KeyW: d > .8 }); };
  const anchor = (x, y, z) => g.HOOKS.reduce((b, h) => { const d = Math.hypot(h[0] - x, h[1] - y, h[2] - z); return d < b.d ? { h, d } : b; }, { h: null, d: 1e9 }).h;
  // 道のり：経路の網で、目的地への場を作って下っていく（追手と同じ網。人が登れない 3.25 m 超の段は通らない）
  const NAV = g.NAV, out = new Float32Array(NAV.nodes.length);
  const adj = (() => { const a = NAV.nodes.map(() => []); NAV.E.forEach((e, i) => a[e.from].push(i)); return a; })();
  const near = (x, y, z) => { for (const d of [0, .5, 1, 1.5, 2]) for (const [dx, dz] of [[0,0],[d,0],[-d,0],[0,d],[0,-d],[d,d],[-d,-d],[d,-d],[-d,d]]) { const n = g.nodeAt(x + dx, y + .1, z + dz); if (n >= 0) return n; } return -1; };
  function route(tx, ty, tz) {
    const t = near(tx, ty, tz); if (t < 0) return null;
    const cost = e => { const a = NAV.nodes[e.from], b = NAV.nodes[e.to]; if ((e.kind === 1 && (e.climb || 0) > 3.25) || e.hang || Math.hypot(a.x - b.x, a.z - b.z) > (window.__LEAP || 4.6)) return Infinity; return I.searchNav.cost(e); };
    I.searchNav.field([t], cost, 400, out, null, null);
    let n = near(c.pos.x, c.pos.y, c.pos.z); if (n < 0) return null;
    const path = []; let guard = 0;
    while (n !== t && guard++ < 400) { let best = -1, bv = out[n]; for (const ei of adj[n]) { const e = NAV.E[ei]; if (!(cost(e) < Infinity)) continue; if (out[e.to] < bv) { bv = out[e.to]; best = e.to; } } if (best < 0) break; n = best; path.push([NAV.nodes[n].x, NAV.nodes[n].y, NAV.nodes[n].z]); }
    return path;
  }
  window.__route = route;
  function drive(path, r = .8, noJump = false) {
    while (path.length && Math.hypot(path[0][0] - c.pos.x, path[0][2] - c.pos.z) < r) path.shift();
    if (!path.length) { keys({}); return true; }
    const p = path[0]; turn(yawTo(p[0] - c.pos.x, p[2] - c.pos.z), .25); keys({ KeyW: true, ShiftLeft: true });
    if (!noJump && p[1] > c.pos.y + .6 && c.onGround) jump();   // 段・縁は跳んでつかむ
    // 止まったら跳ぶ、それでも 1.5 秒動けなければその点を飛ばす
    const m = st.mv || (st.mv = { x: c.pos.x, z: c.pos.z, t: 0, k: path.length });
    m.t += 1 / 60; if (m.k !== path.length) { m.k = path.length; m.t = 0; m.x = c.pos.x; m.z = c.pos.z; }
    if (!noJump && m.t > .5 && Math.hypot(c.pos.x - m.x, c.pos.z - m.z) < .4 && c.onGround) jump();
    if (m.t > 1.5) { path.shift(); m.t = 0; }
    return false;
  }
  const T = window.SKY_TEMPLE, at = (e, n, h) => T.at(e, n, h), E = () => c.pos.x + T.MAP.origin.e, N = () => T.MAP.origin.n - c.pos.z;
  const run = (name, e, n, h, sec = 40) => [name, () => { st.mv = null; st.path = route(...at(e, n, h)); st.re = 0; }, () => { if (++st.re % 150 === 0) st.path = route(...at(e, n, h)); return drive(st.path || []) && Math.hypot(E() - e, N() - n) < 1.6 && Math.abs(c.pos.y - h) < 1.2; }, sec];
  const swing = () => { const a = window.skySwing.active; if (a) { st.grab = true; keys({}); if (a.angle >= .68 && a.omega > 1.1) tap(); } return a; };
  // 12/26 その 2（滑った勢いで飛び出す）：三層の角 → 滑り板 → 鳥居 → 裏山
  const DIR = Math.atan2(-.4229, .9062), slide4 = ['滑り板で鳥居へ', () => { st.ph = 0; st.grab = false; }, () => { const a = swing(); if (a) return false; keys({ KeyW: true });
    if (st.ph === 0) { const e = 70.05, n = 35.02; if (Math.hypot(E() - e, N() - n) < .6) st.ph = 1; else turn(Math.atan2(-(e - E()), n - N()), .25); }
    else { const k = (E() - 71.3) * .4229 + (N() - 37.7) * .9062, o = -(E() - 71.3) * .9062 + (N() - 37.7) * .4229; if (!st.grab) c.yaw = DIR + Math.max(-.3, Math.min(.3, o * .5)) * -1; if (st.ph === 1 && k > .5 && window.skySlopeSlide.canStart()) { c.crouchPressed = true; st.ph = 2; } }
    return st.grab && c.onGround; }, 9];
  // 滝の上 → 滑滝 → 滝口 → 滝見の鳥居 → 講堂の大屋根
  const taki = ['滑滝で講堂の屋根へ', () => { st.ph = 0; st.grab = false; }, () => { const a = swing(); if (a) return false; keys({ KeyW: true }); if (st.grab) return c.onGround;
    if (st.ph === 0) { turn(E() > 76.5 ? Math.atan2(E() - 73.5, 55.95 - N()) : WEST, .12); if (E() < 75.7 && window.skySlopeSlide.canStart()) { c.crouchPressed = true; st.ph = 1; } } else c.yaw = WEST; return false; }, 9];
  // 12/27 西の続き：講堂の大屋根 → 越屋根 → 滑り板 → 幡竿の大車輪 → 西僧房（二）→ 滑り板 → 小堂 → 渡り廊下の梁 2 本 → 池の門
  const nishi = ['西の道で池の門へ', () => { st.b = ''; st.g = st.j1 = st.s3 = st.s4 = st.j2 = st.j3 = 0; st.t0 = 0; }, () => { const a = window.skySwing.active, e = E(), n = N(), to = (x, y) => Math.atan2(e - x, y - n), Z = window.skySlopeSlide;
    if (a) { if (st.b !== a.bar.id) { st.b = a.bar.id; st.t0 = 0; } st.g = 0; st.t0++; keys({}); if (a.bar.giant ? st.t0 > 18 && !a.want : a.angle >= .76 && a.omega > 1.1) tap(); return false; }
    keys({ KeyW: true }); if (c.onGround) st.g++;
    if (!st.b) { if (st.s3) turn(WEST, .12); else if (e > 31.8) { turn(to(Math.min(e - 1.2, 43), 52.5), .1); if (e < 35.95 && !st.j1) { tap(); st.j1 = 1; } } else { turn(WEST, .12); if (e < 28.8 && Z.canStart()) { c.crouchPressed = true; st.s3 = 1; } } return false; }
    if (st.b === 'hata-sao') { if (!st.g) return false; if (!st.s4) { turn(to(-3.2, 54.5), .12); if (e < -2.5 && Z.canStart()) { c.crouchPressed = true; st.s4 = 1; } return false; } if (e > -8) return false;
      turn(to(-14.6, n > 44 ? 43 : 36.4), .15); if (c.onGround) { if (n < 48.2 && n > 46 && !st.j2) { tap(); st.j2 = 1; } if (n < 39.3 && !st.j3) { tap(); st.j3 = 1; } } return false; }
    turn(Math.PI, .12); return st.b === 'rouka-2' && c.onGround; }, 16];
  // 12/27 回廊の島：講堂の南西の角 → 滑り板 → 西の島／中門 → 綱 → 五重塔の側
  const SD = Math.atan2(.371, -.9286), sumi = ['滑り板で西の島へ', () => { st.ph = 0; }, () => { keys({ KeyW: true }); const e = 24.6, n = 50.8;
    if (st.ph === 0) { if (Math.hypot(E() - e, N() - n) < .6) st.ph = 1; else turn(Math.atan2(e - E() === 0 ? 0 : -(e - E()), n - N()), .25); return false; }
    if (c.onGround && c.state !== 'slide') { const o = (E() - 23.6) * .9286 - (N() - 48.2) * .371; c.yaw = SD + Math.max(-.3, Math.min(.3, o * .5)); }
    if (st.ph === 1 && N() < 47.8 && window.skySlopeSlide.canStart()) { c.crouchPressed = true; st.ph = 2; } if (st.ph === 2 && !c.onGround) st.ph = 3; return st.ph === 3 && c.onGround; }, 9];
  const tsuna = ['綱で五重塔の側へ', () => { st.ph = 0; st.r = 0; st.S = window.SKY_ROPE_STATIONS.STATIONS.find(q => q.id === 103); }, () => { const S = st.S, RS = window.skyRopeStations, yaw = Math.atan2(-S.dx, -S.dz); keys({ KeyW: true });
    if (RS.active()) { st.r++; const u = RS.current(); if (st.r > 18 && RS.landing(S, u.th, u.w, I.U.gravity, u.e).ok) tap(); return false; } if (st.r) return c.onGround;
    const bx = S.px - S.dx * 1.5, bz = S.pz - S.dz * 1.5; if (st.ph === 0) { if (Math.hypot(bx - c.pos.x, bz - c.pos.z) < .5) { st.ph = 1; } else { turn(yawTo(bx - c.pos.x, bz - c.pos.z), .25); return false; } }
    c.yaw = yaw; if (c.onGround && (c.pos.x - S.px) * S.dx + (c.pos.z - S.pz) * S.dz > -.3) tap(); return false; }, 14];
  // 12/27 その 2 南の道：経蔵の小堂 → 池の鳥居 → 弁天堂 → 滑り板 → 南の回廊 → 中門 → 滑り板 → 参道の幡竿の大車輪 → 山門の楼
  const minami = ['南の道で山門の楼へ', () => { st.p = 0; st.b = ''; st.t0 = st.q0 = st.q1 = st.q2 = st.q3 = 0; }, () => { const a = window.skySwing.active, e = E(), n = N(), to = (x, y) => Math.atan2(e - x, y - n), Z = window.skySlopeSlide, g0 = c.onGround;
    if (a) { if (st.b !== a.bar.id) { st.b = a.bar.id; st.t0 = 0; st.p = { 'ike-torii': 1, 'yake-1': 3 }[a.bar.id] || 5; } st.t0++; keys({}); if (a.bar.giant ? st.t0 > 18 && !a.want : a.angle >= .76 && a.omega > 1.1) tap(); return false; }
    keys({ KeyW: true });
    if (!st.p) { turn(to(...(e < -10.2 ? [-9, 16] : e < -9 ? [-8, 13] : [0, 12.4])), .12); if (g0 && e > -7.95 && !st.q1) { tap(); st.q1 = 1; } }
    else if (st.p === 1) { turn(EAST, .12); if (g0) { turn(to(Math.max(e + 2, 8), 13.4), .12); if (e > 7.9 && Z.canStart()) { c.crouchPressed = true; st.p = 2; } } }
    else if (st.p === 2) { turn(to(24, 17), .12); if (g0 && e > 14 && c.state === 'normal') st.p = 3; }
    else if (st.p === 3) { turn(to(e < 24 ? 30 : Math.min(e + 3, 34), 17), .12); if (e > 21.2 && e < 23 && g0 && !st.q0) { tap(); st.q0 = 1; } /* 回廊の端 → 焼け残りの梁 */ if (e > 31.05 && g0 && c.pos.y < 5.6 && !st.q2) { tap(); st.q2 = 1; } if (e > 32.3 && g0 && c.pos.y > 6 && c.state === 'normal') st.p = 4; }
    else if (st.p === 4) { turn(e < 34.4 ? to(36.5, 17) : Math.PI, .15); if (n < 16.6 && Math.abs(e - 36) < 1.1 && Z.canStart() && !st.q3) { c.crouchPressed = true; st.q3 = 1; } }
    else { turn(Math.PI, .12); return g0; } return false; }, 14];
  // 焼け残りの梁を行ったり来たり（いちばん短い往復。逃げ切れてしまわないかを見る）
  const yake = (name, dir, edge, land) => [name, () => { st.ph = 0; st.grab = false; }, () => { const a = window.skySwing.active, e = E(), n = N(); if (a) { st.grab = true; keys({}); if (a.angle >= .72 && a.omega > 1.1) tap(); return false; } keys({ KeyW: true });
    if (st.grab) return c.onGround; const back = dir > 0 ? 17.6 : 36; if (st.ph === 0) { turn(Math.atan2(e - back, 17 - n), .25); if (Math.hypot(e - back, n - 17) < .9) st.ph = 1; return false; }
    turn(Math.atan2(e - (e + 9 * dir), 17 - n), .25); if (c.onGround && (e - edge) * dir > 0 && st.ph === 1) { tap(); st.ph = 2; } return false; }, 8];
  // 12/28 塔へ登る道（temple-ascent.js、既定）：輪が出たらジャンプ、で三層まで
  const nobori = ['塔へ登る道で三層へ', () => { st.w = null; st.wt = 0; st.walk = 0; }, () => { const A = window.skyAscent, e = E(), n = N(), h = c.pos.y, to = (x, y) => Math.atan2(e - x, y - n), nx = A.ready ? A.next() : null; keys({ KeyW: true });
    if (!A.active && !window.skyRopeStations.current()) { if (h > 10 && e > 59) return c.onGround && n > 35; if (h > 7.4 && e > 59) turn(to(60.5, 36), .2); else if (e > 44 && h > 3.8) turn(to(62, 31.4), .2); else if (n > 13 && h > 4) turn(to(39.6, 18.4), .2); else turn(0, .2); }
    if (nx !== st.w) { st.w = nx; st.wt = 0; } else if (nx && ++st.wt === 9) tap();
    // 輪が出ない間（登り切って 70 秒以内）は、綱を降りた所から、ふつうの道（経路の網）で三層へ上がる
    if (!A.active && !window.skyRopeStations.current() && A.barred?.() && c.onGround || st.walk) { if (!st.walk) { st.walk = 1; st.mv = null; st.path = route(...at(66, 36.6, 10.6)); st.re = 0; } if (++st.re % 150 === 0) st.path = route(...at(66, 36.6, 10.6)); drive(st.path || []); if (h > 10 && c.onGround && n > 35) { st.walk = 0; return true; } } return false; }, 40];
  // 12/28 境内を横切る道（temple-cross.js、試作 ?cross=1）：三層から池の門まで。輪が出ない間（渡って 90 秒以内）は、経路の網で池の門へ
  const yoko = ['境内を横切って池の門へ', () => { st.w = null; st.wt = 0; st.walk = 0; }, () => { const A = window.skyAscent, e = E(), n = N(), h = c.pos.y, to = (x, y) => Math.atan2(e - x, y - n), nx = A.ready ? A.next() : null, rope = window.skyRopeStations.current(); keys({ KeyW: true });
    if (!A.active && !rope && c.state === 'normal' && !st.walk) { if (h > 10 && e > 58) turn(to(60.4, n > 37 || e > 62 ? 36.2 : 33), .2); else if (h > 6.5) turn(to(24, 32), .2); else if (e > 16.4) turn(n > 28 ? to(17.4, 27.6) : to(13.4, 26.5), .2); else if (e > 8) turn(to(6, 26.5), .2); }
    if (nx !== st.w) { st.w = nx; st.wt = 0; } else if (nx && ++st.wt === 9) tap();
    if (!A.active && !rope && A.barred?.('rail') && c.onGround && e > -3 || st.walk) { if (!st.walk) { st.walk = 1; st.mv = null; st.path = route(...at(-9, 26.5, 3.5)); st.re = 0; } if (++st.re % 150 === 0) st.path = route(...at(-9, 26.5, 3.5)); drive(st.path || []); }
    if (e < -6 && h > 3 && c.onGround) { st.walk = 0; return true; } return false; }, 60];
  // 12/28 堂の中を抜ける道（temple-hall.js）：中庭から北の長屋まで
  const dou = ['堂の中を抜けて北の長屋へ', () => { st.w = null; st.wt = 0; st.walk = 0; }, () => { const A = window.skyAscent, e = E(), n = N(), h = c.pos.y, to = (x, y) => Math.atan2(e - x, y - n), nx = A.ready ? A.next() : null, bar = window.skySwing.active; keys({ KeyW: true });
    if (!A.active && !bar && c.state === 'normal' && c.onGround && !st.walk) { if (n < 28.6) turn(to(35.6, 29), .2); else if (n < 39.6) turn(to(33.2, 40), .2); else if (n < 45 && e < 38) turn(to(35.8, 47), .2); else if (n < 54.6 && h < 1.5) turn(to(38.2, 55.4), .2); }
    if (nx !== st.w) { st.w = nx; st.wt = 0; } else if (nx && ++st.wt === 9) tap();
    if (!A.active && !bar && A.barred?.('kake') && c.onGround && n < 57 || st.walk) { if (!st.walk) { st.walk = 1; st.mv = null; st.path = route(...at(12, 59.6, 3.5)); st.re = 0; } if (++st.re % 150 === 0) st.path = route(...at(12, 59.6, 3.5)); drive(st.path || []); }
    if (n > 57.6 && h > 3 && c.onGround) { st.walk = 0; return true; } return false; }, 60];
  const nishihe = ['長屋から西僧房へ跳ぶ', () => { st.j = 0; }, () => { const e = E(), n = N(); keys({ KeyW: true }); turn(Math.atan2(e + 6, 58.6 - n), .2); if (c.onGround && e < 5.3 && e > 4 && !st.j) { tap(); st.j = 1; } return e < 1 && c.onGround; }, 8];
  // 12/28 滝をさかのぼる道（temple-taki.js、?taki=1）：講堂の裏から奥の院まで。輪が出ない間は、歩いて上がる
  const sakana = ['滝をさかのぼって奥の院へ', () => { st.w = null; st.wt = 0; st.walk = 0; }, () => { const A = window.skyAscent, e = E(), n = N(), h = c.pos.y, to = (x, y) => Math.atan2(e - x, y - n), nx = A.ready ? A.next() : null; keys({ KeyW: true });
    if (!A.active && A.barred?.('hashira') && c.onGround && h < 3 || st.walk) { if (!st.walk) { st.walk = 1; st.mv = null; st.path = route(...at(83.4, 57, 9.2)); st.re = 0; } if (++st.re % 150 === 0) st.path = route(...at(83.4, 57, 9.2)); drive(st.path || []); }
    else if (!A.active && c.onGround) turn(h < 2 && e < 53.5 ? to(54.5, 59.3) : h < 2 && e < 62 ? to(60.6, 60) : h < 6.6 ? to(77.5, 56) : to(83, 58), .2);
    if (nx !== st.w) { st.w = nx; st.wt = 0; } else if (nx && ++st.wt === 9) tap();
    if (h > 9 && c.onGround && !A.active) { st.walk = 0; return true; } return false; }, 60];
  const LOOPS = {
    G: [run('滝の下へ', 62, 53, 0, 60), run('講堂の東へ', 50.4, 56, 0, 60), sakana],   // 滝の道だけを何度も
    H: [run('中庭へ', 36, 21, 0, 60), dou, run('講堂の裏へ', 24, 59.6, 0, 60), sakana],   // 堂の中 → 講堂の裏 → 滝の道
    I: [run('中庭へ', 36, 21, 0, 60), dou, run('講堂の裏へ', 24, 59.6, 0, 60), sakana, run('山門の楼へ', 36, 6, 9.6, 60), nobori, run('手すりの前へ', 60.6, 36.4, 10.6), yoko, run('経蔵の小堂へ', -14.8, 18, 4.1), minami],   // 4 本を全部つなぐ一番長い一周
    D: [run('中庭へ', 36, 21, 0), dou, nishihe, run('経蔵の小堂へ', -14.8, 18, 4.1, 60), minami],   // 堂の中 → 西の庭 → 南の道
    E: [run('中庭へ', 36, 21, 0, 60), dou],   // 堂の中だけを何度も
    P: [run('中庭へ', 36, 21, 0), dou, nishihe, run('経蔵の小堂へ', -14.8, 18, 4.1, 60), minami, run('山門の楼へ', 36, 6, 9.6), nobori, run('手すりの前へ', 60.6, 36.4, 10.6), yoko, run('経蔵の小堂へ', -14.8, 18, 4.1), minami],   // 3 本を全部つなぐ一番長い一周（堂の中 → 南の道 → 登る道 → 横切る道 → 南の道）
    W: [run('山門の楼へ', 36, 6, 9.6), nobori, run('手すりの前へ', 60.6, 36.4, 10.6), yoko, run('経蔵の小堂へ', -14.8, 18, 4.1), minami],   // 登る道 → 横切る道 → 南の道
    X: [run('三層へ', 60.6, 36.4, 10.6, 60), yoko],   // 横切る道だけを何度も
    U: [run('山門の楼へ', 36, 6, 9.6), nobori, run('滑り板の口へ', 70.4, 36, 10.6), slide4, taki, nishi, minami],   // 境内を 1 周（登る道 → 滑って飛ぶ通し）
    V: [run('中門の南へ', 38.6, 14.6, 4.6), nobori],   // 登る道だけを、降りて何度も
    Y: [yake('梁で中門へ', 1, 21.2), yake('梁で西の島へ', -1, 32.4)],
    K: [run('五重塔の側へ', 54, 38, 4.9), run('講堂の屋根へ', 26, 50.8, 6.4), sumi],
    T: [run('中門へ', 38.6, 17.4, 5.8), tsuna],
    M: [run('三層へ', 70.4, 34, 10.6), slide4, taki, nishi, minami],
    N: [run('経蔵の小堂へ', -14.8, 18, 4.1), minami],
    L: [run('三層へ', 70.4, 34, 10.6), slide4, taki, nishi],
    A: [run('三層へ', 70.4, 34, 10.6), slide4],
    S: [run('三層へ', 70.4, 34, 10.6), slide4, run('奥の院の下へ', 73, 59, 6.8), ['フックで山頂へ', () => { keys({}); st.a = anchor(52.6, 17.4, -27.2); st.i = 0; st.went = false; }, () => { st.i++; if (c.state === 'hook') st.went = true; if (!st.went) { keys({}); fire(st.a); return false; } steer([53, 15.9, -27]); return c.onGround && c.pos.y > 14 && c.state === 'normal'; }, 10], ['ジップの乗り口へ', () => { st.mv = null; st.path = route(46.8, 9.2, -22.8); }, () => drive(st.path || [], .7, true), 20], ['ジップで講堂へ', () => { st.i = 0; st.on = false; st.Z = null; }, () => { st.i++; const Z = st.Z || (st.Z = window.__game.ZIPS.reduce((b, z) => Math.hypot(z.a[0] - c.pos.x, z.a[2] - c.pos.z) < Math.hypot(b.a[0] - c.pos.x, b.a[2] - c.pos.z) ? z : b)); /* いちばん近い綱（1 周めは奥の院の綱、2 周めからは山頂の綱） */ if (!st.on) { const off = Math.hypot(Z.a[0] - c.pos.x, Z.a[2] - c.pos.z); if (c.state === 'zip') st.on = true; else if (off > 2.0 && c.onGround) { c.yaw = yawTo(Z.a[0] - c.pos.x, Z.a[2] - c.pos.z); keys({ KeyW: true }); } /* 噛まれて押し出されたら乗り口へ戻る */ else { c.yaw = yawTo(Z.b[0] - Z.a[0], Z.b[2] - Z.a[2]); keys({}); if (c.onGround && st.i % 15 === 1) jump(); } return false; } keys({}); return c.state !== 'zip' && c.onGround; }, 15]],
    B: [run('西僧房へ', -14.6, 42.6, 3.5), ['渡り廊下', () => { st.ph = 0; st.grab = false; }, () => { const a = swing(); if (a) return false; keys({ KeyW: true }); c.yaw = yawTo(at(-14.6, 0, 0)[0] - c.pos.x, 6); if (st.ph === 0 && N() < 39.4 && c.onGround) { tap(); st.ph = 1; } return st.grab && c.onGround; }, 8]],
    C: [run('滝の上へ', 79.4, 56, 6.9), taki],
    F: [run('三層へ', 70.4, 34, 10.6), slide4, taki],
  };
  let LEGS = LOOPS.A;
  const R = { leg: 0, t: 0, laps: 0, log: [], fail: null };
  function begin() { R.t = 0; LEGS[R.leg][1](); }
  window.LOOP = {
    LOOPS: Object.fromEntries(Object.entries(LOOPS).map(([k, v]) => [k, v.map(l => l[0])])),
    start(which) { LEGS = LOOPS[which] || LOOPS.A; R.leg = 0; R.laps = 0; R.log = []; R.fail = null; begin(); },
    // 1 歩（1/60 秒）。段が終わったら次へ、上限を超えたら失敗として次の段の始めへ飛ばさず止める
    step() {
      if (R.fail) { keys({}); return; }
      const L = LEGS[R.leg]; R.t += 1 / 60;
      const done = L[2]();
      untap();
      if (done) { R.log.push([R.leg, +R.t.toFixed(1), [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1))]); R.leg = (R.leg + 1) % LEGS.length; if (R.leg === 0) R.laps++; begin(); }
      else if (R.t > L[3]) { R.fail = { leg: L[0], at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), state: c.state }; keys({}); }
    },
    get state() { return { leg: LEGS[R.leg][0], laps: R.laps, fail: R.fail, log: R.log, dbg: (st.dbg || []).slice(-4) }; },
  };
})();
