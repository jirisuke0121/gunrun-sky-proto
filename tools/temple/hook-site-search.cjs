// 暁鐘の寺：フックを置く場所を探す。地面から高台へ戻る手段（石段・はしご・石柱・樽・今あるフック）が無い地面の点を数え、
// それを一番多く覆う（22 m 以内で、目から見通せる）フック点を、立てる高い面の 1.4 m 上の格子から順に選ぶ。
//   node tools/temple/hook-site-search.cjs [--e=-24,16] [--n=2,62] [--pick=2] [--minw=2.5（着地する面の短い辺の下限）] [--eval=E,N,H;E,N,H（決めた点の覆いだけ数える）]
const { open } = require('./harness.cjs');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
(async () => {
  const E = (arg('e') || '-24,16').split(',').map(Number), Nn = (arg('n') || '2,62').split(',').map(Number), PICK = +(arg('pick') || 2), MINW = +(arg('minw') || 0), EVAL = (arg('eval') || '').split(';').filter(Boolean).map(t => t.split(',').map(Number));
  const { page, close } = await open({ query: '&tv=nowesthooks' });
  const out = await page.evaluate(([E, Nn, PICK, MINW, EVAL]) => {
    const g = __game, s = __skyInternals, T = SKY_TEMPLE, M = T.MAP, O = M.origin, des = (x, z) => [x + O.e, O.n - z];
    const clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.ceil(d / 0.25);
      for (let i = 2; i < k - 2; i++) { const t = i / k; if (!s.oe(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 0.05, 0.05)) return false; } return true; };
    const aim = (p, h) => { const e = [p.x, p.y + 1.6, p.z], d = Math.hypot(h[0] - e[0], h[1] - e[1], h[2] - e[2]); return d <= 21.5 && d >= 2.5 && clear(e, h); };
    // 地面の点（0.5 m 未満の高さ、範囲内）を 2 m 四方に 1 点
    const cell = new Map(); for (const n of g.NAV.nodes) { const [e, nn] = des(n.x, n.z); if (n.y < -0.4 || n.y > 0.6 || e < E[0] || e > E[1] || nn < Nn[0] || nn > Nn[1]) continue; const k = Math.floor(e / 2) + ',' + Math.floor(nn / 2); if (!cell.has(k)) cell.set(k, n); }
    const ground = [...cell.values()];
    const hooks = M.hooks.map(h => T.at(...h.at));
    const ways = []; for (const st of M.solids) if (st.stair && !st.gable && st.h1 < 0.6) ways.push(T.at((st.e0 + st.e1) / 2, (st.n0 + st.n1) / 2, 0));
    for (const L of M.ladders) ways.push(T.at(L.at ? L.at[0] : L.e, L.at ? L.at[1] : L.n, 0));
    // 石柱の跳び継ぎ（いちばん低い 1.5〜1.9 m の柱）と、中庭の樽も登り口に数える（12/06：数え漏れていた）
    for (const st of M.solids) if (/pillar/.test(st.id) && st.h1 > 1.3 && st.h1 < 2.0 && st.type !== 'mono') ways.push(T.at((st.e0 + st.e1) / 2, (st.n0 + st.n1) / 2, 0));
    for (const b of M.barrels || []) { const e = b.at ? b.at[0] : b.e, n = b.at ? b.at[1] : b.n; if (e != null) ways.push(T.at(e, n, 0)); }
    const covered = p => hooks.some(h => aim(p, h)) || ways.some(w => Math.hypot(w[0] - p.x, w[2] - p.z) < 10);
    const dead = ground.filter(p => !covered(p));
    // 候補：立てる面（slab/beam、3.3〜8 m）の上、1 m 格子、面の 1.4 m 上
    const cands = []; for (const b of M.solids) { if (b.hidden || b.type === 'mono' || Math.min(b.e1 - b.e0, b.n1 - b.n0) < MINW || b.h1 < 3.3 || b.h1 > 8 || b.e1 < E[0] || b.e0 > E[1] || b.n1 < Nn[0] || b.n0 > Nn[1]) continue;
      for (let e = Math.ceil(b.e0) + 0.5; e < b.e1; e += 1) for (let n = Math.ceil(b.n0) + 0.5; n < b.n1; n += 1) { if (M.solids.some(o => o !== b && o.h1 > b.h1 + 0.02 && o.h0 < b.h1 + 1.8 && e > o.e0 && e < o.e1 && n > o.n0 && n < o.n1)) continue;
        const a = T.at(e, n, b.h1 + 1.4); if (!s.oe(a[0], a[1] - 1.3, a[2], 0.3, 1.6)) continue; cands.push({ e, n, h: +(b.h1 + 1.4).toFixed(2), on: b.id.split('#')[0], a }); } }
    const cov = cands.map(c => dead.map((p, i) => aim(p, c.a) ? i : -1).filter(i => i >= 0));
    const picks = [], taken = new Set();
    for (let k = 0; k < PICK; k++) { let best = -1, bn = 0; cov.forEach((l, i) => { const n = l.filter(j => !taken.has(j)).length; if (n > bn) { bn = n; best = i; } }); if (best < 0) break;
      cov[best].forEach(j => taken.add(j)); picks.push({ ...cands[best], a: undefined, newly: bn, total: taken.size }); }
    // 上位の候補（単独の覆い）
    const top = cands.map((c, i) => ({ e: c.e, n: c.n, h: c.h, on: c.on, cover: cov[i].length })).sort((a, b) => b.cover - a.cover).slice(0, 12);
    if (EVAL.length) { const got = new Set(); const each = EVAL.map(([e, n, h]) => { const a = T.at(e, n, h); let k = 0; dead.forEach((p, i) => { if (aim(p, a)) { k++; got.add(i); } }); return k; }); picks.length = 0; picks.push({ eval: EVAL, each, total: got.size }); taken.clear(); got.forEach(i => taken.add(i)); }
    const left = dead.filter((p, i) => !taken.has(i)).map(p => des(p.x, p.z).map(v => Math.round(v)));
    return { ground: ground.length, dead: dead.length, deadPts: dead.map(p => des(p.x, p.z).map(v => Math.round(v))), picks, top, left };
  }, [E, Nn, PICK, MINW, EVAL]);
  console.log(`地面 ${out.ground} 点のうち、戻る手段が無い ${out.dead} 点`); console.log('無い点', JSON.stringify(out.deadPts));
  console.log('選んだフック点', JSON.stringify(out.picks)); console.log('単独で多く覆う候補', JSON.stringify(out.top)); console.log('残り', JSON.stringify(out.left));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
