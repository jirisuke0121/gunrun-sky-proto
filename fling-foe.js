// 滑って飛ぶ通しに追手を絡ませる（2026-12-27、docs/TEMPLE_GIMMICKS_2026-12-26.md の 8 章。本人「3番4番やって欲しい」）。寺だけ。?flingFoe=0 で前（RULE）。
//   滑り板・滑滝へ向かって走ると、着く 1.4 秒ほど前に、遠くの追手 1 体が坂の途中へ降りてくる。滑れば、足をすくって飛ばし（roof-bowl.js）、そのまま飛び出す。走って下りれば、ふつうに噛まれる。
//   着く屋根にも 1 体（lands）：鳥居の棒をつかむ・滑り板を滑るころに、着く先の少し奥へ降りてくる。着いた後に、正面から来る（かわす・脇を抜ける）。イージーは出さない・ノーマルは 2 回に 1 回。
//   坂に立ち止まって撃つ人（stand）：6 秒たったら、3.5 秒ごとに 1 体が同じ坂へ降りてくる（塔の滑り板の先は、来る道が 1 本で、16 回に 1 回 2 分持った）。
//   ・数は増やさない（camp-rush.js の dropAt：上限がいっぱいなら、遠い追手を引き上げて落とし直す）。・同じ坂は 40 秒に 1 回、別の坂でも 5 秒あける。
//   ・出る割合：イージー .3・ノーマル .6・ハード以上 1。開始 8 秒までと、最後の 3 秒は出さない。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), on = q.get('flingFoe') !== '0' && !/[?&](replay|ownerReplay)=/.test(root.location?.search || '');
  const RULE = Object.freeze({ eta: 1.4, min: .75, near: 20, level: 6, face: .75, cool: 40, gap: 5, stand: 6, again: 3.5, from: 8, along: .6, wait: .5, chance: Object.freeze({ easy: .3, normal: .6 }), landChance: Object.freeze({ easy: 0, normal: .5 }),
    // when：人がいる範囲（設計の座標 [東0, 東1, 北0, 北1, 高さ]）、at：降りてくる点
    lands: Object.freeze([{ id: 'kodo', when: [52, 60, 53.5, 58.5, 4.6], at: [41.5, 53, 8.4] }, { id: 'kairo', when: [8, 12.5, 12, 16.5, 3], at: [23.5, 17, 4.9] }]) });
  let list = null, lands = null, still = null, lastT = -1, at = -1e9; const stats = { seen: 0, posted: 0, skipped: 0, lands: 0, stands: 0, log: [] };
  // 先の切れた坂（slideSlope.lip）を 1 本ずつに。top＝上の端、spot＝降りてくる点（坂の along の所の経路の点）
  function slopes(g) {
    const by = new Map();
    for (const b of g.solids) { const s = b.slideSlope; if (!s?.lip) continue; const k = s.lip.at.join(), x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, d = (s.lip.at[0] - x) * s.dx + (s.lip.at[1] - z) * s.dz, o = by.get(k) || { s, len: 0, y: 0 }; if (d > o.len) { o.len = d; o.y = b.maxY; } by.set(k, o); }
    const out = [];
    for (const [id, o] of by) { const p = f => ({ x: o.s.lip.at[0] - o.s.dx * o.len * (1 - f), y: o.y - o.len * o.s.grade * f, z: o.s.lip.at[1] - o.s.dz * o.len * (1 - f) }), t = p(RULE.along); let n = null, bd = 1.3;
      for (const v of g.NAV.nodes) { const d = Math.hypot(v.x - t.x, v.z - t.z); if (Math.abs(v.y - t.y) < .9 && d < bd) { bd = d; n = v; } }
      if (n) out.push({ id, len: o.len, grade: o.s.grade, top: p(0), dx: o.s.dx, dz: o.s.dz, node: n, last: -1e9, due: null }); }
    return out;
  }
  function places(g) {
    const T = root.SKY_TEMPLE, o = T?.MAP?.origin; if (!o || !root.skySwingCourse?.bars?.some(b => b.id === 'hata-sao')) return [];
    return RULE.lands.map(q => { const [x, y, z] = T.at(...q.at); let n = null, bd = 2; for (const v of g.NAV.nodes) { const d = Math.hypot(v.x - x, v.z - z) + Math.abs(v.y - y); if (d < bd) { bd = d; n = v; } } return n && { ...q, o, node: n, last: -1e9, due: null }; }).filter(Boolean);
  }
  function step() {
    const g = root.__game, z = g?.GAME, c = g?.P; if (!on || !z || z.over || g.mode !== 'play' || !root.skyChallenge?.profile?.() || root.skyGuidedMode || root.skyPracticeMode || !g.NAV?.nodes?.length) return;
    list ||= slopes(g); lands ||= places(g); const t = z.t; if (t < lastT) { at = -1e9; for (const L of [...list, ...lands]) { L.last = -1e9; L.due = null; } stats.seen = stats.posted = stats.skipped = stats.lands = stats.stands = 0; still = null; stats.log.length = 0; } lastT = t;
    if (t < RULE.from || t > (g.RUN_LEN || 120) - 3 || root.skyZombieSearch?.suppressSpawns?.()) return;
    for (const L of lands) { if (L.id === 'kodo' && root.skyChasePack?.on) continue; const [e0, e1, n0, n1, h] = L.when, e = c.pos.x + L.o.e, n = L.o.n - c.pos.z;
      if (!L.due) { if (t - L.last < RULE.cool || e < e0 || e > e1 || n < n0 || n > n1 || c.pos.y < h || !(c.state === 'swing' || root.skySlopeSlide?.lip)) continue; L.last = t; if (Math.random() >= (RULE.landChance[root.skyChallenge.id] ?? 1)) continue; L.due = t + RULE.wait; }
      if (root.skyCampRush?.dropAt?.(g, [{ n: L.node }])) { stats.lands++; L.due = null; if (stats.log.length < 24) stats.log.push([+t.toFixed(1), L.id]); } else if (t > L.due) L.due = null; }
    const v = Math.hypot(c.vel.x, c.vel.z), swinging = c.state === 'swing', here = c.onGround && list.find(L => { const x = c.pos.x - L.top.x, z = c.pos.z - L.top.z, a = x * L.dx + z * L.dz; return a > -.5 && a < L.len + .5 && Math.abs(x * L.dz - z * L.dx) < 1.6 && Math.abs(c.pos.y - (L.top.y - a * L.grade)) < 1; });
    if (here) { if (still?.L !== here) still = { L: here, at: t + RULE.stand }; if (t >= still.at && root.skyCampRush?.dropAt?.(g, [{ n: here.node }])) { still.at = t + RULE.again; stats.stands++; } } else still = null;
    if (v < 3 && !swinging) return;
    for (const L of list) {
      const dx = L.node.x - c.pos.x, dz = L.node.z - c.pos.z, d = Math.hypot(dx, dz);
      if (!L.due) {
        if (swinging || t - L.last < RULE.cool || t - at < RULE.gap || d > RULE.near || Math.abs(L.top.y - c.pos.y) > RULE.level) continue;
        const tx = L.top.x - c.pos.x, tz = L.top.z - c.pos.z, h = Math.hypot(tx, tz) || 1, eta = (h + Math.hypot(L.node.x - L.top.x, L.node.z - L.top.z)) / Math.max(5.5, v);
        // 坂の上の端へ向かっていて、坂の上手側にいる（下や横から近づく人には出さない）
        if (eta > RULE.eta || eta < RULE.min || (c.vel.x * tx + c.vel.z * tz) / (v * h) < RULE.face || tx * L.dx + tz * L.dz < -.5) continue;
        L.last = t; stats.seen++; const want = RULE.chance[root.skyChallenge.id] ?? 1;
        if (Math.random() >= want || g.zombies.some(e => !e.dead && !e.remove && Math.hypot(e.pos.x - L.node.x, e.pos.z - L.node.z) < 4 && Math.abs(e.pos.y - L.node.y) < 2)) { stats.skipped++; continue; }
        L.due = t + RULE.wait;
      }
      const done = root.skyCampRush?.dropAt?.(g, [{ n: L.node }]) || 0;
      if (done) { stats.posted++; at = t; L.due = null; if (stats.log.length < 24) stats.log.push([+t.toFixed(1), +L.node.x.toFixed(0), +L.node.z.toFixed(0), +d.toFixed(1)]); root.__skyInternals?.Tt?.groan?.(.85, 0, false); }
      else if (t > L.due) { L.due = null; stats.skipped++; }
    }
  }
  root.skyFlingFoe = { RULE, on, step, stats, get slopes() { return list; }, get places() { return lands; } };
})(typeof window !== 'undefined' ? window : globalThis);
