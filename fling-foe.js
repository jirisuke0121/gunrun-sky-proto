// 滑って飛ぶ通しに追手を絡ませる（2026-12-27、docs/TEMPLE_GIMMICKS_2026-12-26.md の 8 章。本人「3番4番やって欲しい」）。寺だけ。?flingFoe=0 で前（RULE）。
//   滑り板・滑滝へ向かって走ると、着く 1.4 秒ほど前に、遠くの追手 1 体が坂の途中へ降りてくる。滑れば、足をすくって飛ばし（roof-bowl.js）、そのまま飛び出す。走って下りれば、ふつうに噛まれる。
//   ・数は増やさない（camp-rush.js の dropAt：上限がいっぱいなら、遠い追手を引き上げて落とし直す）。・同じ坂は 40 秒に 1 回、別の坂でも 5 秒あける。
//   ・出る割合：イージー .3・ノーマル .6・ハード以上 1。開始 8 秒までと、最後の 3 秒は出さない。
(root => {
  const q = new URLSearchParams(root.location?.search || ''), on = q.get('flingFoe') !== '0' && !/[?&](replay|ownerReplay)=/.test(root.location?.search || '');
  const RULE = Object.freeze({ eta: 1.4, min: .75, near: 20, level: 6, face: .75, cool: 40, gap: 5, from: 8, along: .6, wait: .5, chance: Object.freeze({ easy: .3, normal: .6 }) });
  let list = null, lastT = -1, at = -1e9; const stats = { seen: 0, posted: 0, skipped: 0, log: [] };
  // 先の切れた坂（slideSlope.lip）を 1 本ずつに。top＝上の端、spot＝降りてくる点（坂の along の所の経路の点）
  function slopes(g) {
    const by = new Map();
    for (const b of g.solids) { const s = b.slideSlope; if (!s?.lip) continue; const k = s.lip.at.join(), x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2, d = (s.lip.at[0] - x) * s.dx + (s.lip.at[1] - z) * s.dz, o = by.get(k) || { s, len: 0, y: 0 }; if (d > o.len) { o.len = d; o.y = b.maxY; } by.set(k, o); }
    const out = [];
    for (const [id, o] of by) { const p = f => ({ x: o.s.lip.at[0] - o.s.dx * o.len * (1 - f), y: o.y - o.len * o.s.grade * f, z: o.s.lip.at[1] - o.s.dz * o.len * (1 - f) }), t = p(RULE.along); let n = null, bd = 1.3;
      for (const v of g.NAV.nodes) { const d = Math.hypot(v.x - t.x, v.z - t.z); if (Math.abs(v.y - t.y) < .9 && d < bd) { bd = d; n = v; } }
      if (n) out.push({ id, top: p(0), dx: o.s.dx, dz: o.s.dz, node: n, last: -1e9, due: null }); }
    return out;
  }
  function step() {
    const g = root.__game, z = g?.GAME, c = g?.P; if (!on || !z || z.over || g.mode !== 'play' || !root.skyChallenge?.profile?.() || root.skyGuidedMode || root.skyPracticeMode || !g.NAV?.nodes?.length) return;
    list ||= slopes(g); const t = z.t; if (t < lastT) { at = -1e9; for (const L of list) { L.last = -1e9; L.due = null; } stats.seen = stats.posted = stats.skipped = 0; stats.log.length = 0; } lastT = t;
    if (t < RULE.from || t > (g.RUN_LEN || 120) - 3 || root.skyZombieSearch?.suppressSpawns?.()) return;
    const v = Math.hypot(c.vel.x, c.vel.z), swinging = c.state === 'swing'; if (v < 3 && !swinging) return;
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
  root.skyFlingFoe = { RULE, on, step, stats, get slopes() { return list; } };
})(typeof window !== 'undefined' ? window : globalThis);
