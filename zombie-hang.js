// 追手も取っ手を伝う（12/08、docs/FACADE_LINE_2026-12-08.md）。ゾンビは人間と同じ動き（AGENTS.md 2 章）。
// 町の壁の取っ手の道（facade-line.js が window.SKY_HANG_ROUTES に置く）を、経路の辺（はしごと同じ kind 5、edge.hang）として
// 足し、追手はその辺を人と同じ動きで通る：壁の下へ寄る → 跳んでつかむ → 横に伝う → 跳び移る → 縁をよじ登る（逆向きは、
// 縁から降りてぶら下がる → … → 手を離して降りる）。速さ・跳び移りの時間は人の数字（ledge-hang.js の CFG・hopSeconds）。
// 伝っている間に撃たれる・衝撃玉を受けると、はしごと同じように手を離して落ちる（登る間に撃ち落とせる入口）。
// 大物（stalker）は体が壁に当たるので通らない。?hang=0 で無効。
(function (root) {
  const OFF = new URLSearchParams(location.search).get('hang') === '0';
  const stats = { edges: 0, rejected: 0, started: 0, finished: 0, interrupted: 0, waited: 0 }, rejects = [];
  root.skyZombieHang = { stats, rejects, enabled: false, routes: [], reserved: 0, state: () => null };
  // 経路の辺は、ページが経路の網を作る途中（はしごの辺のすぐあと）で確保する（index.html が navHook を呼ぶ）。
  // 追手の距離の場（so）は網ができた時点の配列で回るので、読み込みのあとで足した辺は場に入らない
  // （その場合、追手は辺の入口に立ったときにしか選ばない）。中身（動きの部品・当たりの確かめ）は読み込みのあとで付け、
  // 付くまで・確かめで外れた辺は通れない（費用が無限）。
  if (!OFF) root.skyZombieHang.navHook = (nav, add, nodeAt) => {
    root.skyFordJumps?.(nav, add, nodeAt);   // 寺の遣水を跳ぶ辺（temple-world.js、12/25）
    // downOnly（12/10 夜、寺の塔の「高欄を越えて降りる」）：帰り（to → from）の辺だけ。付いていなければ前と同じ
    for (const route of root.SKY_HANG_ROUTES || []) for (const [a, b, dir] of [route.downOnly ? null : [route.from, route.to, 'fwd'], route.oneWay ? null : [route.to, route.from, 'back']].filter(Boolean)) {
      const na = nodeAt(a[0], a[1] + .1, a[2]), nb = nodeAt(b[0], b[1] + .1, b[2]);
      if (na < 0 || nb < 0 || na === nb) continue;
      const A = nav.nodes[na], B = nav.nodes[nb];
      add(A, B, 5, Math.max(0, B.y - A.y), Math.hypot(B.x - A.x, B.z - A.z));
      Object.assign(nav.E[nav.E.length - 1], { hangRoute: route, hangDir: dir, hangFrom: a, hangTo: b });
      root.skyZombieHang.reserved++;
    }
  };
  addEventListener('load', () => {
    const Z = root.skyZombieLadders, G = root.__game, I = root.__skyInternals, H = root.skyLedgeHang, climb = root.skyZombieClimb;
    const routes = [];
    if (OFF || !Z || !G || !I || !H || !climb) return;
    const NAV = G.NAV, CFG = H.CFG;
    const P = (x, y, z) => ({ x, y, z }), copy = p => P(p.x, p.y, p.z), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const ease = t => t * t * (3 - 2 * t);
    // ---- 道 → 動きの部品（行きの向き）。部品：walk（寄る）・jump（跳んでつかむ）・shimmy（伝う）・hop（跳び移る）・mantle（よじ登る）
    function partsOf(route) {
      const byId = id => H.holds.find(h => h.id === id);
      const steps = route.path.map(st => ({ hold: byId(st.hold), a: st.a, b: st.b ?? st.a }));
      if (steps.some(st => !st.hold)) return null;
      const from = P(route.from[0], route.from[1] + .003, route.from[2]), to = P(route.to[0], route.to[1] + .003, route.to[2]), out = [];
      // 着く床の高さは今の箱から読む（12/24：西の塔の頭に寄棟の屋根を載せたら、平らな 13 m のままの道が屋根にぶつかり、追手の道が切れていた）
      const floor = I.raycast?.(to.x, to.y + 1.2, to.z, 0, -1, 0, 1.6), rise0 = floor ? 1.2 - floor.t : 0; if (Math.abs(rise0) > .05) to.y += rise0;
      const first = steps[0], grab = H.place(first.hold, first.a);
      out.push({ type: 'jump', from, to: grab, dur: H.hopSeconds(from, grab) + .12, hold: first.hold, s0: first.a, s1: first.a });
      steps.forEach((st, i) => {
        // 12/10：伝う速さは人と同じ（取っ手の speed。塔の登りの高欄だけ 1.8 倍。ほかの取っ手は speed が無い＝同じ）
        if (Math.abs(st.b - st.a) > .05) out.push({ type: 'shimmy', from: H.place(st.hold, st.a), to: H.place(st.hold, st.b), dur: Math.abs(st.b - st.a) / (CFG.shimmy * (st.hold.speed || 1)), hold: st.hold, s0: st.a, s1: st.b });
        const next = steps[i + 1];
        if (next) { const f = H.place(st.hold, st.b), t = H.place(next.hold, next.a);
          // 角の先の取っ手（12/09 試作。ledge-hang.js の corner）：人と同じ弧で角を回る（出隅は外へふくらむ）。端がつながっていれば伝う速さ、切れていれば跳び移り
          const corner = st.hold.corner && st.hold.corner === next.hold.corner && Math.abs(st.hold.n.x * next.hold.n.x + st.hold.n.z * next.hold.n.z) < .3 && H.cornerVia;
          const walk = corner && Math.hypot(t.x - f.x, t.z - f.z) < 1.0;
          out.push({ type: 'hop', from: f, to: t, dur: corner ? (walk ? CFG.cornerTurn : H.hopSeconds(f, t) + .06) : H.hopSeconds(f, t), hold: next.hold, s0: next.a, s1: next.a, fromHold: st.hold, fromS: st.b, via: corner ? H.cornerVia(st.hold, st.b, next.hold, next.a) : null }); }
      });
      const last = steps.at(-1), hangAt = H.place(last.hold, last.b), rise = to.y - hangAt.y;
      // 高欄を越える（12/09 塔の登り。drop の取っ手）：人と同じ弧で、足を架木の上まで上げてから床へ
      if (last.hold.drop && to.y < last.hold.y - .15 && H.overPoint) { const top = last.hold.y + .08;
        out.push({ type: 'over', from: hangAt, to, top, dur: H.overSeconds(hangAt, top), hold: last.hold, s0: last.b, s1: last.b, end: true }); return out; }
      out.push({ type: rise > 1.4 ? 'mantle' : 'hop', from: hangAt, to, dur: rise > 1.4 ? .22 + .08 * rise : H.hopSeconds(hangAt, to), hold: last.hold, s0: last.b, s1: last.b, end: true });
      return out;
    }
    // 部品の中の位置（t 0〜1）。逆向きの部品は同じ曲線を後ろから。
    function at(part, k) {
      const t = part.rev ? 1 - k : k, a = part.from, b = part.to;
      if (part.type === 'shimmy') return P(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      if (part.type === 'mantle') {   // 先に体を上げ、そのあと縁の奥へ（人のよじ登りと同じ順）
        const up = ease(Math.min(1, t / .55)), over = ease(Math.max(0, (t - .55) / .45));
        return P(a.x + (b.x - a.x) * over, a.y + (b.y - a.y) * up, a.z + (b.z - a.z) * over);
      }
      if (part.type === 'over') return H.overPoint(a, b, part.top, t);
      return part.via ? H.viaPoint(a, b, part.via, t) : H.hopPoint(a, b, t);
    }
    // ---- 経路の辺（行き・帰り）
    const body = { r: .3, h: 1.8 }, tuck = { r: .3, h: 1.15, passRail: true };   // passRail：高欄（type 'rail'）の見えない上乗せは越える弧の邪魔をしない（12/10）
    let blockedAt = null;
    function valid(parts) {
      let prev = at(parts[0], 0);
      // 高欄を越える部品（over）は体を丸めて越える（上の層の床の裏まで 1.5 m しかない）＝高さ 1.15 m の体で確かめる
      for (const part of parts) for (let i = 1; i <= 12; i++) { const p = at(part, i / 12); if (!climb.clearLine(part.type === 'over' ? tuck : body, prev, p)) { blockedAt = { type: part.type, i, p }; return false; } prev = p; }
      blockedAt = { type: 'end', p: prev };
      return climb.clearLine(body, prev, prev, true);
    }
    // 網を作る途中で確保した辺に、動きの部品を付ける
    function attachReserved() {
      const parts = new Map();
      NAV.E.forEach((edge, id) => {
        const route = edge.hangRoute; if (!route) return;
        if (!routes.includes(route)) routes.push(route);
        if (!parts.has(route)) parts.set(route, partsOf(route));
        const fwd = parts.get(route); if (!fwd) { stats.rejected++; rejects.push({ route: route.id, why: 'no-hold' }); return; }
        const list = edge.hangDir === 'fwd' ? fwd : fwd.slice().reverse().map(p => ({ ...p, rev: true })), a = edge.hangFrom, b = edge.hangTo;
        const A = NAV.nodes[edge.from], B = NAV.nodes[edge.to];
        const why = Math.hypot(A.x - a[0], A.z - a[2]) > .9 || Math.hypot(B.x - b[0], B.z - b[2]) > .9 ? 'far-node' : valid(list) ? '' : 'blocked:' + JSON.stringify(blockedAt);
        if (why) { stats.rejected++; rejects.push({ route: route.id, why, a, b }); return; }
        edge.hang = { route, parts: list, total: list.reduce((s, p) => s + p.dur, 0), entry: P(...a), exit: P(...b) };
        route.edges = (route.edges || []).concat(id); stats.edges++;
      });
    }
    // 読み込みのあとで足す道（試しの道）。距離の場には入らない（上の注）
    function addRoutes(list) { for (const route of list) {
      routes.push(route);
      const fwd = partsOf(route); if (!fwd) { stats.rejected++; rejects.push({ route: route.id, why: 'no-hold' }); continue; }
      const back = fwd.slice().reverse().map(p => ({ ...p, rev: true }));
      for (const [parts, a, b] of [[route.downOnly ? null : fwd, route.from, route.to], [route.oneWay ? null : back, route.to, route.from]]) {
        if (!parts) continue;
        const na = G.nodeAt(a[0], a[1] + .1, a[2]), nb = G.nodeAt(b[0], b[1] + .1, b[2]);
        const A = NAV.nodes[na], B = NAV.nodes[nb];
        const why = !A || !B ? 'no-node' : Math.hypot(A.x - a[0], A.z - a[2]) > .9 || Math.hypot(B.x - b[0], B.z - b[2]) > .9 ? 'far-node' : valid(parts) ? '' : 'blocked:' + JSON.stringify(blockedAt);
        if (why) { stats.rejected++; rejects.push({ route: route.id, why, a, b }); continue; }
        const total = parts.reduce((s, p) => s + p.dur, 0);
        const edge = { from: A.id, to: B.id, kind: 5, climb: Math.max(0, B.y - A.y), len: Math.hypot(B.x - A.x, B.z - A.z), hang: { route, parts, total, entry: P(...a), exit: P(...b) } };
        const id = NAV.E.length; NAV.E.push(edge); NAV.out[A.id].push(id); NAV.inn?.[B.id]?.push(id); stats.edges++;
        route.edges = (route.edges || []).concat(id);
      }
    } }
    // ---- はしごの処理に「取っ手の辺」を足す（edge.hang の辺だけ。ほかはそのまま）
    const owned = new WeakMap(), fieldScale = Z.config?.fieldScale || 6;
    let comeDown = null;   // 下の「人がぶら下がっている間」で決める
    const live = e => !e.dead && !e.remove && G.zombies.includes(e);
    const eligible = e => Z.enabled() && G.mode === 'play' && !G.GAME.over && live(e) && !e.rise && !e.fall && !e.guard && e.spawnT <= 0 && !(e.stun > 0) &&
      !root.skyFlashbang?.blinded?.(e);
    const base = { edgeCost: Z.edgeCost, start: Z.start, step: Z.step, queueDelay: Z.queueDelay, waypoint: Z.waypoint, state: Z.state };
    // yieldTo（12/10 夜、寺の塔の切れ目の上り）：人がその組（group）の取っ手にぶら下がっている間は、行き（上り）の辺を使わない
    //   （連なりを登る人を、先回りして登り切る所で待たない）。付いていなければ前と同じ
    //   12/10 夜 2：人がその道の取っ手にぶら下がっていれば使う（端の框から上がる道は人も同じ道。後ろから伝って追う）
    //   人の道＝人が跳びついた取っ手（entryNow）も今の取っ手も、その道にあるとき（12/10 夜 2 の 2 回め：連なりの出口の取っ手は端の面の道にもあり、
    //   人が出口へ伝う間に、追手が端の面の框から先回りして足をつかんだ＝12 m 後ろの追手で噛まれ 3/36）
    const yielded = edge => { if (edge.hangDir !== 'fwd' || !edge.hang.route.yieldTo) return false; const h = H.holdNow?.();
      if (h?.group !== edge.hang.route.yieldTo) return false;
      const on = k => edge.hang.route.path.some(st => st.hold === k.id), e = H.entryNow?.() || h;
      return !(on(h) && on(e)); };
    Z.edgeCost = (edge, stalker = false) => edge?.hangRoute && !edge.hang ? Infinity : edge?.hang ? (!Z.enabled() || stalker || yielded(edge) ? Infinity : edge.hang.total * fieldScale + (edge.jamT > G.time ? 80 : 0)) : base.edgeCost(edge, stalker);
    Z.queueDelay = (enemy, edge) => edge?.hang ? (busy(enemy, edge) ? 1.2 : 0) : base.queueDelay(enemy, edge);
    Z.waypoint = (enemy, edge) => edge?.hang ? edge.hang.entry : base.waypoint(enemy, edge);
    Z.state = enemy => { const a = owned.get(enemy); return a ? { climbing: true, hanging: true, phase: a.index, part: a.parts[a.index]?.type, blocked: 0, queued: false } : base.state(enemy); };
    // 同じ道に先の追手がいる（1.2 s 空ける）・反対向きから来ている
    function busy(enemy, edge) {
      for (const other of G.zombies) {
        if (other === enemy || !live(other)) continue;
        const a = owned.get(other); if (!a || a.route !== edge.hang.route) continue;
        if (a.edge !== edge || a.elapsedAll < 1.2) return true;
      }
      return false;
    }
    Z.start = (enemy, edge) => {
      if (edge?.hangRoute && !edge.hang) return false;
      if (!edge?.hang) return base.start(enemy, edge);
      if (!eligible(enemy) || enemy.act || !enemy.onGround || enemy.stalker) return false;
      const e = edge.hang.entry;
      if (Math.hypot(enemy.pos.x - e.x, enemy.pos.z - e.z) > 1.3 || Math.abs(enemy.pos.y - e.y) > .65) return false;
      if (busy(enemy, edge)) { stats.waited++; return false; }
      if (edge.hang.route.giveWay && yielded(edge)) { stats.waited++; return false; }   // 12/10 夜 2：網の費用（距離の場）は作り直すまで古いまま＝人が別の道にぶら下がった後に、譲る道へ入らない
      const parts = edge.hang.parts.map(p => ({ ...p }));
      // 今立っている所から最初の部品へ（寄る）
      const first = at(parts[0], 0);
      if (dist(enemy.pos, first) > .05) parts.unshift({ type: 'walk', from: copy(enemy.pos), to: first, dur: Math.max(.12, Math.hypot(first.x - enemy.pos.x, first.z - enemy.pos.z) / 3) });
      const finish = edge.hang.exit;
      const action = { kind: 'hang', pursuitHang: true, parts, index: 0, elapsed: 0, elapsedAll: 0, edge, route: edge.hang.route, node: G.nodeAt(finish.x, finish.y + .1, finish.z) };
      enemy.act = action; owned.set(enemy, action);
      enemy.vel.set(0, 0, 0); enemy.onGround = false; enemy.atkT = 0; stats.started++;
      return true;
    };
    function interrupt(enemy, action) {
      if (enemy.act === action) { enemy.act = null; enemy.onGround = false; enemy.vel.set(0, 0, 0); enemy.edge = -1; enemy.navT = 0; }
      owned.delete(enemy); stats.interrupted++;
    }
    function finish(enemy, action) {
      enemy.act = null; owned.delete(enemy); enemy.onGround = true; enemy.vel.set(0, 0, 0); enemy.node = action.node; enemy.edge = -1; enemy.navT = 0;
      enemy.stuckT = enemy.guardT = enemy.sideT = 0; stats.finished++;
    }
    // 先の追手（同じく取っ手の道の上にいる追手）の体が空くまで待つ。地面に立っている追手は数えない
    // （12/08：道の入口に群れた追手を待って、入口の群れは道が空くのを待つ＝両方止まっていた）
    const near = (enemy, p) => G.zombies.some(o => o !== enemy && owned.has(o) && live(o) && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < o.r + enemy.r && p.y < o.pos.y + o.h && o.pos.y < p.y + enemy.h);
    Z.step = (enemy, dt) => {
      const action = owned.get(enemy);
      if (!action) { if (comeDown?.(enemy)) return true; return base.step(enemy, dt); }
      if (enemy.act !== action) { owned.delete(enemy); stats.interrupted++; return false; }   // 撃たれて（hurt）手を離した
      if (!eligible(enemy)) { interrupt(enemy, action); return false; }
      const part = action.parts[action.index], elapsed = Math.min(part.dur, action.elapsed + dt), k = part.dur > 1e-5 ? elapsed / part.dur : 1;
      const p = part.type === 'walk' ? P(part.from.x + (part.to.x - part.from.x) * k, part.from.y + (part.to.y - part.from.y) * k, part.from.z + (part.to.z - part.from.z) * k) : at(part, k);
      if (near(enemy, p)) {   // 先の追手の体が空くまで待つ（ぶら下がったまま）
        // giveWay（12/10 夜 2、寺の塔）：1.2 秒ふさがれたら手を離して下へ落ちる（向かい合う 2 体が両方待って止まらない）
        if (action.route.giveWay && part.type !== 'walk' && (action.blockedT = (action.blockedT || 0) + dt) > 1.2) { interrupt(enemy, action); return false; }
        enemy.vel.set(0, 0, 0); enemy.anim(dt); return true;
      }
      if (action.blockedT) action.blockedT = 0;
      action.elapsed = elapsed; action.elapsedAll += dt; action.k = k;
      enemy.pos.set(p.x, p.y, p.z); enemy.vel.set(0, 0, 0); enemy.onGround = false;
      const h = part.hold; if (h) enemy.yaw = Math.atan2(h.n.x, h.n.z);
      // 取っ手にぶら下がる人に届けば噛む（同じ取っ手・下の取っ手から足をつかむ。届きは下の touching）
      if (part.type !== 'walk' && (CHASE ? H.holdNow?.() : H.current?.() && H.current().hold === h) && enemy.touching?.(1.2)) I.hurtPlayerFromZombie?.(enemy);
      enemy.anim(dt);
      if (elapsed >= part.dur) {
        if (++action.index >= action.parts.length) {
          if (!climb.clearLine(enemy, enemy.pos, enemy.pos, true)) { interrupt(enemy, action); return false; }
          finish(enemy, action);
        } else action.elapsed = 0;
      }
      return true;
    };
    // ---- 姿勢：手は取っ手の上（肩幅）、足は壁があれば壁に当てる。伝う間は手を交互に、跳ぶ間は行き先へ伸ばす。
    const ri = I.ri, originalAnim = ri.prototype.anim;
    // knifeRail（12/10 夜 2、寺の塔の登り）：高欄の外で架木にぶら下がる追手には、高欄の内に立つ人のナイフは届かない（高欄が間にある）。
    //   越える弧の後ろ半分（体が高欄の内に入った）からは届く。弾は前と同じ（撃ち落とせる）。
    //   前はナイフが高欄を抜けて届き、登り切る所で止まると、高欄を越えようとする追手を 1 体ずつ切れた（止まって撃つが隣の床より 8 秒長かった）。
    const originalHurt = ri.prototype.hurt, U = I.U || {};
    const knife = (dmg, stun, knock) => (dmg === U.knifeDmg && stun === U.knifeStun && knock === U.knifeKnock) || (dmg === 99 && stun === 1 && knock === 3);
    if ((root.SKY_HANG_ROUTES || []).some(r => r.knifeRail)) ri.prototype.hurt = function hurtHanging(dmg, x, z, stun, knock) {
      const a = owned.get(this), part = a?.route.knifeRail && knife(dmg, stun, knock) ? a.parts[a.index] : null;
      if (part?.hold && part.type !== 'walk' && part.hold.y > I.c.pos.y + .5 && !(part.type === 'over' && (part.rev ? 1 - (a.k || 0) : (a.k || 0)) > .5)) return;
      return originalHurt.call(this, dmg, x, z, stun, knock);
    };
    const tmpN = { x: 0, y: 0, z: 0 };
    ri.prototype.anim = function animateHang(dt) {
      originalAnim.call(this, dt);
      const a = this.act; if (a?.kind !== 'hang' || this.dead || this.stun > 0) return;
      const part = a.parts[a.index]; if (!part || part.type === 'walk') return;
      const k = part.rev ? 1 - (a.k || 0) : (a.k || 0);
      const hold = part.type === 'hop' && k < .5 && part.fromHold ? part.fromHold : part.hold, n = hold.n;
      let s = part.type === 'shimmy' ? part.s0 + (part.s1 - part.s0) * k : part.type === 'hop' && hold === part.fromHold ? part.fromS : part.s0;
      const handOn = part.type === 'shimmy' || part.type === 'mantle' || (part.type === 'over' && k < .6) || (part.type === 'hop' && (k < .25 || k > .7)) || (part.type === 'jump' && k > .7);
      const travel = part.type === 'shimmy' ? Math.abs(part.s1 - part.s0) * (part.rev ? 1 - k : k) : 0;
      const pt = H.pointAt(hold, s), self = this;
      tmpN.x = n.x; tmpN.z = n.z;
      climb.limbPose(this, (side, hand, out) => {
        const lx = n.z * side, lz = -n.x * side;   // 体の横（柱登りと同じ向き）
        if (hand) {
          if (!handOn) { out.set(self.pos.x + lx * .2 - n.x * .1, self.pos.y + 2.15, self.pos.z + lz * .2 - n.z * .1); return true; }
          const step = part.type === 'shimmy' ? .08 * Math.sin((travel / .55 + (side > 0 ? .5 : 0)) * Math.PI * 2) : 0;
          out.set(pt.x + lx * .2 + hold.t.x * step - n.x * .04, hold.y + .03, pt.z + lz * .2 + hold.t.z * step - n.z * .04);
          return true;
        }
        if (part.type !== 'shimmy' && part.type !== 'mantle') return false;
        const fy = self.pos.y + .45, fx = pt.x - n.x * .02 + lx * .13, fz = pt.z - n.z * .02 + lz * .13;
        if (I.oe(pt.x - n.x * .1, fy - .1, pt.z - n.z * .1, .06, .25)) return false;   // 足の前に壁が無い：ぶら下がる
        out.set(fx + n.x * (self.r + .04), fy, fz + n.z * (self.r + .04));
        return true;
      }, tmpN);
    };
    // ---- 人が取っ手にぶら下がっている間（12/08、本人「ここにいるだけで無敵状態になってる」）
    // 前は、追手の行き先が人の真下の床（台）になり、取っ手を上がって来なかった。下の床からの噛みつきも、横 1.1 m・高さ 1.25 m
    // までで、壁から 1 m 離れてぶら下がる人に届かなかった＝いちばん下の窓台にぶら下がるだけで 2 分持った。
    // 1) 行き先：その取っ手の道の上の床（index.html の go() がこれを使う）。追手は取っ手を上がって来て、途中の人をつかむ。
    // 2) 届き：ぶら下がる人には、横 +0.4 m、高さは下から足をつかむ（足が追手の足から 1.9 m まで）・上の縁から手をつかむ（2.3 m 下まで）。
    // ?hangChase=0 で前（行き先は真下の床・届きは元のまま）
    const CHASE = new URLSearchParams(location.search).get('hangChase') !== '0';
    const routeTop = new Map();
    // aside（12/10 夜）：追手だけの 2 本めの道（寺の塔の切れ目・高欄越え）は、ぶら下がる人の取っ手の「道」にしない
    for (const r of root.SKY_HANG_ROUTES || []) { if (r.aside) continue; const node = G.nodeAt(r.to[0], r.to[1] + .1, r.to[2]); if (node >= 0) for (const st of r.path || []) if (!routeTop.has(st.hold)) routeTop.set(st.hold, node); }
    const playerTarget = () => { if (!CHASE) return -1; const h = H.holdNow?.(); return h && routeTop.has(h.id) ? routeTop.get(h.id) : -1; };
    // 3) 上の床に着いた追手は、人がまだ下の取っ手にぶら下がっていれば、同じ道を下りて来る（上で待つだけにしない）。
    //    下りる途中で人の手・体をつかむ。下に着いたら、また上を目指して上がる。
    const routeOf = new Map(); for (const r of root.SKY_HANG_ROUTES || []) { if (r.aside) continue; for (const st of r.path || []) if (!routeOf.has(st.hold)) routeOf.set(st.hold, r); }
    const backEdge = new Map();   // 12/24：道ごとの下りの辺。前は、上に着いた追手 1 体につき毎回 4 万本の辺をなめていた（辺は読み込みのときに決まる）
    comeDown = enemy => {
      if (!CHASE || enemy.act || !enemy.onGround || enemy.stalker) return false;
      const h = H.holdNow?.(), r = h && routeOf.get(h.id); if (!r) return false;
      if (Math.hypot(enemy.pos.x - r.to[0], enemy.pos.z - r.to[2]) > 1.3 || Math.abs(enemy.pos.y - r.to[1]) > .65) return false;
      const edge = backEdge.get(r) || NAV.E.find(e => e.hang && e.hangRoute === r && e.hangDir === 'back'); if (!edge) return false;
      backEdge.set(r, edge); return Z.start(enemy, edge);
    };
    const touchBase = ri.prototype.touching;
    ri.prototype.touching = function touchingHanging(t) {
      if (!CHASE || !H.holdNow?.()) return touchBase.call(this, t);
      const c = I.c, dy = c.pos.y - this.pos.y; if (dy > 1.9 || dy < -2.3) return false;
      const y = c.pos.y; c.pos.y = this.pos.y;   // 高さはここで決めた。あとの決まり（無敵・分身・見失い）と横の届きは元の処理で
      try { return touchBase.call(this, t + .4); } finally { c.pos.y = y; }
    };
    Object.assign(root.skyZombieHang, { enabled: true, routes, addRoutes, owned: e => owned.get(e) || null, state: Z.state, playerTarget: CHASE ? playerTarget : null });
    attachReserved();
    // 網を作ったあとで置かれた道（ページが navHook を呼ばないなど）は、読み込みのあとで足す
    const late = (root.SKY_HANG_ROUTES || []).filter(r => !routes.includes(r));
    if (late.length) addRoutes(late);
  });
})(window);
