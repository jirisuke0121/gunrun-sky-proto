// 屋根から滑って追手をなぎ倒す（12/22、docs/ROOF_SLIDE_2026-12-22.md の 1 章）。既定。?roofs=0・?roofBowl=0 で前（RULE）。
// 屋根の町（roof-town.js）の斜面を自分でスライディングして、勢いが乗っている間だけ：前の追手に触れると、ボウリングのピンのように足をすくって飛ばし、
// 飛んだ先の追手も巻き込んで倒す。平地のスライディング・走り・立っているだけでは出ない（平地は今までどおり「すり抜け」）。
// ・ダメージは無い（点にならない）。倒れている間（2.6 s）だけ追って来ない。大物は 0.6 s のけぞるだけで飛ばない。
// ・1 回の滑りで同じ追手は 1 回だけ。勢いは減らない（滑りの速さ・距離は変えない）。
(() => {
  const q = new URLSearchParams(location.search); if (q.get('roofBowl') === '0' || (!window.SKY_TEMPLE_MAP && (q.get('roofs') === '0' || !window.SKY_ROOF_TOWN?.on))) return;   // 12/27 寺でも：先の切れた坂（滑り板・滑滝）だけ
  const CFG = Object.freeze({ speed: 4.9, after: .7, reach: 1.45, up: 1.5, cone: .1, push: 8.5, lift: 3.4, stun: 2.6, chain: 1.7, chainPush: 5, chainStun: 2.1, bossStun: .6 });
  let I = null, ride = null, last = null; const total = { rides: 0, hits: 0, chained: 0, best: 0 };
  const big = z => z.boss || z.stalker;
  function knock(z, ux, uz, push, lift, stun, type) {
    const now = I.z.t; z.atkT = 0; z.act = null; z.lastHitT = now; z.stun = Math.max(z.stun || 0, big(z) ? CFG.bossStun : stun);
    if (!big(z)) { z.vel.x = ux * push; z.vel.z = uz * push; z.vel.y = Math.max(z.vel.y || 0, lift); }
    window.skyDodgeShow?.react?.(z, big(z) ? 'reel' : type, big(z) ? .8 : stun, { x: ux, z: uz });
  }
  // slope-slide.js の先頭から毎歩呼ばれる。onSlope＝斜面を滑っている。
  function step(onSlope) {
    if (!(I ||= window.__skyInternals)) return; const c = I.c, t = I.z.t;
    if (I.modeRef() !== 'play' || I.z.over || (ride && t < ride.t - .5)) { ride = null; return; }
    const v = Math.hypot(c.vel.x, c.vel.z);
    if (onSlope && c.state === 'slide' && roof(c)) { if (!ride || t - ride.t > .25) { if (ride) finish(); ride = { t, hit: new Set(), n: 0 }; total.rides++; } ride.t = t; }
    if (!ride) return;
    // 軒から飛び出した後も、少しの間（0.7 s）は勢いのまま当たる。滑り終えて走り出したら終わり。
    if (t - ride.t > CFG.after || !['slide', 'normal'].includes(c.state) || (c.state === 'normal' && c.onGround && t - ride.t > .12)) { finish(); return; }
    if (v < CFG.speed) return;
    const ux = c.vel.x / v, uz = c.vel.z / v; let n = 0;
    for (const z of I.Jt) { if (z.dead || z.remove || z.fall || ride.hit.has(z)) continue; const dx = z.pos.x - c.pos.x, dz = z.pos.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d > CFG.reach || Math.abs(z.pos.y - c.pos.y) > CFG.up || (d > .2 && (dx * ux + dz * uz) / d < CFG.cone)) continue;
      const side = dx * uz - dz * ux > 0 ? 1 : -1, a = .28 * side, x = ux * Math.cos(a) + uz * Math.sin(a), y = uz * Math.cos(a) - ux * Math.sin(a); // 左右へ少し割れて飛ぶ＝道が開く
      ride.hit.add(z); knock(z, x, y, CFG.push, CFG.lift, CFG.stun, 'kickUp'); n++; total.hits++;
      for (const o of I.Jt) { if (o === z || o.dead || o.remove || o.fall || ride.hit.has(o)) continue; const ox = o.pos.x - z.pos.x, oz = o.pos.z - z.pos.z, e = Math.hypot(ox, oz);
        if (e > CFG.chain || Math.abs(o.pos.y - z.pos.y) > 1.2 || (e > .3 && (ox * ux + oz * uz) / e < -.2)) continue; const k = e > .1 ? [ox / e, oz / e] : [x, y], l = Math.hypot(k[0] + x, k[1] + y) || 1;
        ride.hit.add(o); knock(o, (k[0] + x) / l, (k[1] + y) / l, CFG.chainPush, 1.6, CFG.chainStun, 'down'); n++; total.chained++; } }
    if (n) { ride.n += n; I.Tt?.kick?.(); I.Tt?.land?.(9); c.shake = Math.max(c.shake || 0, Math.min(.34, .14 + .07 * n)); const st = window.__game?.stats; if (st) st.roofBowls = (st.roofBowls || 0) + n; }
  }
  function finish() { total.best = Math.max(total.best, ride.n); last = { n: ride.n, t: ride.t }; ride = null; }
  function roof(c) { for (const b of I.near(c.pos.x - .1, c.pos.z - .1, c.pos.x + .1, c.pos.z + .1)) if ((b.roofTown || b.slideSlope?.lip) && Math.abs(b.maxY - c.pos.y) < .5) return true; return false; }
  window.skyRoofBowl = { CFG, step, total, get last() { return last; }, get riding() { return !!ride; } };
})();
