// 追手を経路の点に置き、立ったままの走者の所へ来るかを数える（12/25、docs/OLD_CHECKS_2026-12-24.md の 1-7）。行ったり来たりして出られない所を見つける。
// 閉じた部屋の中の点（人が入るまで扉が開かない）は、いつも出られない。前の版（ROOT=）と同じ乱数で比べて、増えていないかを見る。
// 屋根・足場を足した、追手の道探し（zombie-routing.js・zombie-footing.js・zombie-gaps.js）を直したら回す。
//   node tools/zombie-stuck.cjs roofs            屋根（roofTown の箱）の上の点ぜんぶ × 走者 3 か所（約 6 分）
//   node tools/zombie-stuck.cjs all 300          町ぜんたいから 300 点 × 走者 1 か所（約 5 分）
//   node tools/zombie-stuck.cjs at -19,7.65,4 30 その点から、走者 30 か所
//   node tools/zombie-stuck.cjs pair 260 /tmp/before [0/3]   前の版の網から選んだ「置き場所と走者の組」を、両方の版で走らせて比べる（12/29。足場を足すと点の番号がずれ、all は前後で違う場所を選ぶ＝数だけ比べると増えて見える）。0/3＝3 つに分けた 1 つめ
//   ROOT=<前の版のフォルダ>・SEED=・SEC=（待つ秒。既定 25）・Q='&roofs=0'・PAGE=temple.html・TRACE=1（出られなかった最初の 1 体の足どり）
const path = require('node:path'), ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..')), { open } = require(path.join(ROOT, 'tools/temple/harness.cjs'));
// starts：[x, y, z] か、'roofs'・数。stay＝置いた点から 6 m 以上離れなかった（＝そこから出られていない）。
const RUN = ({ starts, K, SEC, seed: s0, trace, pairs, make }) => { const g = __game, I = __skyInternals, c = I.c, r = g.debug.renderer, N = g.NAV.nodes, E = g.NAV.E; r.render = () => {}; r.clear = () => {}; g.GAME.spawnT = g.GAME.surgeT = 1e9;
  let seed = s0; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), pick = a => a[Math.floor(rnd() * a.length)];
  const roofOf = n => I.near(n.x - .05, n.z - .05, n.x + .05, n.z + .05).filter(b => !b.off && n.x >= b.minX && n.x <= b.maxX && n.z >= b.minZ && n.z <= b.maxZ && Math.abs(b.maxY - n.y) < .12).map(b => b.roofTown).find(Boolean);
  const free = N.filter((n, i) => skyRescue.interior[i] && I.oe(n.x, n.y + .05, n.z, .3, 1.75)), mine = free.filter(n => n.y < 9 && Math.abs(n.x) < 45);   // 走者は、人がふだんいる高さと範囲に立たせる
  if (make) return Array.from({ length: make }, () => { const a = pick(free), b = pick(mine); return [a.x, a.y, a.z, b.x, b.y, b.z].map(v => +v.toFixed(2)); });
  const snap = (x, y, z) => { let best = null, d0 = 1.3; for (const n of N) { const dy = Math.abs(n.y - y), d = Math.hypot(n.x - x, n.z - z) + dy * 1.2; if (dy < .8 && d < d0) { d0 = d; best = n; } } return best; };
  const list = pairs ? pairs.map((p, i) => ({ n: snap(p[0], p[1], p[2]), to: snap(p[3], p[4], p[5]), id: String(i) })).filter(q => q.n && q.to) : starts === 'roofs' ? N.map(n => ({ n, id: roofOf(n) })).filter(q => q.id) : typeof starts === 'number' ? Array.from({ length: starts }, () => ({ n: pick(free), id: '町' })) : starts.map(([x, y, z]) => ({ n: { x, y, z }, id: [x, y, z].join(' ') }));
  while (g.zombies.length > 1) { const z = g.zombies.pop(); I.ue.remove(z.m.root); } const e = g.zombies[0], out = {}, log = []; const q = k => { const n = N[k]; return n ? `${k}(${n.x}, ${n.y.toFixed(1)}, ${n.z})` : k; };
  // 12/29 町の外へ落ちて消えた追手は一覧から外れ、その後の全部の回で動かない（260 体中 218 体が「出られない」と出た）→ 消えていたら入れ直す
  for (const s of list) for (let k = 0; k < K; k++) { const n = s.to || pick(mine); if (!g.zombies.includes(e)) { g.zombies.push(e); if (!e.m.root.parent) I.ue.add(e.m.root); } while (g.zombies.length > 1) { const z = g.zombies.find(z => z !== e); g.zombies.splice(g.zombies.indexOf(z), 1); I.ue.remove(z.m.root); } g.GAME.over = false; g.GAME.t = 20; c.state = 'normal'; c.ledge = null; c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.onGround = true; c.invuln = 1e9; c.lastGround.copy(c.pos);
    Object.assign(e, { dead: false, remove: false, hp: 1e6, act: null, fall: null, rise: null, node: -1, edge: -1, navT: 0, stun: 0, guard: null, spawnT: 0, sideT: 0, stuckT: 0, guardT: 0, blocked: false, bash: 0, atkT: 0 }); e.pos.set(s.n.x, s.n.y + .02, s.n.z); e.vel.set(0, 0, 0);
    let at = null, far = 0; const steps = [];
    for (let i = 0; i < SEC * 60; i++) { if (i % 900 === 0) g.GAME.t = 20; g.advance(1 / 60); c.pos.set(n.x, n.y + .02, n.z); c.vel.set(0, 0, 0); c.life = 9999; if (e.dead || e.remove) { at = -1; break; }
      far = Math.max(far, Math.hypot(e.pos.x - s.n.x, e.pos.y - s.n.y, e.pos.z - s.n.z)); if (Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < 1.8 && Math.abs(e.pos.y - c.pos.y) < 1.6) { at = i / 60; break; }
      if (trace && !log.length && i % 12 === 0 && i < 900) { const d = E[e.edge]; steps.push(`${(i / 60).toFixed(1)}s (${e.pos.toArray().map(v => v.toFixed(2)).join(', ')}) 点 ${e.node} 辺 ${d ? q(d.from) + ' → ' + q(d.to) + ' 種類 ' + d.kind : 'なし'}${e.blocked ? ' 当たり' : ''}${e.guardT > 0 ? ' 縁' : ''}${e.act ? ' ' + e.act.kind : ''}`); } }
    const o = out[s.id] ||= { n: 0, late: 0, stay: 0, sec: [], eg: [] }; o.n++; if (at === null) { o.late++; if (far < 6) { o.stay++; if (o.eg.length < 4) o.eg.push(`(${s.n.x}, ${s.n.y.toFixed(1)}, ${s.n.z}) 走者 (${n.x}, ${n.y.toFixed(1)}, ${n.z})`); if (trace && !log.length) log.push(...steps); } } else if (at >= 0) o.sec.push(at); }
  return { out, log }; };
module.exports = { RUN };
if (require.main === module && process.argv[2] === 'pair') (async () => { const [, , , count = '260', before, part = '0/1'] = process.argv, [pi, pn] = part.split('/').map(Number), res = []; let pairs = null;
  for (const root of [path.resolve(before), ROOT]) { const g = await require(path.join(root, 'tools/temple/harness.cjs')).open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8979, query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0' + (process.env.Q || ''), difficulty: 'normal' });
    pairs ||= (await g.page.evaluate(`(${RUN})(${JSON.stringify({ make: +count, seed: +process.env.SEED || 7 })})`)).filter((_, i) => i % pn === pi);
    res.push((await g.page.evaluate(`(${RUN})(${JSON.stringify({ pairs, K: 1, SEC: +process.env.SEC || 25, seed: 7 })})`)).out); await g.close(); }
  const [A, B] = res, ids = Object.keys(A).filter(i => B[i]), sum = (R, k) => ids.reduce((n, i) => n + R[i][k], 0), sec = R => { const s = ids.filter(i => A[i].sec.length && B[i].sec.length).map(i => R[i].sec[0]).sort((x, y) => x - y); return s.length ? (s.reduce((x, y) => x + y, 0) / s.length).toFixed(2) : '-'; };
  console.log(`同じ組 ${ids.length}（無くなった床 ${pairs.length - ids.length}）・来ない 前 ${sum(A, 'late')} → 後 ${sum(B, 'late')}・置いた所から出られない 前 ${sum(A, 'stay')} → 後 ${sum(B, 'stay')}・どちらも来た組の秒の平均 ${sec(A)} → ${sec(B)}`);
  if (process.env.SLOWER) for (const i of ids.filter(i => A[i].sec.length && B[i].sec.length).sort((x, y) => (B[y].sec[0] - A[y].sec[0]) - (B[x].sec[0] - A[x].sec[0])).slice(0, +process.env.SLOWER)) console.log('  遅くなった', JSON.stringify(pairs[i]), A[i].sec[0].toFixed(1), '→', B[i].sec[0].toFixed(1));   // SLOWER=10：遅くなった組を多い順に
  for (const i of ids) if (A[i].late !== B[i].late) console.log(B[i].late ? '  後だけ来ない' : '  後だけ来る', JSON.stringify(pairs[i]), B[i].stay ? '（出られない）' : '');
})().catch(e => { console.error(e); process.exit(1); });
else if (require.main === module) (async () => { const [mode = 'roofs', a, b] = process.argv.slice(2), starts = mode === 'roofs' ? 'roofs' : mode === 'all' ? +a || 300 : [a.split(',').map(Number)];
  const g = await open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8979, query: '&campRush=0&returnRush=0&loopRush=0' + (process.env.Q || ''), difficulty: 'normal' });   // 3 つの対策は、立ったままの走者のそばへ追手を落とし直すので切る
  const { out, log } = await g.page.evaluate(`(${RUN})(${JSON.stringify({ starts, K: mode === 'roofs' ? 3 : mode === 'at' ? +b || 30 : 1, SEC: +process.env.SEC || 25, seed: +process.env.SEED || 7, trace: process.env.TRACE === '1' })})`); let n = 0, late = 0, stay = 0; const sec = [];
  for (const [id, o] of Object.entries(out)) { n += o.n; late += o.late; stay += o.stay; sec.push(...o.sec); console.log(`${id.padEnd(12)} ${o.n} 回・来ない ${o.late}・置いた所から出られない ${o.stay}${o.eg.length ? '  ' + o.eg.join('／') : ''}`); } sec.sort((x, y) => x - y);
  for (const l of log) console.log('   ' + l); console.log(`合計 ${n} 回・来ない ${late}（遠くて間に合わない分を含む）・置いた所から出られない ${stay}・来た秒の中央値 ${sec[sec.length >> 1]?.toFixed(1)}${g.errors?.length ? '・ページのエラー ' + g.errors[0] : ''}`); await g.close(); })().catch(e => { console.error(e); process.exit(1); });
