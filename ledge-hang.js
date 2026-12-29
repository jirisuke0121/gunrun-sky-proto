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
//   横は自動 ：倒し続けるだけで、端から次の取っ手へ自分で移る（12/27、AUTO。docs/HANG_AUTO_2026-12-27.md。?hangAuto=0 で前）。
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
    // 12/09 試作（?pagodaChain=traverse、寺の塔）：角を回る・縁から取っ手へ降りる。corner・lower を付けた取っ手だけ（付いていなければ前と同じ）
    cornerWalk: .45,  // 直角の 2 本の端がこの距離以内なら、伝ったまま角を回る
    cornerHop: 1.0,   // この距離以内なら、角の先へ跳び移る（柱で切れた角）
    cornerOut: .8,    // 出隅を回るとき、角から外へふくらむ量（追手の体＝半径 0.3 の四角が角に当たらない）
    cornerTurn: .34,  // 伝って角を回る時間（s）
    cornerWait: .22,  // 切れた角の端で横へ倒し続けて、跳び移るまで（s）
    lowerReach: 1.0, lowerSpeed: 3.2, lowerTime: .36,   // 縁から降りてつかむ：縁からこの距離以内・縁に沿う速さがこれ未満・かかる時間
    // 12/12「ジャンプで次の取っ手へ」（docs/HANG_NEXT_2026-12-12.md。本人「もっとぴょんぴょんと次の取っ手に飛び移れればいい。
    //   アナログパッドで適切な位置まで調整しないといけないから、そうこうしてるうちにゾンビにやられる」）。?hangNext=0 で前。
    //   ジャンプ 1 回で、手の位置に関係なく、届く範囲の次の取っ手へ跳ぶ（前の作りは真上 ±0.3 m・横は端まで 0.4〜2.6 m だけ＝先に横に伝って位置を合わせた）。
    nextSide: 3.4,    // 壁に沿って跳べる距離（今の手の位置から、次の取っ手の着く点まで）
    nextUp: 1.95, nextDown: 1.95,   // 上・下へ跳べる高さ
    nextReach: 3.6,   // 沿う距離と上がる高さを合わせた距離の上限
    nextSlide: 3.4,   // 同じ取っ手の上を跳んで進む 1 回の距離（寺の架木：出口・角へ／次の取っ手が遠いとき近づく）
    // 12/27「横は自動」（本人「ジャンプ連打しないと横移動できないのやりづらいからそこは自動に」）。?hangAuto=0 で前。追手は前の速さのまま（shimmy）
    autoSpeed: 2.6,   // 横に倒して伝う速さ（m/s。取っ手の speed が付いていて、それより速いときは速い方）
    autoWait: .1,     // 端に着いてから、次の取っ手へ自分で移るまで（s）
    // 12/27「上も自動」（本人「縁の登りやすさもっとスムーズにできそう」）。?hangUp=0 で前（上はジャンプ・登り切りは 0.3 s の押し続け）
    upWait: .08,      // 壁へ倒し続けて、次の取っ手へ跳ぶ・登り切るまで（s）
    dropHold: .35,    // しゃがみ（スライドボタン）を押し続けて手を離すまで（s）。短く押すだけでは落ちない（下に取っ手があれば降りる）
  });
  const dot = (ax, az, bx, bz) => ax * bx + az * bz;
  const wrap = a => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a; };

  // 取っ手：a・b は壁の面の上の 2 点（同じ高さ y）、n は壁から外へ出る向き（水平・長さ 1）。
  function normalize(h, i = 0) {
    const ax = h.a[0], az = h.a[h.a.length - 1], bx = h.b[0], bz = h.b[h.b.length - 1];
    const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / (len || 1), tz = (bz - az) / (len || 1);
    let nx = h.n[0], nz = h.n[1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    return { id: h.id ?? 'h' + i, a: { x: ax, z: az }, b: { x: bx, z: bz }, y: h.y, n: { x: nx, z: nz }, t: { x: tx, z: tz }, len,
      kind: h.kind || 'ledge', top: h.top ?? null, group: h.group ?? null, look: h.look ?? null,
      back: h.back ?? null, side: h.side ?? null, cam: h.cam ?? null,   // back: 'drop'＝後ろへ跳ばず、真下へ降りる／side: false＝横へ跳び出さない（12/09。塔の上で後ろ・横へ跳ぶと塔から落ちた）／cam: 'low'＝ぶら下がる間、カメラを腰の高さへ下げる（dash-boost.js）
      // 12/09 試作（付いていなければ前と同じ）：corner＝同じ名前の取っ手と角でつながる／mantle: false＝上が高欄で登り切れない／over＝登り切る足の位置（面から奥へ）
      //   lower: true＝上の縁でしゃがむと、降りてつかむ／down: 'corner'＝下に床が無い取っ手。しゃがみ・後ろ＋ジャンプは、落ちずに角の内側の取っ手へ回る
      corner: h.corner ?? null, mantle: h.mantle ?? null, over: h.over ?? null, lower: h.lower ?? null, down: h.down ?? null,
      // 12/09 塔の登り（temple.html の既定。付いていなければ前と同じ）：
      //   mantle: [[s0, s1], …]＝この範囲でだけ登り切る（高欄の切れ目）／drop＝登り切る床が取っ手より下でもよい深さ（高欄の上の手 → 縁の床）
      //   lead: ±1＝壁へ倒す（前）と、登り切れない所では取っ手の a→b（+1）／b→a（−1）へ伝う（前だけで道なりに進む）／speed＝伝う速さの倍率
      //   rise: { s }＝壁へ倒す（前）と、すぐ上の取っ手へ跳び上がる（s＝上の取っ手で横へずらす量。斜めの手伸ばし）／from: 'hold'＝跳んで直にはつかめない（降りる・跳び移るだけ）
      //   soft＝つかむ瞬間に体を飛ばさず、短い手伸ばし（0.1〜0.28 s）でつなぐ／noKnife＝ぶら下がる間はナイフも振らない（temple.html の差し替えが読む）／quick＝登り切るまでの押し続けを短く
      lead: h.lead ?? null, speed: h.speed ?? null, rise: h.rise ?? null, from: h.from ?? null, drop: h.drop ?? null, soft: h.soft ?? null, noKnife: h.noKnife ?? null, quick: h.quick ?? null,
      // view: 'keep'＝ぶら下がる間、スマホの「画面の向きへ倒す」で体の向き（＝カメラ）を回さない（follow-camera.js が読む。横に倒すと回って、伝う向きが画面の上で逆になった。12/10）
      view: h.view ?? null,
      // 12/10 夜 2（塔の登り）：lower: 'exit'＝mantle の範囲（出口）でだけ降りる／lowerDy＝立つ床は取っ手の高さ + これ（高欄の架木なら −1.1：高欄の内の床から、高欄を越えて架木にぶら下がる）
      lowerDy: h.lowerDy ?? null,
      //   cornerEnds: [-1｜1 …]＝角を回って出て行ける端（−1＝a・+1＝b）。付いていなければ両端（前と同じ）。
      //   出口の架木の脇の角は、先が行き止まり（登り切れない横の架木）なので、スマホで出口へ倒し続けても角を回らずに越える（審査：初層で 0.8 秒回り道）
      cornerEnds: h.cornerEnds ?? null };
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
      if (h.len < cfg.margin * 2 + .05 || cool(h.id) || h.from === 'hold') continue;
      const dy = h.y - hands; if (dy > cfg.reachUp || dy < -cfg.reachDown) continue;
      const d = out(h, p.x, p.z); if (d < -.05 || d > cfg.grabOut) continue;
      const s = along(h, p.x, p.z); if (s < -.15 || s > h.len + .15) continue;
      const vin = -dot(v.x, v.z, h.n.x, h.n.z), fin = -dot(face.x, face.z, h.n.x, h.n.z);
      if (vin < -.5 || !(fin > .25 || vin > 1)) continue;   // 壁へ向かっている（向いている）ときだけ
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
  // 角の先の取っ手（12/09 試作）：同じ高さ・向きが直角・同じ corner の名前・端どうしが cornerHop 以内。
  //   walk＝端が cornerWalk 以内（伝ったまま回る）。sign＝先の取っ手で角から離れる向き（+1 は a → b）。
  function cornerNext(holds, h, end, cfg = CFG) {
    if (!h.corner || h.cornerEnds && !h.cornerEnds.includes(end > 0 ? 1 : -1)) return null;
    const e = end > 0 ? h.b : h.a; let best = null, bd = cfg.cornerHop;
    for (const k of holds) {
      if (k === h || k.corner !== h.corner || Math.abs(k.y - h.y) > .1 || Math.abs(dot(k.n.x, k.n.z, h.n.x, h.n.z)) > .3 || k.len < cfg.margin * 2 + .05) continue;
      for (const [q, s, sign] of [[k.a, 0, 1], [k.b, k.len, -1]]) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; best = { hold: k, s: clampS(k, s, cfg), sign, gap: d, walk: d < cfg.cornerWalk }; } }
    }
    return best;
  }
  // 角を回る道の途中の点：出隅（進む向きが先の壁の外向きと同じ）は角から外へふくらむ。入隅はまっすぐ。
  function cornerVia(h, sFrom, k, sTo, cfg = CFG, dh = sFrom > h.len / 2 ? 1 : -1) {   // dh＝今の取っ手のどちらの端の角か（+1 は b）。省くと近い端
    const from = place(h, sFrom, cfg), to = place(k, sTo, cfg);
    const eh = dh > 0 ? h.b : h.a, o = out(k, eh.x, eh.z), cx = eh.x - k.n.x * o, cz = eh.z - k.n.z * o;   // 角＝今の取っ手の端を、先の壁の面へ下ろした点（柱で切れた角でも、壁の角）
    const convex = dot(h.t.x * dh, h.t.z * dh, k.n.x, k.n.z) > .5;
    return convex ? { x: cx + (h.n.x + k.n.x) * cfg.cornerOut, y: (from.y + to.y) / 2, z: cz + (h.n.z + k.n.z) * cfg.cornerOut } : { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 };
  }
  function viaPoint(from, to, via, t) {
    const e = t * t * (3 - 2 * t), u = 1 - e;
    return { x: u * u * from.x + 2 * u * e * via.x + e * e * to.x, y: from.y + (to.y - from.y) * e + .1 * Math.sin(Math.PI * t), z: u * u * from.z + 2 * u * e * via.z + e * e * to.z };
  }
  // 縁から降りる弧：先に縁の外へ出て、それから手の高さまで下がる（追手の「降りてぶら下がる」＝よじ登りの逆と同じ順）
  function lowerPoint(from, to, t) {
    const sm = v => v * v * (3 - 2 * v), over = sm(Math.min(1, t / .5)), down = sm(Math.max(0, (t - .3) / .7));
    return { x: from.x + (to.x - from.x) * over, y: from.y + (to.y - from.y) * down, z: from.z + (to.z - from.z) * over };
  }
  // 縁の上に立つ体 p（足）から、降りてつかめる取っ手（lower: true だけ）
  function findLower(holds, p, v, cfg = CFG) {
    let best = null, bd = Infinity;
    for (const h of holds) {
      if (!(h.lower === true || h.lower === 'exit') || h.len < cfg.margin * 2 + .05 || Math.abs(p.y - (h.y + (h.lowerDy || 0))) > .3) continue;
      const d = -out(h, p.x, p.z); if (d < -.25 || d > cfg.lowerReach + (h.over ?? cfg.mantleOver) - cfg.mantleOver) continue;
      const s = along(h, p.x, p.z); if (s < 0 || s > h.len) continue;
      if (h.lower === 'exit' && !(Array.isArray(h.mantle) && h.mantle.some(([a, b]) => s >= a - .3 && s <= b + .3))) continue;   // 出口の脇だけ
      if (Math.abs(dot(v.x, v.z, h.t.x, h.t.z)) > cfg.lowerSpeed) continue;
      if (d < bd) { bd = d; best = { hold: h, s: clampS(h, s, cfg) }; }
    }
    return best;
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
  // 12/12 ジャンプで次へ：今の取っ手 h の手の位置 s から届く、同じ壁の取っ手（手の位置は合わせない）。
  //   d＝壁に沿う向き（h の t）でのずれ（+ は右＝a→b）、dy＝高さの差。着く点は次の取っ手の上で今の手にいちばん近い点。
  // 取っ手 k の上で、道の先の点（登り切る範囲の近い点・無ければ lead の端）。どちらも無ければ null
  function toward(k, s, cfg = CFG) { const r = mantleNear(k, s, cfg); if (r != null) return r; return k.lead ? (k.lead > 0 ? k.len - cfg.margin : cfg.margin) : null; }
  function nextReach(holds, h, s, cfg = CFG, far = false) {
    const here = pointAt(h, s), list = [];
    for (const k of holds) {
      if (k === h || k.len < cfg.margin * 2 + .05 || dot(k.n.x, k.n.z, h.n.x, h.n.z) < .9 || Math.abs(out(h, k.a.x, k.a.z)) > cfg.plane) continue;
      const dy = k.y - h.y; if (far && Math.abs(along(h, pointAt(k, clampS(k, along(k, here.x, here.z), cfg)).x, pointAt(k, clampS(k, along(k, here.x, here.z), cfg)).z) - s) > cfg.nextSide * 2) continue;
      if (dy > cfg.nextUp || dy < -cfg.nextDown) continue;
      const s0 = clampS(k, along(k, here.x, here.z), cfg), fits = t => { const q = pointAt(k, t), d = along(h, q.x, q.z) - s; return Math.abs(d) <= cfg.nextSide && Math.hypot(d, Math.max(0, dy)) <= cfg.nextReach ? d : null; };
      if (fits(s0) == null) { if (far) { const q = pointAt(k, s0); list.push({ hold: k, s: s0, d: along(h, q.x, q.z) - s, dy, far: true }); } continue; }
      // 道の先へ寄せて着く（寺の架木：出口＝登り切る範囲、無ければ道なりの向き lead の端）。届く範囲で、いちばん寄せた点
      const goal = toward(k, s0, cfg); let s2 = s0;
      if (goal != null) for (let i = 10; i >= 1; i--) { const t = s0 + (goal - s0) * i / 10; if (fits(t) != null) { s2 = t; break; } }
      list.push({ hold: k, s: s2, d: fits(s2), dy });
    }
    return list;
  }
  // want：'forward'＝上の取っ手（いちばん高い所、同じなら近い所）／'right'・'left'＝その向きの取っ手（高い所から）／'down'＝下の取っ手（すぐ下から）
  //   far: true＝届かない所も返す（far: true の印付き。先に今の取っ手の上を跳んで近づくため）
  function pickNext(holds, h, s, want, cfg = CFG, far = false) {
    let c = nextReach(holds, h, s, cfg, far);
    if (want === 'forward') c = c.filter(g => g.dy >= .3);
    else if (want === 'down') c = c.filter(g => g.dy <= -.3);
    else c = c.filter(g => (want === 'right' ? g.d : -g.d) >= .3);
    c.sort((p, q) => want === 'down' ? (q.hold.y - p.hold.y) || Math.abs(p.d) - Math.abs(q.d) : (q.hold.y - p.hold.y) || Math.abs(p.d) - Math.abs(q.d));
    const g = c[0]; if (!g) return null;
    return { far: !!g.far, hold: g.hold, s: g.s, dir: Math.abs(g.d) < .6 ? (g.dy > 0 ? 'up' : 'down') : g.d > 0 ? 'right' : 'left', d: g.d, dy: g.dy };
  }
  // 同じ取っ手で、登り切る範囲（mantle の配列）のいちばん近い点（範囲の端から 0.15 m 内側）。範囲が無ければ null
  function mantleNear(h, s, cfg = CFG) {
    if (!Array.isArray(h.mantle)) return null; let best = null;
    for (const [a, b] of h.mantle) { const lo = Math.min(a + .15, (a + b) / 2), hi = Math.max(b - .15, (a + b) / 2), t = clampS(h, Math.min(hi, Math.max(lo, s)), cfg); if (best == null || Math.abs(t - s) < Math.abs(best - s)) best = t; }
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
    if (arc === 'reach') return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, z: from.z + (to.z - from.z) * e };   // 手伸ばし（soft）：跳ばない
    const lift = .25 + Math.max(0, to.y - from.y) * .2;
    return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * (1 - Math.pow(1 - t, 2.2)) + lift * Math.sin(Math.PI * t), z: from.z + (to.z - from.z) * e };
  }
  // 高欄を越えて登り切る弧（12/09 塔の登り。drop の取っ手）：先に足を架木の高さ top まで上げ、越えてから床へ下りる（高欄の中を体が抜けない）
  function overPoint(from, to, top, t) {
    const sm = v => v * v * (3 - 2 * v), up = sm(Math.min(1, t / .4)), across = sm(Math.max(0, Math.min(1, (t - .38) / .44))), down = sm(Math.max(0, (t - .8) / .2));
    return { x: from.x + (to.x - from.x) * across, y: from.y + (top - from.y) * up + (to.y - top) * down, z: from.z + (to.z - from.z) * across };
  }
  const overSeconds = (from, top) => .34 + .08 * Math.max(0, top - from.y);
  const hopSeconds = (from, to) => .3 + Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) * .07;
  // 登り切れる範囲（mantle が範囲の配列のとき。12/09 塔の登り）
  const inMantle = (h, s) => !Array.isArray(h.mantle) || h.mantle.some(([a, b]) => s >= a - .05 && s <= b + .05);
  const api = { inMantle, overPoint, overSeconds, CFG, normalize, along, out, pointAt, place, findGrab, continuation, hopTarget, intent, hopPoint, hopSeconds, cornerNext, cornerVia, viaPoint, lowerPoint, findLower, nextReach, pickNext, mantleNear, toward };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ---------------- ブラウザ ----------------
  const OFF = new URLSearchParams(location.search).get('hang') === '0';
  const LATCH = new URLSearchParams(location.search).get('hangLatch') !== '0';
  const NEXT = new URLSearchParams(location.search).get('hangNext') !== '0';   // 12/12 ジャンプで次の取っ手へ・跳んでいる間の押しを覚える・しゃがみの長押しで離す（?hangNext=0 で前）   // ?hangLatch=0 で前（斜めにつかむと「前」が横に伝うになる）
  const AUTO = NEXT && new URLSearchParams(location.search).get('hangAuto') !== '0';   // 12/27 横に倒し続けるだけで次の取っ手へ（?hangAuto=0 で前）
  const UP = AUTO && new URLSearchParams(location.search).get('hangUp') !== '0';   // 12/27 壁へ倒し続けるだけで上の取っ手へ・屋根へ（?hangUp=0 で前）
  const holds = [];
  const stats = { ups: 0, autos: 0, nexts: 0, nextNone: 0, queued: 0, crouchSafe: 0, grabs: 0, shimmy: 0, hops: 0, hopUps: 0, hopSides: 0, hopDowns: 0, ejects: 0, sideJumps: 0, mantles: 0, drops: 0, longest: 0, corners: 0, cornerHops: 0, lowers: 0 };
  let hang = null, hop = null, lastFace = { x: 0, z: -1 }, chainEntry = null;
  const cooldown = new Map();
  const skyLedgeHang = root.skyLedgeHang = {
    ...api, holds, stats, enabled: !OFF, auto: AUTO,
    // ぶら下がる間、体の向き（＝カメラ）を回さない取っ手か（follow-camera.js）。回すと、横に倒した親指の向きが壁に対して変わり、行ったり来たりした（12/27、旧市街）
    still: () => { const k = hang?.hold || hop?.target?.hold || AUTO && hop?.overHold; return !!k && (AUTO || k.view === 'keep'); },
    add(list) { for (const h of list) holds.push(normalize(h, holds.length)); return holds; },
    active: () => !!(hang || hop),
    // 人の姿勢（human-view.js）：手の位置・体の向き・伝う足の運び
    pose() {
      if (hop) { const ph = Math.min(1, hop.t / hop.dur), y1 = Math.atan2(-hop.n.x, -hop.n.z);
        if (!hop.n0) return { kind: 'hop', phase: ph, yaw: y1, n: hop.n, hand: hop.hand, dir: hop.dir };
        const y0 = Math.atan2(-hop.n0.x, -hop.n0.z), e = ph * ph * (3 - 2 * ph), yaw = y0 + wrap(y1 - y0) * e;   // 角を回る間、体の向きを前の壁から先の壁へ
        return { kind: 'hop', phase: ph, yaw, n: { x: -Math.sin(yaw), z: -Math.cos(yaw) }, hand: hop.hand, dir: hop.dir, corner: hop.corner }; }
      if (!hang) return null;
      const h = hang.hold, p = pointAt(h, hang.s);
      return { kind: hang.climb > 0 ? 'climb' : 'hang', yaw: Math.atan2(-h.n.x, -h.n.z), n: h.n, t: h.t, y: h.y, hand: { x: p.x, y: h.y, z: p.z },
        gait: hang.gait, moving: hang.moving, age: hang.age, brace: hang.brace, climb: hang.climb, hold: h.id, kind2: h.kind };
    },
    current: () => hang ? { hold: hang.hold, s: hang.s, age: hang.age } : null,
    // ぶら下がっている取っ手（跳び移りの途中なら行き先）。追手の行き先・噛みつきの届き（zombie-hang.js）が使う
    holdNow: () => hang?.hold || hop?.target?.hold || null,
    // 今の連なりで最初につかんだ取っ手（跳びついた・上から降りた取っ手。伝う・跳び移るでは変わらない）。追手の yieldTo（zombie-hang.js、12/10 夜 2）が読む
    entryNow: () => (hang || hop?.target) ? chainEntry : null,
    // カメラの取っ手（dash-boost.js の cam: 'low'）。view: 'keep' の取っ手（寺の塔の登り）だけ、跳び移り・越える弧の間も同じ取っ手と読む
    //   （12/10 夜。越える弧でカメラが上がり、上の層の床の裏に入って一人称になった）。ほかの取っ手は前と同じ＝ぶら下がっている間だけ
    camHold: () => { const k = hang?.hold || hop?.target?.hold || hop?.overHold || null; return k?.view === 'keep' ? k : hang?.hold || null; },
    // 跳んで view: 'keep' の取っ手へ向かっている（human-view.js。12/10 夜 2）：宙にいて、keep の取っ手が横 1.6 m 以内・手の届く高さ（足の上 0〜3.4 m）にある。
    //   つかむ前の宙でも、斜めに入るとカメラが下の層の床・高欄に当たって一人称になった（タッチの初層・−60°）。keep の取っ手が無い所は false（前と同じ）
    keepNear: () => {
      if (hang || hop) return false; const c = root.__skyInternals?.c; if (!c || c.onGround || c.state !== 'normal') return false;
      for (const h of holds) { if (h.view !== 'keep') continue; const dy = h.y - c.pos.y; if (dy < 0 || dy > 3.4) continue;
        const s = Math.max(0, Math.min(h.len, along(h, c.pos.x, c.pos.z))), p = pointAt(h, s); if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 1.6) return true; }
      return false;
    },
    // カメラの注目点の高さの上限（human-view.js）：view: 'keep' の取っ手にぶら下がる・跳び移る・越える間だけ、真上の天井（上の層の床の裏）の 0.35 m 下まで。
    //   ほかの取っ手・ぶら下がっていないときは null（前と同じ）
    pivotCap: () => {
      const k = hang?.hold || hop?.target?.hold || hop?.overHold || null; if (k?.view !== 'keep') return null;
      const I = root.__skyInternals, c = I?.c; if (!c || !I.near) return null;
      let top = Infinity; const x = c.pos.x, z = c.pos.z, r = .25;
      for (const b of I.near(x - r, z - r, x + r, z + r)) if (!b.off && b.type !== 'rail' && b.minY > c.pos.y + 1.0 && b.minY < top && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) top = b.minY;
      return top < Infinity ? top - .35 : null;
    },
    reset() { hang = hop = null; cooldown.clear(); },
  };
  addEventListener('load', () => {
    const I = root.__skyInternals; if (!I || OFF) return;
    if (root.SKY_HANG_HOLDS) skyLedgeHang.add(root.SKY_HANG_HOLDS);   // 町の取っ手（facade-line.js）
    const c = I.c, U = () => I.U || { jumpVel: 7.2, gravity: 20 };
    const playing = () => I.modeRef() === 'play' && !I.z.over;
    const freeAt = (x, y, z, r = .22) => I.oe(x, y + .05, z, r, 1.7);
    const taken = () => c.state !== 'normal' || window.skyBite?.locked || window.skyRopeSwing?.active?.() || window.skyRopeStations?.active?.() ||
      window.skyTowerTunnel?.active?.() || window.skyAscent?.active || window.skyWallKicks?.active || window.skyClearScene?.hang?.() || window.skyAutoDodge?.flying || c.swingFlight && c.swingFlight.age < .25;
    const busy = () => c.onGround || taken();
    const now = () => I.z.t;
    const cool = id => (cooldown.get(id) ?? -1) > now();
    // 倒した向き（ゲームと同じ：カメラの向き c.yaw に対する前後・左右）
    function stick(off = 0) {
      const k = I.keys, inp = I.inputState;
      let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
      const m = inp.on ? Math.hypot(inp.x, inp.y) : 0;
      if (m > .18) { f = Math.max(-1, Math.min(1, f - inp.y / m * Math.min(1, m))); r = Math.max(-1, Math.min(1, r + inp.x / m * Math.min(1, m))); }
      // view: 'keep' の取っ手（12/10 塔の登り）：スマホの親指は画面（カメラ）に対する向きなので、体の向き c.yaw ではなくカメラの向きで読む。
      //   「画面の向きへ倒す」では c.yaw は進む向きで、ぶら下がる間は回さない（follow-camera.js）ので、カメラとずれたままになる。
      const F = root.skyFollowCamera, kh = hang?.hold || hop?.target?.hold, vy = m > .18 && kh && (AUTO || kh.view === 'keep') && F?.active && F.mode === 'after' && Number.isFinite(F.view?.yaw) ? F.view.yaw : c.yaw;
      const s = Math.sin(vy + off), co = Math.cos(vy + off);
      return { x: -s * f + co * r, z: -co * f - s * r, mag: Math.min(1, Math.hypot(f, r)), f, r, yaw: vy + off };
    }
    const crouch = () => !!(I.keys.KeyC || I.keys.ControlLeft || I.inputState.slideHeld);
    // 12/09 試作の取っ手（corner・lower）が 1 本でもあるか。無ければ（既定の町・寺）、しゃがみの押しはぶら下がりの間も前と同じに残す
    const proto = () => holds.some(h => h.corner || h.lower === true || h.lead);
    // 取っ手の上が立てる縁か（登り切れるか）：壁の面から奥へ mantleOver の点に、取っ手の高さ −0.15〜+0.6 m の床があり、上に体が入る
    function mantleSpot(h, s) {
      if (h.mantle === false || !inMantle(h, s)) return null;   // 上が高欄（12/09 試作）／高欄の切れ目の外
      const over = h.over ?? CFG.mantleOver, p = pointAt(h, s), x = p.x - h.n.x * over, z = p.z - h.n.z * over, lo = h.y - (h.drop ?? .15);
      let top = -Infinity;
      for (const b of I.near(x, z, x, z)) if (!b.off && b.type !== 'rail' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > lo && b.maxY < h.y + .6 && b.maxY > top) top = b.maxY;
      if (top === -Infinity) return null;
      const r = c.r * .9, fits = y => I.oe(x, y + .02, z, r, 1.75);
      if (!fits(top)) {
        // 上が屋根の斜面（roof-town.js。見えない 0.2 m の段）なら、体の幅の中のいちばん高い段に立つ。12/22 に西の塔の頭へ低い寄棟を載せてから、
        // 1 点の真下の段だけを見ていて次の段に体が当たり、軒から上がれず行き止まりだった（12/24）
        let step = top; for (const b of I.near(x - r, z - r, x + r, z + r)) if (!b.off && b.roofTown && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ && b.maxY > step && b.maxY < h.y + .6) step = b.maxY;
        if (step === top || !fits(step)) return null; top = step;
      }
      return { x, y: top + .002, z };
    }
    function begin(g, how) {
      const h = g.hold, at = place(h, g.s);
      if (how === 'grab' || hop?.lower || !chainEntry) chainEntry = h;
      hang = { hold: h, s: g.s, age: 0, gait: 0, moving: 0, climb: 0, into: 0, brace: 0, t0: now(), crouchArm: !crouch(), crouchT: 0, queued: !!hop?.queued };
      // つかむ前から倒し続けている向き＝「この壁を登る」（12/09）。斜めに走ってつかむと、同じ向きが取っ手に対しては「横」になり、
      // 前へ倒し続けても登らず端まで横に伝っていた（寺の塔の切り欠きは奥行き 1.5 m で、縁を走って斜めに入るのが普通）。
      // 倒した向き（画面に対する前後・左右）が変わるか、離すまでは「壁へ」と読む。カメラが回っても変わらないよう、世界の向きではなく入力で覚える。
      if (how === 'grab' && LATCH) { const m = stick(), l = Math.hypot(m.f, m.r); if (l > .3 && intent(h, m.x, m.z).into > .15) hang.latch = { f: m.f / l, r: m.r / l }; }
      if (how === 'hop' && hop?.latch && (h.lead || h.rise || h.corner)) hang.latch = hop.latch;   // 塔の登り（12/09）：連なりの間は、つかんだときの「壁へ」の倒し方を持ち越す（カメラが回っても親指はそのまま）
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
      if (dir === 'up' && hang.hold.rise?.s) to = { hold: to.hold, s: clampS(to.hold, to.s + hang.hold.rise.s) };   // 斜めの手伸ばし（12/09 塔の登り）
      const h = hang.hold, from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, at = place(to.hold, to.s);
      hop = { from, to: at, target: to, t: 0, dur: hopSeconds(from, at), n: to.hold.n, dir, hand: { ...pointAt(to.hold, to.s), y: to.hold.y }, latch: hang.latch };
      cooldown.set(h.id, now() + .2); hang = null;
      stats.hops++; if (dir === 'up') stats.hopUps++; else if (dir === 'down') stats.hopDowns++; else stats.hopSides++;
      I.Tt?.jump?.();
    }
    // 角を回る（12/09 試作）：mode 'walk'＝伝ったまま／'hop'＝角の先へ跳び移る。d＝今の取っ手で進んでいた向き（±1）。
    // 回ったあとも、同じ向きに倒し続けていれば先へ伝い、「前」は先の壁へ、と読めるように、倒した向きを角のぶんだけ回して読む
    // （カメラが自分で／自動で先の壁へ回ったぶんは引く。カメラは動かさない）。
    function turnLeft() {
      const t = hang?.turn; if (!t) return 0;
      const used = wrap(c.yaw - t.yaw0), u = t.phi > 0 ? Math.max(0, Math.min(t.phi, used)) : Math.min(0, Math.max(t.phi, used)), rem = t.phi - u;
      if (Math.abs(rem) < .08) { hang.turn = null; return 0; }
      return rem;
    }
    function startCorner(cn, mode, d) {
      const h = hang.hold, k = cn.hold, from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, at = place(k, cn.s);
      const y0 = Math.atan2(-h.t.x * d, -h.t.z * d), y1 = Math.atan2(-k.t.x * cn.sign, -k.t.z * cn.sign);
      const turn = { phi: turnLeft() + wrap(y1 - y0), yaw0: c.yaw };
      hop = { from, to: at, target: cn, t: 0, dur: mode === 'walk' ? CFG.cornerTurn : hopSeconds(from, at) + .06, n: k.n, n0: h.n, dir: d > 0 ? 'right' : 'left',
        via: cornerVia(h, hang.s, k, cn.s, CFG, d), corner: mode, turn, hand: { ...pointAt(k, cn.s), y: k.y }, latch: hang.latch };
      cooldown.set(h.id, now() + .2); hang = null;
      if (mode === 'walk') stats.corners++; else { stats.cornerHops++; stats.hops++; I.Tt?.jump?.(); }
    }
    // 下に床が無い取っ手（縁の外の面。down: 'corner'）：しゃがみ・後ろ＋ジャンプは、落ちずに、角の内側の取っ手へ回る（12/09 試作）。
    // 内側の取っ手の下は床なので、もう一度しゃがむと下の層に降りる＝縁でしゃがむ → 回る → 降りる、が塔の「降りる道」になる
    function cornerBack() {
      const h = hang.hold; if (h.down !== 'corner') return false;
      for (const e of hang.s < h.len / 2 ? [-1, 1] : [1, -1]) { const cn = cornerNext(holds, h, e); if (!cn) continue;
        const at = place(cn.hold, cn.s); if (!freeAt(at.x, at.y, at.z)) continue;
        startCorner(cn, 'hop', e); hop.noDown = true; stats.cornerBacks = (stats.cornerBacks || 0) + 1; return true; }
      return false;
    }
    // 縁の上でしゃがむ：真下の取っ手へ降りてつかむ（12/09 試作。追手の「降りてぶら下がる」と同じ動き）
    function startLower(g) {
      const from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, at = place(g.hold, g.s);
      // 高欄の架木へ降りる（lowerDy。12/10 夜 2）：先に足を架木の上まで上げ、外へ越えてから下がる（登り切る弧の逆。高欄の中を体が抜けない）
      const over = g.hold.lowerDy ? g.hold.y + .08 : null;
      hop = { from, to: at, target: g, t: 0, dur: over != null ? overSeconds(from, over) + .12 : CFG.lowerTime, n: g.hold.n, dir: 'down', lower: true, overDown: over, hand: { ...pointAt(g.hold, g.s), y: g.hold.y } };
      c.vel.set(0, 0, 0); c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.slideBuf = 0; stats.lowers++; window.skyLandingRoll?.cancel?.();
    }
    function mantle(spot) {
      const h = hang.hold; cooldown.set(h.id, now() + .6);
      if (h.drop && spot.y < h.y - .15) {   // 高欄を越える（12/09 塔の登り）：足を架木の上まで上げてから床へ
        const from = { x: c.pos.x, y: c.pos.y, z: c.pos.z }, top = h.y + .08;
        hop = { from, to: spot, top, t: 0, dur: NEXT ? .26 + .06 * Math.max(0, top - from.y) : overSeconds(from, top), n: h.n, dir: 'up', over: true, overHold: h, hand: { ...pointAt(h, hang.s), y: h.y } };
        hang = null; stats.mantles++; stats.overs = (stats.overs || 0) + 1; document.body.dataset.skyHang = ''; I.Tt?.vault?.(); return;
      }
      const rise = spot.y - c.pos.y;
      c.ledge = { sx: c.pos.x, sy: c.pos.y, sz: c.pos.z, tx: spot.x, ty: spot.y, tz: spot.z, t: 0, dur: .22 + .08 * rise, kind: 'mantle', low: false, dx: -h.n.x, dz: -h.n.z, speed: 0, groundedVault: false, hang: true };   // hang：取っ手から登り切る（press-keep.js はこの間の押しを覚えない）
      c.state = 'ledge'; c.vel.set(0, 0, 0); c.onGround = false; c.jumpBuf = 0;
      hang = null; stats.mantles++; document.body.dataset.skyHang = '';
      I.Tt?.vault?.();
    }
    // 12/12 ジャンプで次へ
    const freeTo = g => { const at = place(g.hold, g.s); return freeAt(at.x, at.y, at.z); };
    function slideOn(h, s2, e) {   // 同じ取っ手の上を跳んで進む（横へ手を送る短い跳び。上へ跳ぶより速い）
      const d = Math.abs(s2 - hang.s); if (d < .3) return false;
      startHop({ hold: h, s: s2 }, e > 0 ? 'right' : 'left'); hop.dur = .22 + .06 * d; stats.slides = (stats.slides || 0) + 1; return true;
    }
    const quick = () => { hop.dur = .24 + .06 * Math.hypot(hop.to.x - hop.from.x, hop.to.y - hop.from.y, hop.to.z - hop.from.z); };   // 次の取っ手への跳び（前は .3 + .07 × 距離）
    // 角を回った先も、道の先（出口・lead の端）へ 3 m まで寄せて着く
    function ahead(cn) { const k = cn.hold, g = toward(k, cn.s); if (g == null) return cn; const s2 = clampS(k, cn.s + Math.sign(g - cn.s) * Math.min(3, Math.abs(g - cn.s)));
      const at = place(k, s2); return freeAt(at.x, at.y, at.z) ? { ...cn, s: s2 } : cn; }
    // 次の取っ手が届く距離より遠い：今の取っ手の上を、届く所まで跳んで近づく
    function approach(h, g) { if (!g?.far) return false; const e = Math.sign(g.d), move = Math.min(Math.abs(g.d) - CFG.nextSide + .3, CFG.nextSlide);
      return move > 0 && slideOn(h, clampS(h, hang.s + e * move), e); }
    function hopSide(e) {
      const h = hang.hold, g = pickNext(holds, h, hang.s, e > 0 ? 'right' : 'left');
      if (g && freeTo(g)) { startHop(g, g.dir); quick(); return true; }
      const cn = cornerNext(holds, h, e); if (cn && (e > 0 ? h.len - hang.s : hang.s) <= CFG.nextSide && freeTo(cn)) { startCorner(ahead(cn), 'hop', e); return true; }
      return approach(h, pickNext(holds, h, hang.s, e > 0 ? 'right' : 'left', CFG, true));
    }
    // 12/27 横は自動：端の先に取っ手が無くても、手の届く上に、その向きへ続く取っ手（今の端より 0.5 m 以上先まである）か、框（rise）の架木があれば、そこへ。
    //   架木へは真上に上がる（rise.s の斜めは、来た向きへ戻ることがある）
    function sideAbove(h, s, e) {
      let best = null;
      for (const g of nextReach(holds, h, s)) { if (g.dy < .3) continue; const k = g.hold, here = pointAt(h, s), q = pointAt(h, s + e * .6), s2 = clampS(k, along(k, q.x, q.z)), p2 = pointAt(k, s2), on = (along(h, p2.x, p2.z) - s) * e;   // on＝その向きへ実際に進む距離（戻る方へは移らない）
        if (on < .5 && !h.rise) continue; const t = on < .5 ? { ...g, s: clampS(k, along(k, here.x, here.z)) } : { ...g, s: s2 }; if (!best || g.dy < best.dy) best = t; }
      return best;
    }
    // 前（倒さない・壁へ）：上の取っ手 → ここで登り切る → 同じ取っ手の登り切る所（出口）へ → 道なりの向き（lead）の端・角の先 → 道（SKY_HANG_ROUTES）の次
    function hopForward() {
      const h = hang.hold, s = hang.s, g = pickNext(holds, h, s, 'forward');
      if (g && freeTo(g)) { startHop(g, g.dir); quick(); return true; }
      const spot = mantleSpot(h, s); if (spot) { mantle(spot); return true; }
      const r = mantleNear(h, s); if (r != null && Math.abs(r - s) > .05) { const e = Math.sign(r - s); return slideOn(h, s + e * Math.min(Math.abs(r - s), CFG.nextSlide), e) || (startHop({ hold: h, s: r }, e > 0 ? 'right' : 'left'), true); }
      if (h.lead) { const e = h.lead, room = e > 0 ? h.len - CFG.margin - s : s - CFG.margin, cn = cornerNext(holds, h, e);
        if (cn && room <= CFG.nextSide && freeTo(cn)) { startCorner(ahead(cn), cn.walk && room < .1 ? 'walk' : 'hop', e); return true; }
        if (room > .1) return slideOn(h, clampS(h, s + e * Math.min(room, CFG.nextSlide)), e) || (startHop({ hold: h, s: clampS(h, s + e * room) }, e > 0 ? 'right' : 'left'), true); }
      if (approach(h, pickNext(holds, h, s, 'forward', CFG, true))) return true;
      for (const rt of root.SKY_HANG_ROUTES || []) { const i = (rt.path || []).findIndex(p => p.hold === h.id); if (i < 0 || i >= rt.path.length - 1) continue;
        const k = rt.path[i + 1].hold, n = nextReach(holds, h, s).find(q => q.hold.id === k);
        if (n && freeTo(n)) { startHop(n, Math.abs(n.d) < .6 ? (n.dy > 0 ? 'up' : 'down') : n.d > 0 ? 'right' : 'left'); return true; } }
      return false;
    }
    function stepHang(dt) {
      const h = hang.hold; hang.age += dt;
      if (window.skyBite?.locked) { release(h.n.x * .8, 0, h.n.z * .8, 'drop'); return true; }
      // 追手につかまれた（ライフが減った）：手が離れて落ちる（12/08。zombie-hang.js がぶら下がる人に手を届かせる）
      if (hang.life != null && c.life < hang.life && root.skyZombieHang?.playerTarget) { stats.pulled = (stats.pulled || 0) + 1; release(h.n.x * .8, 0, h.n.z * .8, 'drop'); return true; }
      hang.life = c.life;
      const m = stick(turnLeft()), jump = c.jumpBuf > 0 || hang.queued; c.jumpBuf = 0; hang.queued = false; if (proto()) c.crouchPressed = false;
      let it = intent(h, m.x, m.z);
      // view: 'keep'（12/10 夜 2、塔の登り）：倒した向きを、壁が画面に見える向きで読む＝上は「登る（壁へ）」、左右は「画面で壁が延びる向きへ伝う」。
      //   カメラが壁に斜め（35〜60°）のまま止まっていると、世界の向きで読んだ親指が「壁から離れる」になり、出口を指しても 8 秒ぶら下がったままの回があった（審査）。
      //   カメラが壁に沿うほど横を向いている（画面の横と壁の延びる向きが 0.3 未満）ときは、前と同じ世界の向き。
      if (AUTO || h.view === 'keep') { const rt = h.t.x * Math.cos(m.yaw) - h.t.z * Math.sin(m.yaw);
        if (Math.abs(rt) > .3 && m.mag > .05) it = { along: Math.sign(rt) * m.r, into: m.f, away: -m.f }; }
      if (hang.latch) { const l = Math.hypot(m.f, m.r); if (l > .3 && (m.f * hang.latch.f + m.r * hang.latch.r) / l > .8 && (mantleSpot(h, hang.s) || h.lead || h.rise)) it = { along: 0, into: m.mag, away: -m.mag }; else hang.latch = null; }
      // 角でつながる取っ手（12/09 試作）：角を回ってきたあと、カメラが壁に対して斜めでも、「前」だけを倒していれば「壁へ＝登る」と読む
      // （前だけ＝入力の前後が 9 割以上。斜めのカメラだと同じ「前」が半分「横」になり、登らずに来た角へ戻っていた）。登り切れる取っ手だけ。
      if (h.corner && !hang.latch) { const l = Math.hypot(m.f, m.r); if (l > .3 && m.f / l > .9 && it.into > .3 && mantleSpot(h, hang.s)) it = { along: 0, into: m.mag, away: -m.mag }; }
      // 12/09 塔の登り：前（壁へ）だけで道なりに。rise＝上の取っ手へ跳び上がる／lead＝登り切れない所では取っ手に沿って伝う（範囲に着いたら登る）
      // 12/10 夜：框の端で、跳び上がる先の側（斜め上の架木の側）へ倒し続けても跳び上がる。スマホはぶら下がる間カメラを回さないので、
      //   壁沿いに歩いて来て跳びつくと、画面の「前」が壁沿いになる（塔を続けて登ると二層・三層で 1.1 秒止まっていた）。端でない所の横は今までどおり伝う。
      let riseSide = false;
      if (h.rise && !jump && Math.abs(it.along) > .3 && Math.abs(it.along) >= it.into) { const sg = Math.sign(it.along);
        if (Math.abs(clampS(h, hang.s + sg * .1) - hang.s) < 1e-3) { const up = hopTarget(holds, h, hang.s, 'up');
          if (up) { const at = place(up.hold, clampS(up.hold, up.s + (h.rise.s || 0))); riseSide = sg * ((at.x - c.pos.x) * h.t.x + (at.z - c.pos.z) * h.t.z) > .2; } } }
      if (h.rise && !jump && ((it.into > .3 && Math.abs(it.along) < it.into) || riseSide)) { hang.riseT = (hang.riseT || 0) + dt;
        if (hang.riseT >= (h.rise.wait ?? .08)) { const up = hopTarget(holds, h, hang.s, 'up'); if (up) { startHop(up, 'up'); return true; } } }
      else if (hang) hang.riseT = 0;
      if (h.lead && !jump && it.into > .3 && Math.abs(it.along) < it.into && !mantleSpot(h, hang.s)) it = { along: h.lead * Math.min(1, it.into + .2), into: 0, away: 0 };
      if (hang.noDown && !crouch()) hang.noDown = false;   // 縁から降りたときのしゃがみは、いちど離すまで「離す」に数えない
      const down = crouch() && !hang.noDown;
      // 12/12 ジャンプで次へ（?hangNext=0 で下の前の作り）
      if (jump && NEXT) {
        const side = Math.abs(it.along) > .45 && Math.abs(it.along) > Math.abs(it.into);
        if (!side && it.away > .45) {   // 後ろへ（前と同じ）
          if (cornerBack()) return true;
          if (h.back === 'drop') { stats.drops++; release(h.n.x * .4, 0, h.n.z * .4, 'drop'); return true; }
          stats.ejects++; I.Tt?.jump?.();
          release(h.n.x * CFG.ejectOut, CFG.ejectUp, h.n.z * CFG.ejectOut, 'eject');
          return true;
        }
        // 横へ倒していれば、その向きの取っ手 → 角の先 → 遠い取っ手へ近づく。どれも無ければ「前」と同じ（横へ跳び出して落ちない）。
        //   ここで登り切れるなら、横の倒しより登り切る（スマホの親指は斜めにふらつく。出口で横に倒れて、出口から離れる向きへ跳んでいた）
        const spotHere = side && mantleSpot(h, hang.s); if (spotHere) { stats.nexts++; mantle(spotHere); return true; }
        if (side && hopSide(it.along > 0 ? 1 : -1)) { stats.nexts++; return true; }
        if (hopForward()) { stats.nexts++; return true; }
        stats.nextNone++; return true;   // 行ける所が無い：ぶら下がったまま
      }
      // 跳ぶ
      if (jump) {
        const side = Math.abs(it.along) > .45 && Math.abs(it.along) > Math.abs(it.into);
        if (side) {
          const dir = it.along > 0 ? 'right' : 'left', to = hopTarget(holds, h, hang.s, dir);
          if (to) { startHop(to, dir); return true; }
          { const e = it.along > 0 ? 1 : -1, cn = cornerNext(holds, h, e); if (cn && (e > 0 ? h.len - hang.s : hang.s) <= CFG.hopSide[1]) { startCorner(cn, 'hop', e); return true; } }   // 角の先へ（12/09 試作）
          if (h.side === false) return true;   // この取っ手は横へ跳び出さない（先が奈落）
          const sg = Math.sign(it.along);
          stats.sideJumps++; I.Tt?.jump?.();
          release(h.t.x * sg * CFG.sideAlong + h.n.x * CFG.sideOut, CFG.sideUp, h.t.z * sg * CFG.sideAlong + h.n.z * CFG.sideOut, 'side');
          return true;
        }
        if (it.away > .45) {   // 後ろへ：壁を蹴って、向きを壁の反対へ
          if (cornerBack()) return true;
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
      if (NEXT) {   // 12/12：短く押す＝下の取っ手へ降りる（無ければ何もしない）／押し続ける（0.35 s）＝手を離す。ぶら下がる前から押していた分は、いちど離すまで数えない
        if (!crouch()) hang.crouchArm = true;
        if (down && hang.crouchArm) {
          if (hang.crouchT === 0) { const below = pickNext(holds, h, hang.s, 'down'); if (below && freeTo(below)) { stats.crouchSafe++; startHop(below, 'down'); return true; } if (cornerBack()) return true; }
          hang.crouchT += dt; if (hang.crouchT >= CFG.dropHold) { stats.drops++; release(h.n.x * .9, 0, h.n.z * .9, 'drop'); return true; }
        } else hang.crouchT = 0;
      } else if (down) {
        const below = hopTarget(holds, h, hang.s, 'down');
        if (below) { startHop(below, 'down'); return true; }
        if (cornerBack()) return true;
        stats.drops++; release(h.n.x * .9, 0, h.n.z * .9, 'drop'); return true;
      }
      // 12/27 上も自動：壁へ倒し続けると、ジャンプと同じ先へ（上の取っ手 → 登り切る → 出口へ寄る → 道の次）。行ける所が無ければ、そのままぶら下がる
      if (UP && !down && it.into > .5 && Math.abs(it.along) < it.into) { hang.climb = 0; hang.up = (hang.up || 0) + dt; if (hang.up >= CFG.upWait) { hang.up = 0; if (hopForward()) { stats.ups++; return true; } } }
      // 壁へ倒し続けて登り切る
      else if (it.into > .6 && Math.abs(it.along) < .5) { hang.climb += dt; if (hang.climb >= CFG.climbHold * (h.quick ? .4 : 1)) { const spot = mantleSpot(h, hang.s); if (spot) { mantle(spot); return true; } } }
      else hang.climb = hang.up = 0;
      // 横に伝う
      hang.moving = 0;
      if (Math.abs(it.along) > .25) {
        const v = (AUTO ? Math.max(CFG.autoSpeed, CFG.shimmy * (h.speed || 1)) : CFG.shimmy * (h.speed || 1)) * Math.max(-1, Math.min(1, it.along / .8)), next = hang.s + v * dt;
        let target = null;
        if (next > h.len - CFG.margin) target = continuation(holds, h, 1); else if (next < CFG.margin) target = continuation(holds, h, -1);
        // 端の先が角（12/09 試作）：端がつながっていれば伝ったまま回る。柱で切れていれば、倒し続けると跳び移る
        if (!target && h.corner && (next > h.len - CFG.margin || next < CFG.margin)) { const e = next < CFG.margin ? -1 : 1, cn = cornerNext(holds, h, e);
          if (cn) { hang.endT = (hang.endT || 0) + dt; if (cn.walk || hang.endT > CFG.cornerWait) { const at = place(cn.hold, cn.s); if (freeAt(at.x, at.y, at.z)) { const s1 = clampS(h, next), p1 = place(h, s1); hang.s = s1; c.pos.set(p1.x, p1.y, p1.z); startCorner(cn, cn.walk ? 'walk' : 'hop', e); return true; } } } }
        else hang.endT = 0;
        // 端で止まった先が登り切る所（12/10 夜、塔の登り。mantle が範囲の配列＋drop の取っ手だけ＝高欄の切れ目の脇）：その向きへ倒し続けると越える。
        //   スマホで出口（切れ目）の方へ親指を倒すと、端で止まったままぶら下がり続けた（審査：初層・三層。真上へ倒し直さないと越えられなかった）。
        //   角の先に取っ手がある端（入隅・親柱の側）は、今までどおり角を回る・跳び移る。
        if (!target && h.drop && Array.isArray(h.mantle) && (next > h.len - CFG.margin || next < CFG.margin) && Math.abs(clampS(h, next) - hang.s) < 1e-3 && !(h.corner && cornerNext(holds, h, next < CFG.margin ? -1 : 1)) && mantleSpot(h, hang.s)) {
          hang.endOver = (hang.endOver || 0) + dt; if (hang.endOver >= CFG.climbHold * (h.quick ? .4 : 1)) { mantle(mantleSpot(h, hang.s)); return true; }
        } else hang.endOver = 0;
        // 12/27 端に着いたら、倒し続けているだけで次の取っ手へ（ジャンプと同じ先・同じ跳び）。先が無ければ止まってぶら下がる（落ちない）。
        //   框（rise）の端は、真上の架木へ上がって続きを伝う。
        if (AUTO && !target && Math.abs(it.along) > .45 && Math.abs(it.along) > Math.abs(it.into) && (next > h.len - CFG.margin || next < CFG.margin)) {
          hang.autoT = (hang.autoT || 0) + dt;
          if (hang.autoT >= CFG.autoWait) { hang.autoT = 0; hang.s = clampS(h, next); const e = next < CFG.margin ? -1 : 1;
            if (hopSide(e)) { stats.autos++; return true; }
            const over = sideAbove(h, hang.s, e); if (over && freeTo(over)) { startHop(over, e > 0 ? 'right' : 'left'); quick(); stats.autos++; return true; } }
        } else hang.autoT = 0;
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
      const k = Math.min(1, hop.t / hop.dur), p = hop.over ? overPoint(hop.from, hop.to, hop.top, k) : hop.overDown != null ? overPoint(hop.from, hop.to, hop.overDown, k) : hop.via ? viaPoint(hop.from, hop.to, hop.via, k) : hop.lower ? lowerPoint(hop.from, hop.to, k) : hopPoint(hop.from, hop.to, k, hop.arc);
      if (NEXT && c.jumpBuf > 0 && !hop.over && !hop.lower) { hop.queued = true; stats.queued++; }   // 12/12：跳んでいる間に押したら、着いた瞬間に次へ（連打でぴょんぴょん）
      c.pos.set(p.x, p.y, p.z); c.vel.set(0, 0, 0); c.onGround = false; c.jumpBuf = 0; if (proto()) c.crouchPressed = false;
      if (k >= 1 && hop.over) { hop = null; c.pos.set(p.x, p.y, p.z); c.onGround = true; c.state = 'normal'; c.coyote = 0; c.h = 1.75; return true; }   // 越えて床に立つ
      if (k >= 1) { const turn = hop.turn, low = hop.lower || hop.noDown; begin(hop.target, hop.grab ? 'grab' : 'hop'); if (turn) hang.turn = turn; if (low) hang.noDown = true; }
      return true;
    }
    function step(dt) {
      if (!playing()) { if (hang || hop) skyLedgeHang.reset(); return false; }
      if (hop) return stepHop(dt);
      if (hang) {
        if (c.state !== 'normal') { hang = null; document.body.dataset.skyHang = ''; return false; }   // ほかの物（噛みつき・救済など）が体を動かした
        return stepHang(dt);
      }
      // 縁の上でしゃがむ → 真下の取っ手へ降りる（lower: true の取っ手だけ。12/09 試作）
      if (c.crouchPressed && c.onGround && holds.length && !taken()) { const g = findLower(holds, c.pos, c.vel);
        if (g) { const at = place(g.hold, g.s); if (freeAt(at.x, at.y, at.z)) { c.crouchPressed = false; startLower(g); return true; } } }
      if (!holds.length || busy()) return false;
      const hv = Math.hypot(c.vel.x, c.vel.z); if (hv > 1) lastFace = { x: c.vel.x / hv, z: c.vel.z / hv };
      const face = { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) };
      const g = findGrab(holds, c.pos, c.vel, dot(face.x, face.z, lastFace.x, lastFace.z) > -.2 ? face : lastFace, CFG, cool);
      if (!g) return false;
      // soft（12/09 塔の登り）：体を 1 コマで取っ手へ飛ばさず、短い手伸ばし（0.1〜0.28 s）でつなぐ
      const at = g.hold.soft && place(g.hold, g.s), far = at ? Math.hypot(at.x - c.pos.x, at.y - c.pos.y, at.z - c.pos.z) : 0;
      if (far > .12) { hop = { from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, to: at, target: g, t: 0, dur: Math.min(.28, .08 + .3 * far), n: g.hold.n, dir: 'reach', arc: 'reach', grab: true, hand: { ...pointAt(g.hold, g.s), y: g.hold.y } };
        c.vel.set(0, 0, 0); c.onGround = false; stats.softs = (stats.softs || 0) + 1; return true; }
      begin(g, 'grab'); return true;
    }
    // ゲームの体の処理の先頭（塔の筒より前）に入る
    const tunnel = root.skyTowerTunnel ||= {};
    const inner = tunnel.step;
    tunnel.step = (dt, input) => step(dt) || (inner ? inner(dt, input) : false);
    skyLedgeHang.step = step;
    // 検査用（bench/hang-next-browser.cjs）：取っ手 id の s の所にぶら下がる
    skyLedgeHang.grabAt = (id, s) => { const h = holds.find(q => q.id === id); if (!h) return false; hop = null; begin({ hold: h, s: clampS(h, s) }, 'grab'); return true; };
    // 新しいラン・ポーズからの再開でも、ぶら下がりは残さない
    const base = root.skyDash?.reset;
    if (base) root.skyDash.reset = (...a) => { skyLedgeHang.reset(); return base.apply(root.skyDash, a); };
  });
})(typeof window === 'object' ? window : globalThis);
