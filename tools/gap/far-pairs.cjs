// 広い隙間の決め技の「踏み切りの点 → 着く点」を洗い出して gap-far-pairs.js の表を書き換える（docs/GAP_FAR_2026-12-26.md）。
//   node tools/gap/far-pairs.cjs            1) 人が渡れる所を実ゲームの判定（flow-vault.js の lookGap。仕掛けの横取りも見る）で洗い出す → 2) 辺を足して開き直し、追手がほんとうにその辺を通れるかを道のりで見て、通れない組を落とす
const { open } = require('../temple/harness.cjs'), fs = require('node:fs'), path = require('node:path'), file = path.join(__dirname, '../../gap-far-pairs.js');
const Q = '&paraglider=0&campRush=0&fallSave=0&autoDodge=0&gapFar=1', write = (name, list) => { const s = fs.readFileSync(file, 'utf8'), out = '[' + list.map(p => '[' + p.join(',') + ']').join(', ') + ']'; fs.writeFileSync(file, s.replace(new RegExp('^  const ' + name + ' = .*;$', 'm'), () => '  const ' + name + ' = ' + out + ';')); };
(async () => {
  for (const [page_, name, port] of [['index.html', 'TOWN', 8861], ['temple.html', 'TEMPLE', 8863]]) {
    if (process.argv[2] && process.argv[2] !== page_) continue;
    const a = await open({ page: page_, port, difficulty: 'normal', query: Q });
    const found = await a.page.evaluate(() => {
      const F = skyFlowVault, I = __skyInternals, c = I.c, NV = __game.NAV, N = NV.nodes, out = []; I.Jt.length = 0; window.skyGapFar.linked = () => true;
      const near = (p, tol) => { let b = null, bd = tol; const i0 = Math.round(p.x - NV.x0), j0 = Math.round(p.z - NV.z0); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { if (i < 0 || j < 0 || i >= NV.ni || j >= NV.nj) continue; for (const id of NV.cols[i * NV.nj + j]) { const n = N[id], d = Math.hypot(n.x - p.x, n.z - p.z); if (Math.abs(n.y - p.y) < .12 && d < bd) { bd = d; b = n; } } } return b; };
      for (const n of N) for (let q = 0; q < 24; q++) {
        const h = q * Math.PI / 12, d = { x: Math.sin(h), z: Math.cos(h) }; let edge = false; for (let s = .3; s <= 1.7; s += .35) if (F.world.top(n.x + d.x * s, n.z + d.z * s, n.y - .35, n.y + .3) === null) { edge = true; break; } if (!edge) continue;
        c.pos.set(n.x, n.y + .001, n.z); c.onGround = true; c.state = 'normal'; c.h = 1.75; c.vel.set(d.x * 6, 0, d.z * 6); let p = F.lookGap(true); if (p.why === 'wait') p = p.plan; if (p.why || !p.wide) continue;
        const A = near(p.from, 1.2), B = near(p, 1); if (!A || !B || A === B) continue; const len = Math.hypot(A.x - B.x, A.z - B.z); if (len > 7.6 || B.y - A.y > 1.2) continue;
        out.push({ p: [A.x, A.y, A.z, B.x, B.y, B.z], from: [p.from.x, p.from.y, p.from.z], to: [p.x, p.y, p.z], len });
      }
      return out;
    }); await a.close();
    // 近い組をまとめる：どの跳びも、残した組のどれかの近く（踏み切り 1.2 m・着く点 1.5 m）にあるように、短い組から選ぶ
    const thin = list => { const keep = []; for (const o of [...list].sort((x, y) => x.len - y.len)) if (!keep.some(k => Math.abs(k.p[1] - o.from[1]) < .5 && Math.abs(k.p[4] - o.to[1]) < .5 && Math.hypot(k.p[0] - o.from[0], k.p[2] - o.from[2]) < 1.2 && Math.hypot(k.p[3] - o.to[0], k.p[5] - o.to[2]) < 1.5)) keep.push(o); return keep.map(o => o.p); };
    const uniq = [...new Map(found.map(o => [o.p.join(), o])).values()];
    // 追手が通れるか：全部の組を足して開き、辺の当たりの確かめ（zombie-routing.js の usableFor）と道のり
    const check = async list => { write(name, list); const b = await open({ page: page_, port: port + 1, difficulty: 'normal', query: Q }); const r = await b.page.evaluate(() => {
      const I = __skyInternals, NV = __game.NAV, N = NV.nodes, info = skyGapFar, f = new Float32Array(N.length), by = new Map(), id = (x, y, z) => { let m = -1, d = .5; N.forEach((n, i) => { const e = Math.hypot(n.x - x, 3 * (n.y - y), n.z - z); if (e < d) { d = e; m = i; } }); return m; };
      for (const p of info.live) { const A = id(p[0], p[1], p[2]), B = id(p[3], p[4], p[5]); if (!by.has(B)) by.set(B, []); by.get(B).push([A, p]); }
      const out = []; for (const [B, l] of by) { f.fill(Infinity); I.decoyField(B, f); for (const [A, p] of l) out.push({ p, z: Number.isFinite(f[A]) ? f[A] : 1e9, d: Math.hypot(p[0] - p[3], p[2] - p[5]) }); } return { out, added: info.added, skipped: info.skipped }; }); await b.close(); return r; };
    const all = await check(uniq.map(o => o.p)), ok = new Set(all.out.filter(o => o.z <= o.d * 2.2 + 11).map(o => o.p.join())), last = thin(uniq.filter(o => ok.has(o.p.join()))); let end = await check(last);
    for (let i = 0; i < 3 && end.out.some(o => o.z > o.d * 2.2 + 11); i++) end = await check(end.out.filter(o => o.z <= o.d * 2.2 + 11).map(o => o.p));   // まとめた後に遠くなった組も落とす
    console.log(page_, '人が渡れる跳び', found.length, '→ 点の組', uniq.length, '追手も通れる', ok.size, '→ まとめて', end.out.length, '足せた', end.added, '外れ', end.skipped, '道のりが長い', end.out.filter(o => o.z > o.d * 2.2 + 11).length);
    if (process.env.OUT) fs.writeFileSync(process.env.OUT + '-' + name + '.json', JSON.stringify({ found, all: all.out }));
  }
})().catch(e => { console.error(e); process.exit(1); });
