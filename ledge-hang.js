// ぶら下がり（2026-12-08、docs/FACADE_LINE_2026-12-08.md）。
// 本人：「アサシンクリードにあるような取っ手とかを上手くジャンプで渡ったりして足場を攻略して移動する地形がいい」
//        「①②どちらも適材適所で入れたい。②も入れて欲しい。新モーションあったらそれも実装」
// ② ＝ 壁の取っ手（窓台・石の帯・梁の端・軒の桁）に手でぶら下がって伝う動き。足場（①）は普通の箱で、このファイルは手の道だけ。
//
//   つかむ   ：跳んで（または落ちながら）壁へ向かい、手の高さ（足 + 2.0 m）に取っ手が来ると自動でつかむ。
//   横に伝う ：壁に沿う向きへ倒す（1.4 m/s）。端で同じ高さの次の取っ手が続いていれば乗り移る。
//   跳ぶ     ：ジャンプ。倒した向きで決まる。
//              上（壁へ倒す・倒さない）＝真上 0.6〜1.9 m の取っ手へ跳び上がる。無ければ、上が立てる縁なら登り切る。
//              横（壁に沿って倒す）＝同じ壁の 0.4〜2.6 m 先の取っ手へ跳び移る。無ければ横へ跳び出す。
//              後ろ（壁から離れる向きへ倒す）＝壁を蹴って後ろへ跳ぶ（向かいの壁の取っ手を空中でつかめる）。
//   登る     ：上が立てる縁なら、壁へ倒し続ける（0.3 s）かジャンプで登り切る（ゲームのよじ登りと同じ処理）。
//   離す     ：しゃがみ（スライド）。真下 0.6〜1.9 m に取っ手があれば、そこへ降りてつかみ直す。
// 取っ手は当たり判定の無い見た目だけの物（立てない）。置くのは facade-line.js（?facade=1）。ほかのマップは skyLedgeHang.add() で足す。
// 追手も同じ取っ手を伝う（zombie-hang.js）。数値は CFG。?hang=0 で無効。
(function (root) {
  const CFG = Object.freeze({
    hang: 2.0,        // 足から手まで（取っ手の高さ − これ = 足の高さ）
    off: .34,         // 壁の面から体の中心まで
    reachUp: .5, reachDown: .45,   // 手の高さから、つかめる取っ手の上下の幅
    grabOut: .8,      // 壁の面から体の中心まで、この距離以内ならつかめる
    margin: .22,      // 取っ手の端から手の中心まで
    shimmy: 1.4,      // 横に伝う速さ（m/s）
    hopUp: [.6, 1.9], hopSide: [.4, 2.6], hopDown: [.6, 1.9], hopSideRise: 1.0,
    plane: .35,       // 同じ壁とみなす面のずれ
    ejectOut: 6.2, ejectUp: 5.6,   // 後ろへ跳ぶ速さ
    sideOut: 1.6, sideAlong: 4.2, sideUp: 5.2,   // 横へ跳び出す速さ
    regrab: .45,      // 離した取っ手を、もう一度つかめるまで
    climbHold: .3,    // 壁へ倒し続けて登り切るまで
    mantleOver: .45,  // 登り切った足の位置（壁の面から奥へ）
  });
  const dot = (ax, az, bx, bz) => ax * bx + az * bz;

  // 取っ手：a・b は壁の面の上の 2 点（同じ高さ y）、n は壁から外へ出る向き（水平・長さ 1）。
  function normalize(h, i = 0) {
    const ax = h.a[0], az = h.a[h.a.length - 1], bx = h.b[0], bz = h.b[h.b.length - 1];
    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / (len || 1), tz = (bz - az) / (len || 1);
    let nx = h.n[0], nz = h.n[1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    return { id: h.id ?? 'h' + i, a: { x: ax, z: az }, b: { x: bx, z: bz }, y: h.y, n: { x: nx, z: nz }, t: { x: tx, z: tz }, len,
      kind: h.kind || 'ledge', top: h.top ?? null, group: h.group ?? null, look: h.look ?? null,
      back: h.back ?? null, side: h.side ?? null, cam: h.cam ?? null,
      // 12/09 試作（寺の ?pagodaChain=eave だけが付ける。付いていない取っ手は前と同じ）：
      //   any: true＝向いていなくてもつかむ（頭の上を沿って走る丸桁）／out＝つかめる距離（既定 0.8 m）／soft＝つかむ瞬間に体を飛ばさず、短い手伸ばしでつなぐ／speed＝伝う速さの倍率／mantle: false＝登り切れない（上は屋根の裏）／corner: { a, b }＝その端まで伝うと、向きの違う取っ手（軒先）へ回り込む／swingIn: { in, y }＝離すと、軒の下の床へ振り戻る／down: true＝真上の屋根の端に立ってしゃがむと、端から降りてぶら下がる／noKnife: true＝ぶら下がる間はナイフも振らない（寺のページの make-page.cjs の差し替えが読む）
      mantle: h.mantle ?? null, corner: h.corner ?? null, swingIn: h.swingIn ?? null, any: h.any ?? null, speed: h.speed ?? null, out: h.out ?? null, soft: h.soft ?? null, down: h.down ?? null, noKnife: h.noKnife ?? null };   // back: 'drop'＝後ろへ跳ばず、真下へ降りる／side: false＝横へ跳び出さない（12/09。塔の上で後ろ・横へ跳ぶと塔から落ちた）／cam: 'low'＝ぶら下がる間、カメラを腰の高さへ下げる（dash-boost.js）
  }
  const along = (h, x, z) => dot(x - h.a.x, z - h.a.z, h.t.x, h.t.z);
  const out = (h, x, z) => dot(x - h.a.x, z - h.a.z, h.n.x, h.n.z);
  const pointAt = (h, s) => ({ x: h.a.x + h.t.x * s, z: h.a.z + h.t.z * s });
  const clampS = (h, s, cfg = CFG) => Math.min(h.len - cfg.margin, Math.max(cfg.margin, s));
  // つかんだときの体（足）の位置
  function place(h, s, cfg = CFG) { const p = pointAt(h, s); return { x: p.x + h.n.x * cfg.off, y: h.y - cfg.hang, z: p.z + h.n.z * cfg.off }; }

  // 空中の体 p（足）・速さ v・向き face（水平）から、つかむ取っ手を選ぶ。cool(id) が真ならその取っ手は飛ばす。
  function findGrab(holds, p, v, face, cfg = CFG, cool = () => false) {
    let best = null, bestScore = Infinity;
    const hands = p.y + cfg.hang;
    for (const h of holds) {
      if (h.len < cfg.margin * 2 + .05 || cool(h.id)) continue;
      const dy = h.y - hands; if (dy > cfg.reachUp || dy < -cfg.reachDown) continue;
      const d = out(h, p.x, p.z); if (d < (h.any ? -.5 : -.05) || d > (h.out ?? cfg.grabOut)) continue;   // any（頭の上の丸桁）は、真下より少し外側からでもつかむ
      const s = along(h, p.x, p.z); if (s < -.15 || s > h.len + .15) continue;
      const vin = -dot(v.x, v.z, h.n.x, h.n.z), fin = -dot(face.x, face.z, h.n.x, h.n.z);
      if (vin < (h.any ? -3 : -.5) || !(fin > .25 || vin > 1 || h.any)) continue;   // 壁へ向かっている（向いている）ときだけ。any＝頭の上を沿って走る桁（丸桁）：沿って走りながら跳んでもつかむ
      const score = Math.abs(dy) + d * .5;
      if (score < bestScore) { bestScore = score; best = { hold: h, s: clampS(h, s, cfg) }; }
    }
    return best;
  }
  // 端から先へ続く取っ手（同じ高さ・同じ向き・端どうしが 0.45 m 以内）
  function continuation(holds, h, end, cfg = CFG) {
    const e = end > 0 ? h.b : h.a;
    for (const k of holds) {
      if (k === h || Math.abs(k.y - h.y) > .1 || dot(k.n.x, k.n.z, h.n.x, h.n.z) < .9) continue;
      for (const [q, s] of [[k.a, 0], [k.b, k.len]]) if (Math.hypot(q.x - e.x, q.z - e.z) < .45) return { hold: k, s: clampS(k, s, cfg) };
    }
    return null;
  }
  // 跳び移る先：dir = 'up' | 'down' | 'left' | 'right'（left/right は取っ手の向き t に対して −/+）
  function hopTarget(holds, h, s, dir, cfg = CFG) {
    const here = pointAt(h, s); let best = null, bestCost = Infinity;
    for (const k of holds) {
      if (k === h || dot(k.n.x, k.n.z, h.n.x, h.n.z) < .9 || Math.abs(out(h, k.a.x, k.a.z)) > cfg.plane) continue;
      const dy = k.y - h.y, s2 = along(k, here.x, here.z);
      if (dir === 'up' || dir === 'down') {
        const [lo, hi] = dir === 'up' ? cfg.hopUp : cfg.hopDown, rise = dir === 'up' ? dy : -dy;
        if (rise < lo || rise > hi || s2 < -.3 || s2 > k.len + .3 || k.len < cfg.margin * 2 + .05) continue;
        if (rise < bestCost) { bestCost = rise; best = { hold: k, s: clampS(k, s2, cfg) }; }
      } else {
        if (Math.abs(dy) > cfg.hopSideRise || k.len < cfg.margin * 2 + .05) continue;
        // h の向き t に沿った座標で、k の両端と今の手の位置 s を比べる
        const ka = along(h, k.a.x, k.a.z), kb = along(h, k.b.x, k.b.z), kmin = Math.min(ka, kb), kmax = Math.max(ka, kb);
        const gap = dir === 'right' ? kmin - s : s - kmax;   // k の近い端まで（進む向きの先にあるときだけ正）
        if (gap < cfg.hopSide[0] || gap > cfg.hopSide[1]) continue;
        const inH = dir === 'right' ? kmin + cfg.margin + .05 : kmax - cfg.margin - .05, q = pointAt(h, inH);
        const cost = gap + Math.abs(dy) * .5;
        if (cost < bestCost) { bestCost = cost; best = { hold: k, s: clampS(k, along(k, q.x, q.z), cfg) }; }
      }
    }
    return best;
  }
  // 倒した向き（世界の水平の向き mx, mz と大きさ）を、取っ手に対して「沿う・壁へ・離れる」に分ける
  function intent(h, mx, mz) {
    const al = dot(mx, mz, h.t.x, h.t.z), into = -dot(mx, mz, h.n.x, h.n.z);
    return { along: al, into, away: -into };
  }
  // 跳び移りの弧：t = 0〜1
  function hopPoint(from, to, t, arc) {
    const e = t * t * (3 - 2 * t);
    // arc 'under'（軒の下から軒先の外へ回り込む）：先に外へ出て、あとから上がる（頭が軒先の下の面をくぐる）。跳び上がらない
    if (arc === 'reach') return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: from.z + (to.z - from.z) * e };
    if (arc === 'under') return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * Math.pow(t, 2.5), z: from.z + (to.z - from.z) * e };
    const lift = .25 + Math.max(0, to.y - from.y) * .2;
    return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * (1 - Math.pow(1 - t, 2.2)) + lift * Math.sin(Math.PI * t), z: from.z + (to.z - from.z) * e };
  }
  const hopSeconds = (from, to) => .3 + Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * .07;
  const api = { CFG, normalize, along, out, pointAt, place, findGrab, continuation, hopTarget, intent, hopPoint, hopSeconds };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ---------------- ブラウザ ----------------
  const OFF = new URLSearchParams(location.search).get('hang') === '0';
  const LATCH = new URLSearchParams(location.search).get('hangLatch') !== '0';   // ?hangLatch=0 で前（斜めにつかむと「前」が横に伝うになる）
  const holds = [];
  const stats = { grabs: 0, shimmy: 0, hops: 0, hopUps: 0, hopSides: 0, hopDowns: 0, ejects: 0, sideJumps: 0, mantles: 0, drops: 0, longest: 0 };
  let hang = null, hop = null, lastFace = { x: 0, z: -1 }, crouchWas = false;
  const cooldown = new Map();
  const skyLedgeHang = root.skyLedgeHang = {
    ...api, holds, stats, enabled: !OFF,
    add(list) { for (const h of list) holds.push(normalize(h, holds.length)); return holds; },
    active: () => !!(hang || hop),
    // 人の姿勢（human-view.js）：手の位置・体の向き・伝う足の運び
    pose() {
      if (hop) return { kind: 'hop', phase: Math.min(1, hop.t / hop.dur), yaw: Math.atan2(-hop.n.x, -hop.n.z), n: hop.n, hand: hop.hand, dir: hop.dir };
      if (!hang) return null;
      const h = hang.hold, p = pointAt(h, hang.s);
      return { kind: hang.climb > 0 ? 'climb' : 'hang', yaw: Math.atan2(-h.n.x, -h.n.z), n: h.n, t: h.t, y: h.y, hand: { x: p.x, y: h.y, z: p.z },
        gait: hang.gait, moving: hang.moving, age: hang.age, brace: hang.brace, climb: hang.climb, hold: h.id, kind2: h.kind };
    },
    current: () => hang ? { hold: hang.hold, s: hang.s, age: hang.age } : null,
    // ぶら下がっている取っ手（跳び移りの途中なら行き先）。追手の行き先・噛みつきの届き（zombie-hang.js）が使う
    holdNow: () => hang?.hold || hop?.target?.hold || null,
    reset() { hang = hop = null; cooldown.clear(); },
  };
  addEventListener('load', () => {
    const I = root.__skyInternals; if (!I || OFF) return;
    if (root.SKY_HANG_HOLDS) skyLedgeHang.add(root.SKY_HANG_HOLDS);   // 町の取っ手（facade-line.js）
    const c = I.c, U = () => I.U || { jumpVel: 7.2, gravity: 20 };
    const playing = () => I.modeRef() === 'play' && !I.z.over;
    const freeAt = (x, y, z, r = .22) => I.oe(x, y + .05, z, r, 1.7);
    const busy = () => c.onGround || busyBody();
    const busyBody = () => c.state !== 'normal' || window.skyBite?.locked || window.skyRopeSwing?.active?.() || window.skyRopeStations?.active?.() ||
      window.skyTowerTunnel?.active?.() || window.skyClearScene?.hang?.() || window.skyAutoDodge?.active?.() || c.swingFlight && c.swingFlight.age < .25;
    const now = () => I.z.t;
    const cool = id => (cooldown.get(id) ?? -1) > now();
    // 倒した向き（ゲームと同じ：カメラの向き c.yaw に対する前後・左右）
    function stick() {
      const k = I.keys, inp = I.inputState;
      let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
      const m = inp.on ? Math.hypot(inp.x, inp.y) : 0;
      if (m > .18) { f = Math.max(-1, Math.min(1, f - inp.y / m * Math.min(1, m))); r = Math.max(-1, Math.min(1, r + inp.x / m * Math.min(1, m))); }
      const s = Math.sin(c.yaw), co = Math.cos(c.yaw);
      return { x: -s * f + co * r, z: -co * f - s * r, mag: Math.min(1, Math.hypot(f, r)), f, r };
    }
    const crouch = () => !!(I.keys.KeyC || I.keys.ControlLeft || I.inputState.slideHeld);
    // 取っ手の上が立てる縁か（登り切れるか）：壁の面から奥へ mantleOver の点に、取っ手の高さ −0.15〜+0.6 m の床があり、上に体が入る
    function mantleSpot(h, s) {
      if (h.mantle === false) return null;
      const p = pointAt(h, s), x = p.x - h.n.x * CFG.mantleOver, z = p.z - h.n.z * CFG.mantleOver;
      let top = -Infinity;
      for (const b of I.near(x, z, x, z)) if (!b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > h.y - .15 && b.maxY < h.y + .6 && b.maxY > top) top = b.maxY;
      if (top === -Infinity || !I.oe(x, top + .02, z, c.r * .9, 1.75)) return null;
      return { x, y: top + .002, z };
    }
    function begin(g, how) {
      const h = g.hold, at = place(h, g.s);
      hang = { hold: h, s: g.s, age: 0, gait: 0, moving: 0, climb: 0, into: 0, brace: 0, t0: now() };
      // つかむ前から倒し続けている向き＝「この壁を登る」（12/09）。斜めに走ってつかむと、同じ向きが取っ手に対しては「横」になり、
      // 前へ倒し続けても登らず端まで横に伝っていた（寺の塔の切り欠きは奥行き 1.5 m で、縁を走って斜めに入るのが普通）。
      // 倒した向き（画面に対する前後・左右）が変わるか、離すまでは「壁へ」と読む。カメラが回っても変わらないよう、世界の向きではなく入力で覚える。
      if (how === 'grab' && LATCH) { const m = stick(), l = Math.hypot(m.f, m.r); if (l > .3 && intent(h, m.x, m.z).into > .15) hang.latch = { f: m.f / l, r: m.r / l }; }
      hop = null;
      c.pos.set(at.x, at.y, at.z); c.vel.set(0, 0, 0); c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.airT = 0; c.h = 1.75;
      if (how === 'grab') { stats.grabs++; I.Tt?.vault?.(); window.skyLandingRoll?.cancel?.(); }
      document.body.dataset.skyHang = h.id;
    }
    function release(vx, vy, vz, why) {
      if (hang) { cooldown.set(hang.hold.id, now() + CFG.regrab); stats.longest = Math.max(stats.longest, hang.age); }
      hang = null; hop = null;
      c.state = 'normal'; c.onGround = false; c.coyote = 0; c.airT = 0; c.jumpBuf = 0; c.edgeJump = why !== 'drop'; c.h = 1.75;
      c.vel.set(vx, vy, vz); document.body.dataset.skyHang = '';
    }
    function startHop(to, dir) {
      const h = hang.hold, from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, at = place(to.hold, to.s);
      hop = { from, to: at, target: to, t: 0, dur: hopSeconds(from, at), n: to.hold.n, dir, hand: { ...pointAt(to.hold, to.s), y: to.hold.y } };
      // 回り込み（corner）：体が向きを変えるので、カメラも行き先の壁へ向ける（「前」＝新しい壁へ、のまま登り切れる。前の取っ手で倒していた向きが「後ろ」になって落ちない）
      if (dir === 'corner') { hop.arc = 'under'; hop.dur += .08; hop.yaw0 = c.yaw; let d = Math.atan2(to.hold.n.x, to.hold.n.z) - c.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; hop.yawD = d; stats.corners = (stats.corners || 0) + 1; }
      cooldown.set(h.id, now() + .2); hang = null;
      stats.hops++; if (dir === 'up') stats.hopUps++; else if (dir === 'down') stats.hopDowns++; else if (dir !== 'corner') stats.hopSides++;
      I.Tt?.jump?.();
    }
    // 軒先から離す：塔の外へ落ちずに、軒の下の床へ振り戻る（回り込みの弧を逆に）
    function startSwingIn() {
      const h = hang.hold, p = pointAt(h, hang.s), from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, w = h.swingIn;
      if (w.s != null && hang.s <= w.s) return false;   // w.s：取っ手に沿って、ここまでは真下が床（ふつうに離す）。その先は床の上まで戻る
      const q = w.s != null ? place(h, w.s) : { x: p.x - h.n.x * w.in, z: p.z - h.n.z * w.in }, to = { x: q.x, y: w.y + .02, z: q.z };
      if (!freeAt(to.x, to.y, to.z, c.r * .9)) return false;
      hop = { from, to, target: null, t: 0, dur: hopSeconds(from, to) + .08, n: h.n, dir: 'in', arc: 'under', back: true, hand: { ...p, y: h.y } };
      cooldown.set(h.id, now() + .6); hang = null; stats.swingIns = (stats.swingIns || 0) + 1; I.Tt?.jump?.();
      return true;
    }
    // 屋根の端から降りてぶら下がる（down: true の取っ手＝軒先の真上に立って、しゃがむ）：先に外へ出て、あとから下がる。体は壁の向きへ回る（回り込みと同じ）
    function startDropTo() {
      for (const h of holds) {
        if (!h.down || cool(h.id) || Math.abs(c.pos.y - h.y) > .3) continue;
        const d = out(h, c.pos.x, c.pos.z), s = along(h, c.pos.x, c.pos.z); if (d < -.9 || d > .4 || s < CFG.margin || s > h.len - CFG.margin) continue;
        const at = place(h, s); if (!freeAt(at.x, at.y, at.z)) continue;
        hop = { from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, to: at, target: { hold: h, s }, t: 0, dur: .5, n: h.n, dir: 'down', arc: 'under', waitUp: true, hand: { ...pointAt(h, s), y: h.y } };
        hop.yaw0 = c.yaw; let a = Math.atan2(h.n.x, h.n.z) - c.yaw; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; hop.yawD = a;
        c.state = 'normal'; c.vel.set(0, 0, 0); c.onGround = false; stats.dropTos = (stats.dropTos || 0) + 1; I.Tt?.vault?.();
        return true;
      }
      return false;
    }
    function mantle(spot) {
      const h = hang.hold; cooldown.set(h.id, now() + .6);
      const rise = spot.y - c.pos.y;
      c.ledge = { sx: c.pos.x, sy: c.pos.y, sz: c.pos.z, tx: spot.x, ty: spot.y, tz: spot.z, t: 0, dur: .22 + .08 * rise, kind: 'mantle', low: false, dx: -h.n.x, dz: -h.n.z, speed: 0, groundedVault: false };
      c.state = 'ledge'; c.vel.set(0, 0, 0); c.onGround = false; c.jumpBuf = 0;
      hang = null; stats.mantles++; document.body.dataset.skyHang = '';
      I.Tt?.vault?.();
    }
    function stepHang(dt) {
      const h = hang.hold; hang.age += dt;
      if (window.skyBite?.locked) { release(h.n.x * .8, 0, h.n.z * .8, 'drop'); return true; }
      // 追手につかまれた（ライフが減った）：手が離れて落ちる（12/08。zombie-hang.js がぶら下がる人に手を届かせる）
      if (hang.life != null && c.life < hang.life && root.skyZombieHang?.playerTarget) { stats.pulled = (stats.pulled || 0) + 1; release(h.n.x * .8, 0, h.n.z * .8, 'drop'); return true; }
      hang.life = c.life;
      // soft の取っ手（寺の ?pagodaChain=eave の腕木・丸桁・軒先）は床の高さにぶら下がるので、追手の体に押される。体を毎回取っ手の下へ戻す（押されて宙に浮いたまま、誰にも届かない所へずれない）
      if (h.soft) { const at = place(h, hang.s); c.pos.set(at.x, at.y, at.z); }
      const m = stick(), jump = c.jumpBuf > 0; c.jumpBuf = 0;
      let it = intent(h, m.x, m.z);
      if (hang.latch) { const l = Math.hypot(m.f, m.r); if (l > .3 && (m.f * hang.latch.f + m.r * hang.latch.r) / l > .8 && mantleSpot(h, hang.s)) it = { along: 0, into: m.mag, away: -m.mag }; else hang.latch = null; }
      if (hang.waitUp && !crouch()) hang.waitUp = false;   // 降りてつかんだ押しのまま、続けて離さない
      const down = crouch() && !hang.waitUp;
      // 跳ぶ
      if (jump) {
        const side = Math.abs(it.along) > .45 && Math.abs(it.along) > Math.abs(it.into);
        if (side) {
          const dir = it.along > 0 ? 'right' : 'left', to = hopTarget(holds, h, hang.s, dir);
          if (to) { startHop(to, dir); return true; }
          if (h.side === false) return true;   // この取っ手は横へ跳び出さない（先が奈落）
          const sg = Math.sign(it.along);
          stats.sideJumps++; I.Tt?.jump?.();
          release(h.t.x * sg * CFG.sideAlong + h.n.x * CFG.sideOut, CFG.sideUp, h.t.z * sg * CFG.sideAlong + h.n.z * CFG.sideOut, 'side');
          return true;
        }
        if (it.away > .45) {   // 後ろへ：壁を蹴って、向きを壁の反対へ
          if (h.swingIn && startSwingIn()) return true;
          if (h.back === 'drop') { stats.drops++; release(h.n.x * .4, 0, h.n.z * .4, 'drop'); return true; }   // 向かいの壁が無い取っ手：後ろへ跳ばず、真下の床へ降りる
          stats.ejects++; I.Tt?.jump?.();
          release(h.n.x * CFG.ejectOut, CFG.ejectUp, h.n.z * CFG.ejectOut, 'eject');
          return true;
        }
        const up = hopTarget(holds, h, hang.s, 'up');
        if (up) { startHop(up, 'up'); return true; }
        const spot = mantleSpot(h, hang.s); if (spot) { mantle(spot); return true; }
        return true;   // 上に何も無い：ぶら下がったまま
      }
      if (down) {
        const below = hopTarget(holds, h, hang.s, 'down');
        if (below) { startHop(below, 'down'); return true; }
        if (h.swingIn && startSwingIn()) return true;
        stats.drops++; release(h.n.x * .9, 0, h.n.z * .9, 'drop'); return true;
      }
      // 壁へ倒し続けて登り切る
      if (it.into > .6 && Math.abs(it.along) < .5) { hang.climb += dt; if (hang.climb >= CFG.climbHold) { const spot = mantleSpot(h, hang.s); if (spot) { mantle(spot); return true; } } }
      else hang.climb = 0;
      // 横に伝う
      hang.moving = 0;
      if (Math.abs(it.along) > .25) {
        const v = CFG.shimmy * (h.speed || 1) * Math.max(-1, Math.min(1, it.along / .8)), next = hang.s + v * dt;
        let target = null;
        if (next > h.len - CFG.margin) target = continuation(holds, h, 1); else if (next < CFG.margin) target = continuation(holds, h, -1);
        // 端まで伝った先が、向きの違う取っ手（軒先）へ続く：回り込む（shift＝木の端（木鼻）の先へずれて回り込む。木を体が突き抜けない）
        const turn = !target && h.corner && (next > h.len - CFG.margin ? h.corner.b : next < CFG.margin ? h.corner.a : null), k = turn && holds.find(q => q.id === turn);
        if (k) { const sh = (h.corner.shift || 0) * (next > h.len - CFG.margin ? 1 : -1) * Math.sign(dot(h.t.x, h.t.z, k.t.x, k.t.z)), to = { hold: k, s: clampS(k, along(k, c.pos.x, c.pos.z) + sh) }, at2 = place(k, to.s); if (freeAt(at2.x, at2.y, at2.z)) { startHop(to, 'corner'); return true; } }
        const hold2 = target ? target.hold : h, s2 = target ? target.s : clampS(h, next), at = place(hold2, s2);
        if (freeAt(at.x, at.y, at.z)) {
          const moved = Math.hypot(at.x - c.pos.x, at.z - c.pos.z);
          if (moved > 1e-4) { hang.gait += moved / .55; hang.moving = Math.sign(v); stats.shimmy += moved; }
          hang.hold = hold2; hang.s = s2; c.pos.set(at.x, at.y, at.z);
        }
      }
      // 足が壁に付くか（壁が足の高さまで続く＝足で踏ん張る。続かない＝ぶら下がる）
      const p = pointAt(hang.hold, hang.s), fx = p.x - hang.hold.n.x * .12, fz = p.z - hang.hold.n.z * .12;
      const solid = !I.oe(fx, c.pos.y + .35, fz, .06, .3);
      hang.brace += ((solid ? 1 : 0) - hang.brace) * (1 - Math.exp(-dt * 8));
      c.vel.set(0, 0, 0); c.onGround = false;
      return true;
    }
    function stepHop(dt) {
      hop.t += dt;
      const k = Math.min(1, hop.t / hop.dur), p = hop.back ? hopPoint(hop.to, hop.from, 1 - k, hop.arc) : hopPoint(hop.from, hop.to, k, hop.arc);
      c.pos.set(p.x, p.y, p.z); c.vel.set(0, 0, 0); c.onGround = false; c.jumpBuf = 0;
      // 回り込んで着いた軒先は、壁へ倒したままなら半分の間（0.15 s）で登り切る（止まって見える間を短く）
      if (hop.yawD) c.yaw = hop.yaw0 + hop.yawD * (k * k * (3 - 2 * k));
      if (k >= 1) { const wait = hop.waitUp, turned = hop.dir === 'corner'; if (hop.target) { begin(hop.target, hop.dir === 'reach' ? 'grab' : 'hop'); if (wait) hang.waitUp = true; if (turned) hang.climb = CFG.climbHold * .5; } else { hop = null; release(0, 0, 0, 'drop'); } }
      return true;
    }
    function step(dt) {
      if (!playing()) { if (hang || hop) skyLedgeHang.reset(); return false; }
      const cr = holds.length > 0 && crouch(), press = cr && !crouchWas; crouchWas = cr;
      if (hop) return stepHop(dt);
      if (hang) {
        if (c.state !== 'normal') { hang = null; document.body.dataset.skyHang = ''; return false; }   // ほかの物（噛みつき・救済など）が体を動かした
        return stepHang(dt);
      }
      if (press && c.onGround && !busyBody() && startDropTo()) return true;
      if (!holds.length || busy()) return false;
      const hv = Math.hypot(c.vel.x, c.vel.z); if (hv > 1) lastFace = { x: c.vel.x / hv, z: c.vel.z / hv };
      const face = { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) };
      const g = findGrab(holds, c.pos, c.vel, dot(face.x, face.z, lastFace.x, lastFace.z) > -.2 ? face : lastFace, CFG, cool);
      if (!g) return false;
      // soft：体を 1 コマで取っ手へ飛ばさず、短い手伸ばし（0.1〜0.28 s）でつなぐ
      const at = g.hold.soft && place(g.hold, g.s), far = at ? Math.hypot(at.x - c.pos.x, at.y - c.pos.y, at.z - c.pos.z) : 0;
      if (far > .12) { hop = { from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, to: at, target: g, t: 0, dur: Math.min(.28, .08 + .3 * far), n: g.hold.n, dir: 'reach', arc: 'reach', hand: { ...pointAt(g.hold, g.s), y: g.hold.y } }; c.vel.set(0, 0, 0); return true; }
      begin(g, 'grab'); return true;
    }
    // ゲームの体の処理の先頭（塔の筒より前）に入る
    const tunnel = root.skyTowerTunnel ||= {};
    const inner = tunnel.step;
    tunnel.step = dt => step(dt) || (inner ? inner(dt) : false);
    skyLedgeHang.step = step;
    // 新しいラン・ポーズからの再開でも、ぶら下がりは残さない
    const base = root.skyDash?.reset;
    if (base) root.skyDash.reset = (...a) => { skyLedgeHang.reset(); return base.apply(root.skyDash, a); };
  });
})(typeof window === 'object' ? window : globalThis);
