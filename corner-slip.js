// 走っていて物の角にかすったとき、止まらずに脇を抜ける（2026-12-28、docs/SNAG_PASS_2026-12-28.md）。
//   本人「人間が突っかかる箇所が多い」「オブジェクトとオブジェクトの間で詰まることが多い」。
//   * 前は 0.16 m までしか横へ逃がさず（index.html の D_）、それより深くかすると速さが 0 になっていた。
//   * ① 角：前が塞がれたとき、横へ SLIP まで・体が通って床が続く側があれば、走る速さのまま横へずれて抜ける。
//        前も横も塞がれて完全に止まる所（2 つの物の間の内側の角）だけは、逆の側へも CORNER まで探す。
//     ② 壁：斜めに当たった壁では、壁に沿う分の速さを走りの速さまで戻す（走りより速くはしない）。
//     ③ 低い物の自動の乗り越えは、カメラの正面ではなく走っている向きで探す（横・後ろへ逃げても同じ）。
//     ④ 1 m までの低い段：縁の守り（edge-assist.js）は 0.45 m より低い床を奈落と同じに見て止めるので、押している向きへ
//        倒し切ったまま 0.12 秒進めなければ降りる（そっと倒した歩きは縁で止まる）。足元の低い床に体が入るときだけ。1 m より深い所は今までどおり止まる。
//     ⑤ 内側の角でも、横 1.25 m までに 1.5 m までの低い物があれば、その前へ動いて越える（12/29、?cornerMap=0 で前）。
//     ⑥ 段の上で跳ぶ・段に着く：宙では 0.1 m の段でも壁と同じに当たって速さが 0 になっていた（階段を上りながら跳ぶと、押した約 1/3 で止まった）。
//        足のすぐ下（0.42 m まで）に床があるあいだは、その床から歩いて上がれる段（0.42 m まで）に引っかからない（12/29、hop。?stairHop=0 で前）。
//        床の上の決まりと同じなので、着ける所は増えない。先読みの jump-gun.js の lands も同じ式（rise）を使う。
//        1 コマで最大 0.42 m 持ち上がるので、目の高さだけは床の上の階段と同じ速さで付いていく。階段を走っていて跳んだコマの、目の遅れの戻りも同じ（sink。絵だけ）。
//     ⑦ 足踏み（12/30、?slipThrough=0 で前）：速さは 6 m/s のまま、同じ所で 1 歩も進まない所があった。角で横へ押し出した分を、次のコマの走りが先に横へ戻す・
//        縁や内側の角から逃がす動きが 1 コマごとに切れる・階段の横腹を壁と読む・下りの段を縁と読んで引き戻す、の 4 つ。押し出し終えたコマに奥への 1 歩も進め、始めたら抜けるまで続け、
//        横腹はいちばん高い段へ上がり（climb）、体の幅で見て段が続く側は縁と数えない（treads）。速さで「止まった」を数える道具では見えない。直したら node tools/stuck/tread.cjs（FLANK=1 で横腹）。
//   * 床の上の走りだけ（⑥ は宙）。滑り・壁走り・技・追手は前のまま。押していない・逆へ押している側へは動かさない。?cornerSlip=0 で前（⑥ は ?stairHop=0）。
(() => {
  const game = window.__skyInternals;
  if (!game) return;
  const on = !/[?&]cornerSlip=0(&|$)/.test(String(location.search || ''));
  const lowOn = !/[?&]cornerMap=0(&|$)/.test(String(location.search || '')), hopOn = !/[?&]stairHop=0(&|$)/.test(String(location.search || '')), through = !/[?&]slipThrough=0(&|$)/.test(String(location.search || ''));
  // SLIP（12/29 夜に 0.56 → 0.62）：縁に沿って走る人の体は、縁の外へ 0.26 m まで出る（edge-assist.js）。道の縁とぴったり同じ線に建つ家の角には 0.58 m かぶるので、0.56 では 2 cm 足りずに止まっていた。?cornerSlip=0.56 で前
  const { c } = game, SLIP = +(/[?&]cornerSlip=(\d*\.\d+)/.exec(String(location.search || ''))?.[1] || .62), CORNER = 1.25, LIP = SLIP > .6, STEP = .04, UP = .42, DOWN = .45, stats = { slips: 0, glides: 0, drops: 0, vaults: 0, steps: 0 };
  // 体が入るか：床の高さのまま、または 1 段（0.42 m まで）上がった所で。
  const fits = (x, z) => game.oe(x, c.pos.y + .03, z, c.r, c.h - .04) || game.oe(x, c.pos.y + UP + .01, z, c.r, c.h - .02);
  // 足の下に床が続くか（縁の外へは逃がさない）。
  function floor(x, z) {
    for (const b of game.near(x - .1, z - .1, x + .1, z + .1))
      if (!b.off && b.solid !== false && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY <= c.pos.y + UP + .02 && b.maxY >= c.pos.y - DOWN) return true;
    return false;
  }
  // その側は縁でなく下りの段か：体の幅で見て、0.18 m・0.36 m 先の床が 1 段（0.45 m まで）ずつしか下がらない。
  // 上の floor は体の真ん中だけを見るので、階段の端から半身を出して下りる人の足もとを「床が無い」と読み、縁から逃がすつもりで引き戻して震わせていた（寺の金堂の北の階段。12/30）
  function treads(x, z) {
    let y = c.pos.y;
    for (const a of [.18, .36]) {
      const px = c.pos.x + x * a, pz = c.pos.z + z * a, rx = x ? .05 : .3, rz = z ? .05 : .3; let top = -Infinity;
      for (const b of game.near(px - rx, pz - rz, px + rx, pz + rz)) if (!b.off && b.solid !== false && px + rx > b.minX && px - rx < b.maxX && pz + rz > b.minZ && pz - rz < b.maxZ && b.maxY <= c.pos.y + UP) top = Math.max(top, b.maxY);
      if (top < y - DOWN) return false; y = top;
    }
    return true;
  }
  // (nx,nz)＝塞がれた向き。横の向き (tx,tz) へ何 m ずれれば抜けるか。
  function room(nx, nz, tx, tz, most) {
    for (let o = .02; o <= most; o += STEP) {
      const x = c.pos.x + tx * o, z = c.pos.z + tz * o;
      if (!fits(x, z)) return 0;
      if (fits(x + nx * .12, z + nz * .12) && fits(x + nx * .4, z + nz * .4) && fits(x + nx * .7, z + nz * .7) &&
        floor(x, z) && floor(x + nx * .4, z + nz * .4) && floor(x + nx * .7, z + nz * .7)) return o;
    }
    return 0;
  }
  // 内側の角で、横へ most まで行けば低い物（1.5 m まで）の前に出るか。出るなら、その低い物を越えて抜けられる（12/29）。
  function low(nx, nz, tx, tz, most) {
    for (let o = 0; o <= most; o += STEP) {
      const x = c.pos.x + tx * o, z = c.pos.z + tz * o;
      if (!fits(x, z) || !floor(x, z)) return -1;
      const fx = x + nx * .5, fz = z + nz * .5; let top = -Infinity;
      for (const b of game.near(fx - c.r, fz - c.r, fx + c.r, fz + c.r))
        if (!b.off && b.solid !== false && b.maxX > fx - c.r && b.minX < fx + c.r && b.maxZ > fz - c.r && b.minZ < fz + c.r && b.minY < c.pos.y + 1.7 && b.maxY > c.pos.y + UP) top = Math.max(top, b.maxY);
      if (top > -Infinity && top <= c.pos.y + 1.5 && game.oe(fx, top + .03, fz, c.r, c.h - .04)) return o;
    }
    return -1;
  }
  // 壁技の帯の根もと（wall-kicks.js の foot）では、前の 0.56 m まで：根もとで壁へ倒して待つ人が、脇の入口へ吸い込まれて技が出なくなった（12/29 夜、2 つの直しを合わせて分かった）
  const atFoot = () => { const L = window.skyWallKicks?.list, p = c.pos; for (const k in L || {}) { const f = L[k].foot; if (f && p.x > f[0] && p.z > f[1] && p.x < f[2] && p.z < f[3] && p.y > f[4] && p.y < f[5]) return true; } return false; };
  // 階段の横腹：低い段が 2 つ以上足もとに並ぶと、本編の 1 歩（Dn）は段を 1 つずつ見るので、低い方の上が隣の段で塞がれているのを壁と読む（段の並び順しだい）。
  // すると room は「すぐ脇に通れる所がある」と見て 2 cm ずつ左右へ往復し、速さは出たまま進まなかった。いちばん高い段が 1 歩（UP）以内で、その上に体が入るなら、そこへ上がる（12/30）。
  // 旧市街だけの形：寺（canyon.html のエンジン）の Dn は、足もとのいちばん高い段を先に試すので、もともと起きない。
  function climb(axis, v, dt) {
    if (Math.abs(v) < .3) return false;
    const r = c.r, x = c.pos.x + (axis === 'x' ? v * dt : 0), z = c.pos.z + (axis === 'z' ? v * dt : 0); let top = -Infinity, n = 0;
    for (const b of game.near(x - r, z - r, x + r, z + r))
      if (!b.off && b.solid !== false && b.type !== 'rail' && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ && b.maxY > c.pos.y + .002 && b.maxY <= c.pos.y + UP) { n++; top = Math.max(top, b.maxY); }
    if (n < 2 || !game.oe(x, top + .001, z, r, c.h)) return false;
    c.pos.set(x, top + .001, z); return true;
  }
  let held = 0, turn = null;                                          // 逆の側へ抜けている途中（1 面だけの当たりに変わっても続ける）
  // 当たった後に呼ばれる。hit＝Dn の結果、(wx,wz)＝押している向き（長さ 1）、mag＝倒した量、pace＝走りの速さ。
  function resolve(hit, dt, wx, wz, mag, pace) {
    if (!on || !(dt > 0) || !(mag > 0) || !c.onGround || c.state !== 'normal' || c.vel.y > .01 || c.h < 1.2) return false;
    if (window.skyLandingRoll?.active || window.skyBite?.locked || window.skyLineMoves?.active) return false;
    const speed = Math.min(pace, Math.max(Math.hypot(c.vel.x, c.vel.z), pace * .6));
    if (through) for (const [axis, w] of [['x', wx], ['z', wz]]) if ((axis === 'x' ? hit.hitX : hit.hitZ) && climb(axis, w * speed, dt)) {
      if (axis === 'x') { hit.hitX = false; c.vel.x = w * speed; } else { hit.hitZ = false; c.vel.z = w * speed; }
      turn = null; held = 0; stats.steps++; if (!hit.hitX && !hit.hitZ) return true;
    }
    if (turn && ((turn.left -= dt) <= 0 || through && Math.hypot(c.pos.x - turn.at[0], c.pos.z - turn.at[1]) > .6)) turn = null;   // 離れた別の角まで、前の角の覚えを持ち越さない（12/30）
    const corner = hit.hitX && hit.hitZ, going = turn && wx * turn.x + wz * turn.z > .9 ? turn.axis : null, both = corner || !!going;
    const via = axis => corner || (through ? going === axis : both);   // 抜けている途中と見るのは、同じ面だけ（抜けた先の別の面から、元のくぼみへ戻さない。12/30）
    const foot = SLIP > .56 && atFoot(), slip = foot ? .56 : SLIP;
    let best = null;
    for (const axis of ['x', 'z']) {
      if (!(axis === 'x' ? hit.hitX : hit.hitZ)) continue;
      const wn = axis === 'x' ? wx : wz, wt = axis === 'x' ? wz : wx;
      if (Math.abs(wn) < .3) continue;
      const nx = axis === 'x' ? Math.sign(wn) : 0, nz = axis === 'z' ? Math.sign(wn) : 0;
      const both = via(axis);
      for (const side of [1, -1]) {
        const along = wt * side, tx = axis === 'z' ? side : 0, tz = axis === 'x' ? side : 0;
        // 縁の外へ寄せて倒している（外側に床が無い）：外へは行けないので、その分は「倒していない」と見る。道の縁に建つ家の角で、縁に押し付けたまま止まっていた（12/29 夜、docs/OPEN_WAYS_2026-12-29.md）
        const lip = LIP && !foot && !both && along < -.2 && along > -.75 && !floor(c.pos.x - tx * .36, c.pos.z - tz * .36) &&
          !(through && (axis === 'x' ? c.vel.z : c.vel.x) * wt > .3 * speed * Math.abs(wt) && treads(-tx, -tz));   // その側へ実際に下りて行っている
        if (along < (both ? -.8 : -.45) && !lip) continue;   // はっきり逆へ倒している側へは動かさない
        const most = both ? (along < -.6 ? .72 : CORNER) : along < -.2 && !lip ? .24 : slip;
        const o = room(nx, nz, tx, tz, most);
        if (o && (!best || o - along * .2 < best.cost)) best = { axis, side, o, along, lip, cost: o - along * .2 };
      }
    }
    if (best) {
      held = 0;
      const reach = speed * dt * (1 + Math.max(0, -best.along)), step = best.side * Math.min(best.o + .005, reach);   // 逆の側へは、押し戻される分も足す
      const vel = { x: c.vel.x, z: c.vel.z };
      game.moveBody(best.axis === 'z' ? step : 0, best.axis === 'x' ? step : 0);
      // 角を抜けたコマに、塞がれていた奥（z）への 1 歩も進める。本編の 1 歩は 横（x）→ 奥（z）の順なので、次のコマでは斜めの走りが先に横へ戻して同じ角に当たり直し、
      // 速さは 6 m/s のまま 1 歩も進まない所があった（12/30。1 階の北の戸口と階段の間など。?slipThrough=0 で前）
      if (through && best.axis === 'z' && best.o + .005 <= reach) game.moveBody(0, wz * speed * dt);
      c.vel.x = vel.x; c.vel.z = vel.z;
      if (best.axis === 'x') { hit.hitX = false; c.vel.x = wx * speed; } else { hit.hitZ = false; c.vel.z = wz * speed; }
      // 縁から逃がす時も、始めたら抜けるまで続ける（1 コマごとに効いたり切れたりして進めなかった）。ほぼまっすぐ内側の角へ走り込んで、片側だけの当たりでは届かない遠さ（slip より先）へ抜ける時も同じ：
      // 横の壁から離れた次のコマには「角」でなくなって戻され、同じ所で震えていた（12/30）
      if ((via(best.axis) || through && best.lip) && (best.along < -.2 || through && best.along < 0 && best.o > slip)) turn = { left: .28, x: wx, z: wz, axis: best.axis, at: [c.pos.x, c.pos.z] };
      stats.slips++;
      return true;
    }
    if (both && lowOn) {                                        // 角の脇に低い物：その前まで横へ動いて越える
      let go = null;
      for (const axis of ['x', 'z']) {
        const wn = axis === 'x' ? wx : wz, wt = axis === 'x' ? wz : wx;
        if (!(axis === 'x' ? hit.hitX : hit.hitZ) || Math.abs(wn) < .3 || !via(axis)) continue;
        const nx = axis === 'x' ? Math.sign(wn) : 0, nz = axis === 'z' ? Math.sign(wn) : 0;
        for (const side of [1, -1]) {
          const along = wt * side; if (along < -.8) continue;
          const o = low(nx, nz, axis === 'z' ? side : 0, axis === 'x' ? side : 0, along < -.6 ? .72 : CORNER);
          if (o >= 0 && (!go || o < go.o)) go = { axis, side, o, along, nx, nz };
        }
      }
      if (go) {
        if (go.o <= .02) { if (game.vaultToward(go.nx, go.nz)) { held = 0; stats.vaults++; return true; } }
        else {
          const step = go.side * Math.min(go.o + .005, speed * dt * (1 + Math.max(0, -go.along))), vel = { x: c.vel.x, z: c.vel.z };
          game.moveBody(go.axis === 'z' ? step : 0, go.axis === 'x' ? step : 0); c.vel.x = vel.x; c.vel.z = vel.z;
          if (go.along < (through ? 0 : -.2)) turn = { left: .28, x: wx, z: wz, axis: go.axis, at: [c.pos.x, c.pos.z] };
          stats.slips++; return true;
        }
      }
    }
    // 抜け道が無い：塞いでいる物のどちらかが低ければ、そちらへ真っすぐ乗り越える（斜めに見ると、隣の高い方に当たって出ない）。
    if ((held = Math.hypot(c.vel.x, c.vel.z) * (hit.hitX && hit.hitZ ? 0 : 1) < 1.5 ? held + dt : 0) > .08)
      for (const [nx, nz, h] of [[Math.sign(wx), 0, hit.hitX && Math.abs(wx)], [0, Math.sign(wz), hit.hitZ && Math.abs(wz)]].sort((p, q) => q[2] - p[2]))
        if (h > .25 && game.vaultToward(nx, nz)) { held = 0; stats.vaults++; return true; }
    if (hit.hitX !== hit.hitZ) {                            // 長い壁に斜め：沿う分を戻す
      const wt = hit.hitX ? wz : wx, now = hit.hitX ? c.vel.z : c.vel.x;
      const want = Math.sign(wt) * Math.min(1, Math.abs(wt) * 1.35) * speed;
      if (Math.abs(wt) > .3 && now * wt > 0 && Math.abs(want) > Math.abs(now)) {
        const extra = (want - now) * dt, x = c.pos.x + (hit.hitX ? 0 : extra), z = c.pos.z + (hit.hitX ? extra : 0);
        if (fits(x, z) && floor(x + (hit.hitX ? 0 : Math.sign(wt) * .3), z + (hit.hitX ? Math.sign(wt) * .3 : 0))) { game.moveBody(hit.hitX ? 0 : extra, hit.hitX ? extra : 0); stats.glides++; }
      }
    }
    return false;
  }
  // edge-assist.js が床の上の毎歩に聞く：今は低い段を床の続きと見てよいか。
  let still = 0, open = 0;
  function lower(x, z) {
    for (const a of [.45, .7, .95]) {
      const px = c.pos.x + x * a, pz = c.pos.z + z * a; let top = -Infinity;
      for (const b of game.near(px - .05, pz - .05, px + .05, pz + .05)) if (!b.off && b.solid !== false && px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && b.maxY <= c.pos.y + UP) top = Math.max(top, b.maxY);
      if (top < c.pos.y - 1.06) return false;               // 奈落・深い段が先に来る
      if (top < c.pos.y - DOWN + .01) { if (game.oe(px, top + .03, pz, c.r, c.h - .04) && game.oe(px, c.pos.y + .03, pz, c.r, c.h - .04)) return true; }
    }
    return false;
  }
  function stepOff(dt, x, z, mag, limit) {
    if (!on || !window.skyGapAuto?.on) { open = still = 0; return false; }   // 自動ジャンプを切にした人・練習場は、前のまま縁で止まる
    if ((open -= dt) > 0) return true;
    if (!c.onGround || c.state !== 'normal') { still = 0; return false; }
    still = mag > .5 && limit > game.U.sprintSpeed * .9 && c.vel.x * x + c.vel.z * z < 1.6 ? still + dt : 0;   // 押している向きへ進めていない（縁に沿って横・逆へ流される間も）
    if (still > .12 && lower(x, z)) { still = 0; open = .3; stats.drops++; return true; }
    return false;
  }
  // 宙の 1 歩で上がってよい段の高さ。足の下の床の高さ top・足の高さ y・この 1 歩の上下 dy から（床から測って UP まで。足が床から UP より離れたら 0）。
  const rise = (top, y, dy) => top > y - UP ? Math.max(0, Math.min(UP, top + UP - y - dy)) : 0;
  let from = null, sunk = 0, aimed = null;   // from＝この 1 歩の、段が無ければ着く高さ／aimed＝床の上の 1 つ前のコマで、目が向かっていた高さ
  function hop(dt) {
    settle();
    if (!hopOn || c.state !== 'normal' || window.skyAutoDodge?.flying) return 0;
    const { x, y, z } = c.pos, r = c.r; let top = -Infinity;
    for (const b of game.near(x - r, z - r, x + r, z + r))
      if (!b.off && b.solid !== false && b.maxY <= y + .002 && b.maxY > top && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ) top = b.maxY;
    const step = rise(top, y, c.vel.y * dt); if (step > 0) from = Math.max(y, y + c.vel.y * dt);
    return step;
  }
  // 段で持ち上がった分。床の上の階段では、目の高さは本編がなめらかに付ける（camY）が、宙ではそのまま跳ねるので、その分を引いておいて、床の上と同じ速さで戻す。
  function settle() { if (from === null) return; const up = c.pos.y - from; from = null; if (up > .02 && up <= UP + .05) sunk += up; }
  // 階段を走る間、目は行き先より遅れて付く（上りで 0.2 m ほど下・下りで上）。跳んだコマにその遅れが一度に出て、画面が 1 コマで 0.35 m 動いていたので、それも引き継いで戻す。
  // 床の上でも、1 コマに段を 2 つ上がる（縁石と床の段が並ぶ所）と、目の遅れが 0.6 m を超え、本編はそれを 1 コマで詰めて画面が 0.8 m 跳ねていた。0.59 m までの遅れは残して、いつもの速さで追い付かせる（12/30）。
  let stood = false;
  function sink(dt, to) {
    settle(); if (hopOn && aimed !== null && !c.onGround) { const lag = aimed - c.camY; if (Math.abs(lag) < .6) sunk += lag; }
    const now = Math.abs(sunk) < .002 ? 0 : sunk, walk = c.onGround && c.state === 'normal', lag = walk && stood ? to - now - c.camY : 0;
    sunk = now * Math.exp(-22 * dt); aimed = c.onGround ? to - now : null; stood = walk;
    return hopOn && Math.abs(lag) > .59 && Math.abs(lag) < 1.1 ? now + lag - Math.sign(lag) * .59 : now;
  }
  window.skyCornerSlip = { on, resolve, stepOff, stats, SLIP, hop, sink, rise: hopOn ? rise : null };
})();
