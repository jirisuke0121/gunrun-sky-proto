// ページの中で動く測定の部品（実ゲームの床・当たり・物理をそのまま使う）。docs/GAP_LEAP_2026-12-24.md
// node 側（sites.cjs・sim.cjs ほか）が page.addScriptTag で読み込む。**試作（PROP・P2）は測るための写しで、本番のコードではない。**
window.AJ = (() => {
  const g = __game, I = __skyInternals, c = I.c, U = I.U, N = g.NAV, nodes = N.nodes;
  const RUN = U.sprintSpeed, JV = U.jumpVel, G = U.gravity;
  const DIRS = 16;
  // 立てる床（建物の壁 mono・手すり rail・切ってある物は数えない＝flow-feel.js の floorAt と同じ決まり）
  const blocks = (x, z) => g.near(x, z, x, z).filter(b => !b.off && b.solid !== false && b.type !== 'mono' && b.type !== 'rail' && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY - b.minY > .04);
  const tops = (x, z) => blocks(x, z).map(b => b.maxY);
  // 体が実際に乗れる面（建物の壁 mono の上も、当たりとしては床）。縁を探すときはこちら。
  const topsAll = (x, z) => g.near(x, z, x, z).filter(b => !b.off && b.solid !== false && b.type !== 'rail' && x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ && b.maxY - b.minY > .04).map(b => b.maxY);
  const stand = (x, y, z) => g.freeAt(x, y + .05, z, .3, 1.7);
  const reach = (v, dy) => { const d = JV * JV - 2 * G * dy; return d < 0 ? 0 : v * (JV + Math.sqrt(d)) / G; };
  const area = (x, y, z) => { try { return g.areaName(x, y, z) || ''; } catch { return ''; } };

  // 縁の点：8 方向のどこかに同じ高さの点が無い（tools/zombie-gaps.cjs と同じ）
  const edgeNode = n => { for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const i = n.i + a, j = n.j + b;
    const col = i >= 0 && j >= 0 && i < N.ni && j < N.nj ? N.cols[i * N.nj + j] : null; if (!col || !col.some(id => Math.abs(nodes[id].y - n.y) < .5)) return true; } return false; };

  // 点 A から向き d へ歩き、床が切れる所（縁）を探す。歩ける段（-0.45〜+0.42）はたどる。
  function lipFrom(A, dx, dz, max = 2.6) {
    let y = A.y, s = 0;
    for (;;) { const ns = +(s + .1).toFixed(2); if (ns > max) return null; const x = A.x + dx * ns, z = A.z + dz * ns;
      let top = -1e9; for (const t of topsAll(x, z)) if (t <= y + .42 && t >= y - .45 && t > top) top = t;
      if (top < -1e8) break;
      if (!g.freeAt(x, top + .05, z, .3, 1.7)) return { wall: true, s: ns, y };
      y = top; s = ns; }
    return { s, y, x: A.x + dx * s, z: A.z + dz * s };
  }
  // 縁の先の床を、向き d に沿って区間で並べる（高さの違う床は別の区間）。
  function floorsAhead(L, dx, dz, far = 9.6) {
    const segs = []; let wall = null;
    for (let r = .1; r <= far; r = +(r + .1).toFixed(2)) { const x = L.x + dx * r, z = L.z + dz * r, all = tops(x, z).filter(t => t >= L.y - 6.4).sort((a, b) => b - a);
      // 体の高さで壁に当たるなら、その先は見ない（跳ぶ線の確かめは実際に走らせて行う）
      if (!g.freeAt(x, L.y + 1.35, z, .3, 1.0) && !g.freeAt(x, L.y + .4, z, .3, 1.0)) { wall = r; break; }
      for (const t of all) { if (t > L.y + 1.3 || !stand(x, t, z)) continue;
        const sg = segs.find(q => q.open && Math.abs(q.t1 - t) <= .45 && r - q.r1 <= .11);
        if (sg) { sg.r1 = r; sg.t1 = t; sg.lo = Math.min(sg.lo, t); sg.hi = Math.max(sg.hi, t); }
        else segs.push({ r0: r, r1: r, t: t, t1: t, lo: t, hi: t, open: true }); }
      for (const q of segs) if (q.open && r - q.r1 > .11) q.open = false; }
    return { segs: segs.map(q => ({ r0: +q.r0.toFixed(2), r1: +q.r1.toFixed(2), t: +q.t.toFixed(2), depth: +(q.r1 - q.r0).toFixed(2) })), wall };
  }
  // 1 本の線（縁＋向き）の行き先を決める：届く床のうち一番高い物。無ければ、少し足りない床（届かない）、それも無ければ空。
  function target(L, dx, dz, far = 9.6) {
    const { segs, wall } = floorsAhead(L, dx, dz, far), list = segs.filter(q => q.r0 >= .15 && q.depth >= .3 && q.t <= L.y + 1.25 && q.t >= L.y - 6.2);
    const ok = q => q.r0 + .15 <= reach(RUN, q.t - L.y) && (q.t - L.y <= .45 || q.r0 >= .45);   // 上の床は、縁から離れている物だけ（すぐ前の段は「登り」）
    const inReach = list.filter(ok).sort((a, b) => b.t - a.t || a.r0 - b.r0);
    if (inReach.length) { const best = inReach[0], level = inReach.find(q => Math.abs(q.t - L.y) <= .6); return { ...(level || best), reach: true, lower: inReach.filter(q => q !== (level || best)).length, wall }; }
    const farList = list.filter(q => q.t - L.y <= .6 && q.r0 <= reach(RUN, q.t - L.y) + 3.2).sort((a, b) => (a.r0 - reach(RUN, a.t - L.y)) - (b.r0 - reach(RUN, b.t - L.y)));
    if (farList.length) return { ...farList[0], reach: false, wall };
    return null;
  }
  // 縁の外向き：縁の少し内側のまわり 16 点のうち、床が無い向きを足した向き
  function outward(L, dx, dz) {
    const px = L.x - dx * .15, pz = L.z - dz * .15; let nx = 0, nz = 0, n = 0;
    for (let a = 0; a < 16; a++) { const ux = Math.cos(a * Math.PI / 8), uz = Math.sin(a * Math.PI / 8), x = px + ux * .45, z = pz + uz * .45;
      if (!topsAll(x, z).some(t => t <= L.y + .42 && t >= L.y - .45)) { nx += ux; nz += uz; n++; } }
    const len = Math.hypot(nx, nz); if (!n || len < .2) return null; return { x: nx / len, z: nz / len };
  }
  const ALL = g.near(-1e4, -1e4, 1e4, 1e4), INDEX = new Map(ALL.map((b, i) => [b, i]));
  const blockAt = (x, z, y) => { let best = -1, bd = .31; for (const b of g.near(x - .15, z - .15, x + .15, z + .15)) { if (b.off || b.solid === false || b.type === 'mono' || b.type === 'rail') continue; if (x < b.minX - .15 || x > b.maxX + .15 || z < b.minZ - .15 || z > b.maxZ + .15) continue; const d = Math.abs(b.maxY - y); if (d < bd) { bd = d; best = INDEX.get(b); } } return best; };
  // 全部の縁の点 × 16 方向
  function scan() {
    const cands = []; let edges = 0, rays = 0, voids = 0, walls = 0;
    for (const A of nodes) { if (!edgeNode(A)) continue; edges++;
      for (let k = 0; k < DIRS; k++) { const ang = k * 2 * Math.PI / DIRS, dx = Math.cos(ang), dz = Math.sin(ang); rays++;
        const L = lipFrom(A, dx, dz); if (!L) continue; if (L.wall) { walls++; continue; }
        if (L.s > 2.05) continue;                                    // 縁から遠い点は、近い点が同じ縁を拾う
        const O = outward(L, dx, dz), phi = O ? +(Math.acos(Math.max(-1, Math.min(1, O.x * dx + O.z * dz))) * 180 / Math.PI).toFixed(0) : 90;
        const T = target(L, dx, dz); if (!T) { voids++; cands.push({ a: A.id, k, lip: [+L.x.toFixed(2), +L.y.toFixed(2), +L.z.toFixed(2)], s: +L.s.toFixed(1), phi, void: true }); continue; }
        cands.push({ a: A.id, k, lip: [+L.x.toFixed(2), +L.y.toFixed(2), +L.z.toFixed(2)], s: +L.s.toFixed(1), phi, r0: T.r0, depth: T.depth, t: T.t, dy: +(T.t - L.y).toFixed(2), reach: T.reach, lower: T.lower || 0, ba: blockAt(L.x - dx * .1, L.z - dz * .1, L.y), bb: blockAt(L.x + dx * (T.r0 + .15), L.z + dz * (T.r0 + .15), T.t) }); } }
    return { nodes: nodes.length, edges, rays, voids, walls, cands };
  }
  // ---- 実際に走らせる ----
  const supported = (x, y, z) => !g.freeAt(x, y - .12, z, .1, .1);
  // 追手・出来事を止める。ゲームを始め直すたびに呼ぶ（始め直すと追手が 4 体出る）
  function quiet() {
    g.S.sendLog = g.S.autoFire = false; c.invuln = Infinity; g.GAME.spawnT = g.GAME.surgeT = Infinity; g.SCR.off = g.PACE.off = g.MARK.off = true;
    for (const z of g.zombies) { I.ue.remove(z.m.root); if (z.pool) I.ue.remove(z.pool); } g.zombies.length = 0;
  }
  // 同じ入力なら、いつ・どの順番で走らせても同じ結果になるようにする（12/24）。前は、機械の混み具合と、前の走りの残り（扉・拾い物・つかんだ縁の覚え）で結果が変わった。
  //   時刻：仮想の時計（tools/loop-bot/virtual-clock.js。lib.cjs が入れる）を、進めたコマの分だけ進める。
  //   乱数：走りごとに同じ列から（reseed）。見た目・音の乱数は steady.cjs が別の列へ分けている。
  //   拾い物：DASH の輪・ジャンプ弾・武器箱は拾わない・落とさない（拾った走りだけ速くなる・武器が変わる、を無くす）。
  let reseed = () => {};
  function setup() {
    window.__vclock?.on();
    const adv = g.advance.bind(g); g.advance = dt => { const r = adv(dt); window.__vclock?.step(dt * 1000); return r; };
    let seed = 1; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); reseed = () => { seed = 20261224; };
    for (const k of ['skyDash', 'skyJumpPickups', 'skyWeaponDrops']) if (window[k]) window[k].step = () => {};
    quiet();
    const r = g.debug.renderer; r.render = () => {}; r.clear = () => {};
  }
  // 走者を置く。走りごとに、ゲーム自身の「最初から」（startGame）を通してから置く＝前の走りの世界（扉・窓・樽・拾い物）と体の覚えを持ち越さない。
  function place(at, yaw = 0) { reseed(); I.z.t = 0; g.startGame(); quiet(); c._mT = null; c.zipWish = null; c.slideT = 0; c.landDip = 0;
    PROP.armed = P2.armed = false; PROP.cool = P2.cool = 0; P2.plan = null;   // 道具の側の覚え（跳ぶ予定・ブレーキを切る印）も持ち越さない
    g.GAME.t = 0; I.z.t = 5; skySwing.reset(); c.pos.set(...at); c.lastGround.copy(c.pos); c.safe.copy(c.pos); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.h = 1.75; c.eye = 1.62; c.camY = c.pos.y + c.eye; c.yaw = yaw; c.pitch = -.12; c.shake = 0; c.ledge = c.ladder = c.hook = c.zip = c.doorAction = null; c.jumpBuf = c.slideBuf = 0; c.edgeJump = false; c.edgeOff = null; c.life = 9; skyFollowCamera.reset(); if (skyFollowCamera.view) skyFollowCamera.view.yaw = yaw; window.skyFlow?.reset?.(); window.skyLandingRoll?.reset?.(); window.skyFallSave?.reset?.(); window.skyLedgeHang?.reset?.(); window.skyFlowVault?.reset?.(); window.skyDash?.reset?.(false); window.skyRush?.reset?.(); c.coyote = 0; c.slideCD = 0; c.catchCD = 0; c.wallKey = null; c.hookPressed = c.crouchPressed = false; g.GAME.over = false; g.frameOnce(0); }
  const lipDist = (dx, dz, max = 3.2) => { for (let q = 0; q <= max; q += .02) if (!supported(c.pos.x + dx * q, c.pos.y + .05, c.pos.z + dz * q)) return q; return null; };
  // R：{lip:[x,y,z], k または dx,dz, across, depth, t}。mode：none｜auto｜press（p＝縁の何 m 手前で押すか）｜stand（縁で止まってから押す）｜fast（縁で v m/s にして押す）。turn：入る向きを何 rad ずらすか。
  function run(R, mode, { p = .25, v = 7.5, turn = 0, runup = 3, ticks = 250, arc = 'high', gadgets = false, ledges = false, margin = 0 } = {}) {
    const a0 = R.dx != null ? Math.atan2(R.dz, R.dx) : R.k * 2 * Math.PI / DIRS, ang = a0 + turn, dx = Math.cos(ang), dz = Math.sin(ang), ux = Math.cos(a0), uz = Math.sin(a0);
    const [lx, ly, lz] = R.lip; let back = 0;
    for (let q = .1; q <= runup + .001; q += .1) { const x = lx - dx * q, z = lz - dz * q; if (!g.freeAt(x, ly + .05, z, .32, 1.75) || !supported(x, ly + .05, z)) break; back = q; }
    if (back < .6) return { why: 'no-runup', back };
    if (mode === 'press' && p > .3 && back < p + .4) return { why: 'no-runup', back };
    const sx = lx - dx * back, sz = lz - dz * back; place([sx, ly + .001, sz], Math.atan2(-dx, -dz));
    window.skyFlow && (skyFlow.autoJump = mode === 'auto'); { const G = window.skyGapAuto; if (G) { G.enabled = mode === 'real'; G.reset(); } } PROP.on = mode === 'prop'; PROP.cool = 0; PROP.armed = false; P2.on = mode === 'p2'; P2.cool = 0; P2.armed = false; P2.plan = null;   // armed（縁のブレーキを切る印）を前の走りから持ち越さない（12/24 に直した。持ち越すと、次の走りが縁で止まらずに落ちる）
     P2.arc = arc; P2.gadgets = gadgets; P2.ledges = ledges; P2.margin = margin; P2.last = null; if (mode === 'p2') { const tl = (P2.tallies ||= {})[arc === 'run' ? 'B' : 'A'] ||= { skipped: {}, arcs: {} }; P2.skipped = tl.skipped; P2.arcs = tl.arcs; }   // 見送った向き・弧の数は、案 A・案 B を分けて数える
    const pc0 = PROP.count + P2.count, pt0 = PROP.turned + P2.turned;
    const st0 = { ...g.stats }, trims0 = window.skyEdgeAssist?.landingTrims || 0, t = R.t ?? ly + (R.dy || 0), far = (R.across || 0) + (R.depth || 0);
    let planned = null, pressed = false, pressAt = null, takeSpeed = null, stopped = 0, maxAlong = -9, done = null, finish = null, start = null, grab = null, airTicks = 0, landY = null, landAlong = null, minY = 1e9;
    const out = () => c.pos.y < ly - 9 || (g.stats.falls || 0) > (st0.falls || 0);
    for (let i = 0; i < ticks; i++) {
      if (/[?&]rushAll=1/.test(location.search) && window.skyFlowVault) skyFlowVault.rush = 9;   // 決め技の勢い（7.5 m/s）が続いている人で測る
      I.keys.KeyW = true; if (skyFollowCamera.view) skyFollowCamera.view.yaw = c.yaw;
      const sp = Math.hypot(c.vel.x, c.vel.z), along = (c.pos.x - lx) * ux + (c.pos.z - lz) * uz;
      if (start === null && along >= -Math.min(back - .3, 2.2)) start = i;
      if (!pressed && c.onGround && c.state === 'normal') {
        const d = lipDist(dx, dz);
        if (mode === 'press' && d !== null && d <= p) { pressed = true; }
        else if (mode === 'fast' && d !== null && d <= p) { pressed = true; c.vel.x = dx * v; c.vel.z = dz * v; }
        else if (mode === 'stand') { stopped = sp < .4 && i > 12 ? stopped + 1 : 0; if (stopped >= 8) pressed = true; }
        else if ((mode === 'plan' || mode === 'just') && d !== null && d <= p) { pressed = true; const inset = Math.max(.35, Math.min(1, (R.depth || 1) * .5)); planned = { tx: lx + ux * ((R.across || 0) + inset), tz: lz + uz * ((R.across || 0) + inset), ty: t, started: false }; }
        if (pressed) { c.jumpBuf = U.jumpBuffer; pressAt = d === null ? null : +d.toFixed(2); takeSpeed = +Math.hypot(c.vel.x, c.vel.z).toFixed(2); }
      }
      if (mode === 'prop') propose(1 / 60); if (mode === 'p2') propose2(1 / 60);
      g.advance(1 / 60); if (mode === 'p2') after2(1 / 60);
      if (planned && !c.onGround && c.state === 'normal') {
        const rx = planned.tx - c.pos.x, rz = planned.tz - c.pos.z, D = Math.hypot(rx, rz);
        if (!planned.started && c.vel.y < 1.5) { planned = null; }
        else if (!planned.started) { planned.started = true;
          if (mode === 'just') { const a = arcFor(D, planned.ty - c.pos.y, Math.min(v, Math.max(sp, U.sprintSpeed) + 1.5), Math.max(c.vel.y, VYMIN)); if (a) { planned.vh = a.vh; c.vel.y = a.vy; planned.T = a.T; } else { planned = null; } }
          else { const disc = c.vel.y * c.vel.y + 2 * U.gravity * (c.pos.y - planned.ty), T = (c.vel.y + Math.sqrt(Math.max(0, disc))) / U.gravity; planned.vh = Math.min(U.sprintSpeed + .3, D / Math.max(.2, T)); planned.T = T; }
          if (planned) { planned.dx = rx / Math.max(.01, D); planned.dz = rz / Math.max(.01, D); } }
        if (planned && planned.started && D > .05) { c.vel.x = planned.dx * planned.vh; c.vel.z = planned.dz * planned.vh; } }
      else if (planned?.started && c.onGround) planned = null;
      const al = (c.pos.x - lx) * ux + (c.pos.z - lz) * uz; if (!c.onGround) { airTicks++; maxAlong = Math.max(maxAlong, al); } minY = Math.min(minY, c.pos.y);
      if (c.state !== 'normal' && c.state !== 'slide' && c.state !== 'air' && !grab) grab = c.state;
      if (finish === null && c.onGround && al >= (R.across || 0) + Math.min(.6, (R.depth || 1) * .5) && Math.abs(c.pos.y - t) <= .7) finish = i;
      if (out()) { done = 'void'; break; }
      if (['swing', 'zip', 'ladder', 'hook', 'wallrun'].includes(c.state)) { done = 'gadget:' + c.state; break; }
      if (window.skyLedgeHang?.active?.()) { done = 'gadget:hold'; break; }
      if (window.skyTowerTunnel?.active?.()) { done = 'gadget:tunnel'; break; }
      if (c.onGround && c.state === 'normal' && airTicks > 3 && landY === null && al > .25) { landY = +c.pos.y.toFixed(2); landAlong = +al.toFixed(2); }
      if (landY !== null && (finish !== null || i - (start || 0) > 150)) break;
      if (mode !== 'stand' && !pressed && mode !== 'auto' && mode !== 'prop' && mode !== 'p2' && mode !== 'real' && i > 40 && sp < .15 && c.onGround && (g.stats.jumps || 0) === (st0.jumps || 0)) { stopped++; if (stopped > 20) break; } }
    I.keys.KeyW = false;
    const al = (c.pos.x - lx) * ux + (c.pos.z - lz) * uz, y = c.pos.y, d = k => (g.stats[k] || 0) - (st0[k] || 0);
    let why = done; const airborne = airTicks > 3, climbed = d('mantles') + d('vaults') > 0;
    if (!why) {
      if (!airborne) why = finish !== null ? 'walked' : Math.abs(y - ly) <= .6 ? (al > Math.max(1.2, (R.across || 0) + .5) ? 'walked' : 'stay') : climbed ? 'up' : 'walk';
      else if (landY === null) why = c.onGround ? 'stay' : (y < ly - 6 ? 'void' : y > ly + 2 ? 'gadget:launch' : 'air');
      else { const Y = landY, A = landAlong, ac = R.across || 0;
        if (Math.abs(Y - t) <= .7 && A >= ac - .35 && A <= far + .6) why = 'cross';
        else if (Y > ly + .6) why = 'up';
        else if (Math.abs(Y - ly) <= .6) why = 'level';
        else if (ly - Y <= 3.2) why = 'lower';
        else why = 'deep'; } }
    return { why, back: +back.toFixed(1), pressAt, takeSpeed, landY, landAlong, endY: +y.toFixed(2), endAlong: +al.toFixed(2), maxAlong: +maxAlong.toFixed(2), time: finish !== null && start !== null ? +((finish - start) / 60).toFixed(3) : null, grab, auto: d('autoJumps') + (PROP.count + P2.count - pc0), turned: PROP.turned + P2.turned - pt0, jumps: d('jumps'), mantles: d('mantles'), vaults: d('vaults'), catches: d('catches'), plan: mode === 'p2' ? P2.last : mode === 'real' ? window.skyGapAuto?.count ? window.skyGapAuto.last : null : undefined, trims: (window.skyEdgeAssist?.landingTrims || 0) - trims0, drop: +(ly - (landY ?? y)).toFixed(2) };
  }
  // ---- 案の試作（測るためだけの写し。flow-feel.js の gapAt を、向きと決まりを変えられる形にした物） ----
  function floorAtF(x, z, y, up = .42, down = .45) { let top = -Infinity; for (const b of I.near(x - .05, z - .05, x + .05, z + .05)) { if (b.off || b.solid === false || b.type === 'mono') continue; if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY <= y + up && b.maxY >= y - down && b.maxY > top) top = b.maxY; } return top; }
  function gapDir(dx, dz, speed, scale, o) {
    const y = c.pos.y; let lip = 0;
    for (let d = .1; d <= o.look; d += .1) if (!Number.isFinite(floorAtF(c.pos.x + dx * d, c.pos.z + dz * d, y))) { lip = d; break; }
    if (!lip) return null;
    let step = false; for (let d = lip + .2; d <= lip + 1; d += .2) if (Number.isFinite(floorAtF(c.pos.x + dx * d, c.pos.z + dz * d, y, .42, 1.1))) { step = true; break; }
    if (step && !o.steps) return null;
    const ex = c.pos.x + dx * lip, ez = c.pos.z + dz * lip, v = Math.max(speed, U.sprintSpeed) * scale; let previous = y;
    for (let t = .08; t <= 1.7; t += .04) { const px = ex + dx * v * t, pz = ez + dz * v * t, py = y + U.jumpVel * t - .5 * U.gravity * t * t;
      if (!I.oe(px, py + .15, pz, c.r * .9, 1.3)) return null;
      if (py < previous) { const top = floorAtF(px, pz, previous, .02, previous - py + .02);
        if (Number.isFinite(top)) return top >= y - o.down && top <= y + o.up && Number.isFinite(floorAtF(px + dx * .45, pz + dz * .45, top, .3, .3)) ? { lip, top, distance: v * t, step } : null; }
      if (py < y - o.down) return null; previous = py; }
    return null;
  }
  const PROP = { on: false, armed: false, cool: 0, count: 0, turned: 0, fan: [0, 10, -10, 20, -20, 30, -30], steps: true, up: .6, down: 3, look: 1.25, lowFan: 15, last: null };
  function propose(dt) {
    PROP.armed = false; PROP.cool = Math.max(0, PROP.cool - dt);
    if (!PROP.on || PROP.cool > 0 || !c.onGround || c.state !== 'normal' || c.h < 1.5 || c.jumpBuf > 0) return null;
    const speed = Math.hypot(c.vel.x, c.vel.z); if (speed < U.sprintSpeed * .8 || (-Math.sin(c.yaw) * c.vel.x - Math.cos(c.yaw) * c.vel.z) / speed < .9) return null;
    const hx = c.vel.x / speed, hz = c.vel.z / speed; let best = null;
    for (const deg of PROP.fan) { const a = deg * Math.PI / 180, dx = hx * Math.cos(a) - hz * Math.sin(a), dz = hx * Math.sin(a) + hz * Math.cos(a);
      const gp = gapDir(dx, dz, speed, 1, PROP); if (!gp) continue; const sh = gapDir(dx, dz, speed, .88, PROP); if (!sh || Math.abs(sh.top - gp.top) >= .6) continue;
      const level = gp.top >= c.pos.y - .6; if (!level && Math.abs(deg) > PROP.lowFan) continue;      // 下の床へは、ほぼまっすぐのときだけ
      const score = (level ? 0 : 100) + Math.abs(deg); if (!best || score < best.score) best = { ...gp, deg, dx, dz, score, level }; }
    if (!best) return null;
    PROP.armed = true;
    if (best.lip <= Math.max(.2, speed * dt * 2.5)) { c.vel.x = best.dx * speed; c.vel.z = best.dz * speed; if (best.deg) { c.yaw = Math.atan2(-best.dx, -best.dz); PROP.turned++; }
      c.jumpBuf = U.jumpBuffer; PROP.cool = .6; PROP.count++; PROP.last = best; return best; }
    return null;
  }
  // 押した時に、行き先があるか（持ち越し・押しても落ちない の試算用）。look m 先まで見る。
  function seen(look = 2.6) { const speed = Math.max(Math.hypot(c.vel.x, c.vel.z), 1); const hx = speed > 1.01 ? c.vel.x / speed : -Math.sin(c.yaw), hz = speed > 1.01 ? c.vel.z / speed : -Math.cos(c.yaw); const o = { ...PROP, look };
    for (const deg of PROP.fan) { const a = deg * Math.PI / 180, dx = hx * Math.cos(a) - hz * Math.sin(a), dz = hx * Math.sin(a) + hz * Math.cos(a); const gp = gapDir(dx, dz, U.sprintSpeed, 1, o); if (gp) return { ...gp, deg }; } return null; }
  if (window.skyFlow) { const own = Object.getOwnPropertyDescriptor(skyFlow, 'armed'); Object.defineProperty(skyFlow, 'armed', { configurable: true, get() { return PROP.armed || (own?.get ? own.get.call(skyFlow) : false); } }); }
  // ---- 案の本体の試作：着く所を先に決めて跳ぶ自動（扇形に探す → 着く点を決める → その点に着く速さで跳ぶ） ----
  const VYMIN = 3;   // いちばん低い弧の、上向きの速さ（頂点 0.23 m・0.3 秒）
  // 着く点までの水平距離 D・高さの差 dy（着く床 − 踏み切り）・出したい水平の速さ v から、弧（時間 T・上向き vy・水平 vh）を決める。ふつうの跳び（vy0）より高くはしない。
  function arcFor(D, dy, v, vy0 = U.jumpVel) {
    const gr = U.gravity, disc = vy0 * vy0 - 2 * gr * dy; if (disc < 0) return null;
    const Tn = (vy0 + Math.sqrt(disc)) / gr, lo = Math.max(VYMIN, Math.sqrt(2 * gr * (Math.max(0, dy) + .2)));
    if (lo >= vy0) return { T: Tn, vy: vy0, vh: D / Tn };
    const Tlo = (lo + Math.sqrt(lo * lo - 2 * gr * dy)) / gr, T = Math.min(Tn, Math.max(D / Math.max(.1, v), Tlo));
    return { T, vy: (dy + .5 * gr * T * T) / T, vh: D / T };
  }
  const P2 = { on: false, armed: false, cool: 0, count: 0, turned: 0, fan: [0, 10, -10, 20, -20, 30, -30], up: .6, down: 3.05, lowFan: 15, minDepth: .9, look: 1.25, plan: null, kinds: {}, arc: 'high', gadgets: false, ledges: false, margin: 0, skipped: {}, arcs: {}, last: null };
  // 跳ぶ道の上に、同じ跳びで先につかむ仕掛け（鉄棒・ジップの乗り口・はしご・取っ手・復帰ロープ）があるか（flow-vault.js の gimmick と同じ考え方。ロープを足した）
  function gadgetOnPath(L, dx, dz, D, a) {
    const y0 = L.y, hit = (x, y, z, r) => { const q = (x - L.x) * dx + (z - L.z) * dz, side = Math.abs((x - L.x) * -dz + (z - L.z) * dx); return q > -.6 && q < D + 1.4 && side < r && y > y0 + .3 && y < y0 + 3.6; };
    const bars = window.skySwing?.course?.bars || [];
    for (const l of I.mo || []) if (hit(l.x, Math.min(l.y1, Math.max(l.y0, y0 + 1)), l.z, .9) && dx * -l.nx + dz * -l.nz > .3) return 'ladder';
    for (const h of window.skyLedgeHang?.holds || []) { const p0 = h.a || h.p0, p1 = h.b || h.p1; const x = p0 && p1 ? (p0.x ?? p0[0]) / 2 + (p1.x ?? p1[0]) / 2 : h.x, z = p0 && p1 ? (p0.z ?? p0[2] ?? p0[1]) / 2 + (p1.z ?? p1[2] ?? p1[1]) / 2 : h.z; if (Number.isFinite(x) && hit(x, h.y, z, 1.6)) return 'hold'; }
    const RS = window.SKY_ROPE_STATIONS, zips = I.$a || [];
    for (let t = 0; t <= a.T + .001; t += .05) { const px = L.x + dx * a.vh * t, pz = L.z + dz * a.vh * t, py = L.y + a.vy * t - .5 * U.gravity * t * t;
      for (const n of zips) if (Math.hypot(px - n.a[0], pz - n.a[2]) <= 2.4 && py <= n.a[1] - .8 && py >= n.a[1] - 3.4) return 'zip';
      for (const b of bars) { const dir = b.direction || [dx, dz], sideAx = [-dir[1], dir[0]], across = (px - b.at[0]) * sideAx[0] + (pz - b.at[2]) * sideAx[1], along = (px - b.at[0]) * dir[0] + (pz - b.at[2]) * dir[1];
        if (b.at[1] - py > .5 && Math.abs(across) < (b.width || 1.6) / 2 + .6 && Math.hypot(along, b.at[1] - py) < 2.15 + .85 + .25) return 'bar'; }
      if (RS) for (const st of RS.STATIONS) if (Math.hypot(px - st.px, pz - st.pz) <= RS.GRAB.r + .2 && py >= st.parkY - RS.GRAB.dyLow - .2 && py <= st.parkY + RS.GRAB.dyHigh + .2) return 'rope'; }
    return null;
  }
  function lipNow(dx, dz, look) { const y = c.pos.y; for (let d = .1; d <= look; d += .1) { const x = c.pos.x + dx * d, z = c.pos.z + dz * d; if (!topsAll(x, z).some(t => t <= y + .42 && t >= y - .45)) return { s: d - .1, x: c.pos.x + dx * (d - .1), y, z: c.pos.z + dz * (d - .1) }; } return null; }
  // 弧の途中（着く点の手前）に、体の前の「よじ登りが届く高さ」の別の縁があるか。エンジンは空中でも前の縁をつかんで登るので、
  // 着く床より上の梁に吸われると計画が外れる（旧市街・西の塔の中段：着く台の 2.4 m 上を梁がまたいでいて、登った先から 9〜12 m 落ちた）。
  function ledgeOnPath(L, dx, dz, a, ty, D) {
    for (let t = .08; t < a.T - .04; t += .04) { const s0 = a.vh * t, py = L.y + a.vy * t - .5 * U.gravity * t * t;
      for (const f of [.35, .6]) { if (s0 + f > D - .2) continue; const x = L.x + dx * (s0 + f), z = L.z + dz * (s0 + f);
        for (const b of I.near(x - .05, z - .05, x + .05, z + .05)) { if (b.off || b.solid === false || b.type === 'rail') continue;
          if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > py + .5 && b.maxY <= py + 2.1 && Math.abs(b.maxY - ty) > .3 && b.minY < py + 1.75) return true; } } }
    return false;
  }
  function arcFree(L, dx, dz, a) { for (let t = .06; t < a.T - .04; t += .05) { const px = L.x + dx * a.vh * t, pz = L.z + dz * a.vh * t, py = L.y + a.vy * t - .5 * U.gravity * t * t; if (!I.oe(px, py + .15, pz, c.r * .9, 1.3)) return false; } return true; }
  // 本物の部品（gap-trick.js の planRun）が、同じ瞬間に同じ所を選ぶか（STEP 1。P2.check に数える）
  function check(best, hx, hz, speed) {
    const A = window.skyGapAuto, k = P2.check; if (!A || !P2.planRun) return; const p = P2.planRun(A.world, c.pos, { x: hx, z: hz }, speed, { run: U.sprintSpeed, jumpVel: U.jumpVel, body: c.r }, A.GAP_RUN, A.block);
    k.n++; const has = !p.why; if (!best && !has) { k.none++; return; }
    if (best && has && best.deg === p.deg && Math.abs(best.D - p.D) < .02 && Math.abs(best.T.t - p.y) < .02 && best.low === p.low) { k.same++; return; }
    k.diff++; const key = !best ? 'extra' : !has ? 'miss:' + p.why : best.deg !== p.deg ? 'deg' : Math.abs(best.T.t - p.y) >= .02 ? 'floor' : best.low !== p.low ? 'arc' : 'D'; k.why[key] = (k.why[key] || 0) + 1;
    if (k.list.length < 60) k.list.push([key, c.pos.x, c.pos.y, c.pos.z, hx, hz, best && [best.deg, best.D, best.T.t, best.low, best.T.r0, best.T.depth], has && [p.deg, p.D, p.y, p.low, p.gap, p.depth]]);
  }
  function propose2(dt) {
    P2.armed = false; P2.cool = Math.max(0, P2.cool - dt);
    if (!P2.on || P2.cool > 0 || P2.plan || !c.onGround || c.state !== 'normal' || c.h < 1.5 || c.jumpBuf > 0) return null;
    const speed = Math.hypot(c.vel.x, c.vel.z); if (speed < U.sprintSpeed * .8 || (-Math.sin(c.yaw) * c.vel.x - Math.cos(c.yaw) * c.vel.z) / speed < .9) return null;
    const hx = c.vel.x / speed, hz = c.vel.z / speed; let best = null;
    for (const deg of P2.fan) { const a = deg * Math.PI / 180, dx = hx * Math.cos(a) - hz * Math.sin(a), dz = hx * Math.sin(a) + hz * Math.cos(a);
      const L = lipNow(dx, dz, P2.look); if (!L) continue; const T = target(L, dx, dz, 5.4); if (!T || !T.reach) continue; const dy = T.t - L.y;
      if (dy > P2.up || dy < -P2.down) continue; const level = dy >= -.6; if (!level && Math.abs(deg) > P2.lowFan) continue;
      if (T.depth < (level ? P2.minDepth : .6)) continue; if (T.r0 < .6 && dy > -.45) continue;                       // 浅い割れ目は歩ける
      if (P2.margin && T.r0 > reach(RUN, dy) - P2.margin) { P2.skipped.wide = (P2.skipped.wide || 0) + 1; continue; }   // 追手も跳ぶ幅（tools/zombie-gaps.cjs：人の届く距離 − 0.5 m）より広い隙間は、走るだけでは渡らない
      const vRun = Math.max(speed, U.sprintSpeed), hi = arcFor(1, dy, 0); if (!hi) continue;
      const over = P2.margin ? 0 : .3, inset = Math.max(.35, Math.min(1, T.depth * .5)), D = Math.min(T.r0 + inset, (vRun + over) * hi.T); if (D < T.r0 + .3) { P2.skipped.far = (P2.skipped.far || 0) + 1; continue; }   // 走りの速さで届く所に、着く点を収める
      const high = { T: hi.T, vy: U.jumpVel, vh: D / hi.T }, low = P2.arc === 'run' ? arcFor(D, dy, vRun) : null;
      const ar = low && arcFree(L, dx, dz, low) ? low : arcFree(L, dx, dz, high) ? high : null; if (!ar) continue;
      if (P2.gadgets) { const gd = gadgetOnPath(L, dx, dz, D, ar); if (gd) { P2.skipped[gd] = (P2.skipped[gd] || 0) + 1; continue; } }
      if (P2.ledges && ledgeOnPath(L, dx, dz, ar, T.t, D)) { P2.skipped.ledge = (P2.skipped.ledge || 0) + 1; continue; }
      const score = (level ? 0 : 100) + Math.abs(deg); if (!best || score < best.score) best = { L, dx, dz, deg, T, D, score, level, dy, ar, low: ar === low, vRun }; }
    if (P2.check) check(best, hx, hz, speed);
    if (!best) return null;
    P2.armed = true;
    if (best.L.s <= Math.max(.2, speed * dt * 2.5)) { c.vel.x = best.dx * speed; c.vel.z = best.dz * speed; if (best.deg) { c.yaw = Math.atan2(-best.dx, -best.dz); P2.turned++; }
      c.jumpBuf = U.jumpBuffer; P2.cool = P2.coolTime ?? .6; P2.count++; const kind = best.level ? 'level' : best.T.r0 < .6 ? 'drop' : 'down'; P2.kinds[kind] = (P2.kinds[kind] || 0) + 1;
      P2.arcs[best.low ? 'low' : 'high'] = (P2.arcs[best.low ? 'low' : 'high'] || 0) + 1;
      P2.plan = { tx: best.L.x + best.dx * best.D, tz: best.L.z + best.dz * best.D, ty: best.T.t, started: false, age: 0, dx: best.dx, dz: best.dz, low: best.low, v: best.vRun };
      P2.last = { deg: best.deg, gap: +best.T.r0.toFixed(2), D: +best.D.toFixed(2), dy: +best.dy.toFixed(2), to: [+P2.plan.tx.toFixed(2), +best.T.t.toFixed(2), +P2.plan.tz.toFixed(2)], low: best.low ? 1 : 0 }; return best; }
    return null;
  }
  // 毎コマ、advance の後に呼ぶ：決めた点に着く速さを保つ
  function after2(dt) { const pl = P2.plan; if (!pl) return; pl.age += dt;
    if (!c.onGround && c.state === 'normal') { const rx = pl.tx - c.pos.x, rz = pl.tz - c.pos.z, D = Math.hypot(rx, rz);
      if (!pl.started) { if (c.vel.y < 3) { P2.plan = null; return; } pl.started = true;
        const a = pl.low ? arcFor(D, pl.ty - c.pos.y, pl.v, c.vel.y) : null;
        if (a) { c.vel.y = a.vy; pl.vh = a.vh; }
        else { const disc = c.vel.y * c.vel.y + 2 * U.gravity * (c.pos.y - pl.ty), T = (c.vel.y + Math.sqrt(Math.max(0, disc))) / U.gravity; pl.vh = Math.min((pl.v || U.sprintSpeed) + (P2.margin ? 0 : .3), D / Math.max(.2, T)); } }
      if (D > .05 && (rx * pl.dx + rz * pl.dz) > 0) { c.vel.x = rx / D * pl.vh; c.vel.z = rz / D * pl.vh; } }
    else if (pl.started || pl.age > .4) P2.plan = null; }
  if (window.skyFlow) { const cur = Object.getOwnPropertyDescriptor(skyFlow, 'armed'); Object.defineProperty(skyFlow, 'armed', { configurable: true, get() { return P2.armed || (cur?.get ? cur.get.call(skyFlow) : false); } }); }
  return { scan, lipFrom, floorsAhead, target, tops, topsAll, stand, reach, area, edgeNode, RUN, JV, G, DIRS, setup, place, run, supported, PROP, propose, seen, gapDir, P2, propose2, after2, arcFor, gadgetOnPath };
})();
