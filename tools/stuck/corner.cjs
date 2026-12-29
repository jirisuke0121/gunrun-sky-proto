// 追い詰められたら詰む所を、町ぜんたいの床から探す（docs/TRAP_SPOTS_2026-12-29.md の 1・7 章）。実プレイの記録は使わない。
//   床の点（STEP m おき）に人を立たせ、6 方向のどれかの 3〜4.4 m 先に追手 3 体を置き、12 向きへ SEC 秒走らせる（前へ倒すだけ。ジャンプは押さない）。
//   噛まれず・落ちずに済んだ向きが 0 の場面は、途中で 1 回曲がる走り（3 つの時刻 × 4 つの角度）→ 途中でジャンプを 1 回押す走り（5 つの時刻。かわしは数えない）でも逃げられるかを見る。どれも駄目＝詰み。
//   node tools/stuck/corner.cjs <出力.json>       REGION=x0,x1,z0,z1[,y0,y1]・PART=0/6（場面を分ける）・STEP=2.4・SEC=2.2・PAGE=temple.html・DIFF=normal・QUERY='&trap=0'・LIST=1
//   BEFORE=<前の版のフォルダ> を付けると、同じ場面を前の版でも走らせて並べる（前の版に無い床の場面は、今の版だけ）。足場を足した・外した後は、詰みが増えていないかを見る。
const fs = require('node:fs'), path = require('node:path'), HERE = path.resolve(process.env.ROOT || path.join(__dirname, '../..')), out = process.argv[2] || 'corner.json';
const E = process.env, [pi, pn] = (E.PART || '0/1').split('/').map(Number), SEC = +(E.SEC || 2.2), STEP = +(E.STEP || 2.4), PORT = +(E.PORT || 8871), area = E.REGION ? E.REGION.split(',').map(Number) : null;
const inside = p => !area || (p[0] >= area[0] && p[0] <= area[1] && p[2] >= area[2] && p[2] <= area[3] && p[1] >= (area[4] ?? -99) && p[1] <= (area[5] ?? 99));
const SETUP = () => { const g = __game, s = __skyInternals, c = g.P, r2 = v => Math.round(v * 100) / 100, key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code })), pool = [];
  for (const z of s.Jt) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } s.Jt.length = 0; g.SCR.off = g.PACE.off = g.MARK.off = true;
  Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
  for (const k in s.Tt) if (typeof s.Tt[k] === 'function') s.Tt[k] = () => {};   // 音は作らない（測るだけ）
  for (const k of ['skyHumanView', 'skyRunnerScarf']) if (window[k]?.update) window[k].update = () => {};
  const clear = () => { for (const k of Object.keys(g.keys)) g.keys[k] = false; key('KeyW', 'keyup'); key('Space', 'keyup'); };
  const seed = n => { let v = (n * 7919 + 20261228) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
  // 1 場面 × 1 向き。turn＝[秒, 新しい向き（度）] で途中で曲がる・jump＝その秒にジャンプを押す。戻り：[噛まれた秒か 0, 落ちた秒か 0]（かわしが出た走りは、噛まれたと数える）
  const one = (e, deg, sec, turn, jump) => { const at = d => { const a = d * Math.PI / 180; return Math.atan2(-Math.sin(a), Math.cos(a)); }; let yaw = at(deg);
    seed(e.i + 1); window.skyBite?.reset?.(); clear(); window.skySwing?.reset?.(); window.skyDash?.reset?.(false); g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play');
    g.placeAt({ x: e.p[0], y: e.p[1] + .01, z: e.p[2], yaw }); Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, setCD: 0, zipWish: 0, hookPressed: false, crouchPressed: false, edgeJump: false, edgeOff: null, life: 9, invuln: s.ceRef() }); g.GAME.t = 70;
    g.zombies.length = 0;
    e.z.forEach((q, j) => { const z = pool[j]; z.pos.set(q[0], q[1] + .003, q[2]); z.vel.set(0, 0, 0); Object.assign(z, { spawnT: 0, onGround: true, dead: false, remove: false, deadT: 0, hp: 100, stun: 0, atkT: 0, atkCD: 0, act: null, rise: null, fall: null, flank: false, dropper: false, stalker: false, speedMul: 1, edge: -1, node: -1, navT: 0, stuckT: 0, sideT: 0, guardT: 0, blocked: false, reach: false, crawl: false, h: 1.8, bash: false, biteHold: false, lost: false, bornT: 0, jw: null, camp: null }); g.zombies.push(z); });
    c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); g.updateField?.(); key('KeyW', 'keydown'); let bit = 0, fell = 0;
    for (let i = 0; i < sec * 60; i++) { if (turn && i === Math.round(turn[0] * 60)) yaw = at(turn[1]); if (jump && i === Math.round(jump * 60)) key('Space', 'keydown'); if (jump && i === Math.round(jump * 60) + 6) key('Space', 'keyup'); g.advance(1 / 60); if (jump && window.skyAutoDodge?.flying) { bit = i / 60; break; } if (c.state === 'normal' && !window.skyAutoDodge?.flying) c.yaw = yaw; if (c.life < 9) { bit = i / 60; break; } if (c.pos.y < -9) { fell = i / 60; break; } }
    clear(); g.zombies.length = 0; return [r2(bit), r2(fell)]; };
  // 追手 3 体は、ふつうの追手にそろえる：種類（犬は 1.2 倍の速さ）は最初の 1 歩の乱数で決まり、その回の全部の場面で同じ体を使う。前と今で最初の場面が違うと、片方だけに犬が混ざる
  //   （12/29 夜：触っていない屋上の場面まで 4.06 → 2.78 向きに減って見えた）
  const fill = () => { while (pool.length < 3) { const z = new g.Zombie(0, 0, 0); z.anim = () => {}; z.kind = 'walker'; pool.push(z); } };
  window.__corner = (e, sec) => { fill(); const r = []; for (let k = 0; k < 12; k++) r.push(one(e, k * 30, sec)); const n = r.filter(q => !q[0] && !q[1]).length, dirs = r.map(q => q[0] || -q[1]); if (n) return [n, 0, 0, dirs];
    for (const t of [.4, .8, 1.2]) for (let k = 0; k < 12; k++) for (const d of [90, -90, 45, -45]) { const q = one(e, k * 30, sec, [t, k * 30 + d]); if (!q[0] && !q[1]) return [0, 1, 0, dirs]; }
    for (const t of [.12, .3, .5, .75, 1]) for (let k = 0; k < 12; k++) { const q = one(e, k * 30, sec, null, t); if (!q[0] && !q[1]) return [0, 0, 1, dirs]; } return [0, 0, 0, dirs]; };   // [まっすぐ逃げられる向きの数, 1 回曲がれば逃げられるか, ジャンプを押せば逃げられるか, 向きごと（噛まれた秒／−落ちた秒／0＝逃げた）]
};
const nodes = page => page.evaluate(() => __game.NAV.nodes.filter(n => __game.NAV.out[n.id]?.length).map(n => [n.x, n.y, n.z]));
(async () => { const load = async (root, port) => { const w = await require(path.join(root, 'tools/temple/harness.cjs')).open({ page: E.PAGE || 'index.html', port, difficulty: E.DIFF || 'normal', touch: true, viewport: { width: 480, height: 270 }, query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&autoDodge=0' + (root === HERE ? E.QUERY || '' : '') }); await w.page.evaluate(SETUP); return w; };
  const now = await load(HERE, PORT), before = E.BEFORE ? await load(path.resolve(E.BEFORE), PORT + 1) : null;
  try { const N = await nodes(now.page), at = (x, y, z, set = N, most = .9) => { let b = null, bd = most; for (const q of set) if (Math.abs(q[1] - y) < .5) { const d = Math.hypot(q[0] - x, q[2] - z); if (d < bd) { bd = d; b = q; } } return b; };
    const pick = []; for (const q of N) if (inside(q) && !pick.some(p => Math.abs(p[1] - q[1]) < 1.2 && Math.hypot(p[0] - q[0], p[2] - q[2]) < STEP)) pick.push(q);
    let scenes = []; for (const p of pick) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, ux = Math.sin(a), uz = -Math.cos(a), z = []; for (const [b, s] of [[3, 0], [3.7, .9], [3.7, -.9], [4.4, 0]]) { const q = at(p[0] + ux * b - uz * s, p[1], p[2] + uz * b + ux * s); if (q && !z.some(o => o[0] === q[0] && o[2] === q[2])) z.push(q); if (z.length === 3) break; } if (z.length >= 2) scenes.push({ i: scenes.length, p, z, from: k * 60 }); }
    const all = scenes.length; scenes = scenes.filter((_, i) => i % pn === pi); const old = before ? await nodes(before.page) : null, same = e => !!old && [e.p, ...e.z].every(q => { const o = at(q[0], q[1], q[2], old, .6); return o && Math.abs(o[1] - q[1]) < .2; }), t0 = Date.now();
    const run = async (w, list) => { const r = new Map(); for (let k = 0; k < list.length; k += 8) { const part = list.slice(k, k + 8), q = await w.page.evaluate(([L, sec]) => L.map(e => window.__corner(e, sec)), [part, SEC]); q.forEach((v, j) => r.set(part[j].i, v)); } return r; };
    const [A, B] = await Promise.all([run(now, scenes), before ? run(before, scenes.filter(same)) : new Map()]);
    const res = scenes.map(e => ({ i: e.i, p: e.p.map(v => Math.round(v * 100) / 100), from: e.from, now: A.get(e.i), before: B.get(e.i) || null })); fs.writeFileSync(out, JSON.stringify(res));
    const doom = q => q && !q[0] && !q[1] && !q[2], pct = (n, d) => `${n}（${(n / Math.max(1, d) * 100).toFixed(1)}%）`, sum = (k, L) => `${k} ${L.length} 場面・まっすぐ逃げられる向き 平均 ${(L.reduce((n, r) => n + r[k === '前' ? 'before' : 'now'][0], 0) / Math.max(1, L.length)).toFixed(2)}／12・0 向き ${pct(L.filter(r => !r[k === '前' ? 'before' : 'now'][0]).length, L.length)}・ジャンプを押さないと逃げられない ${pct(L.filter(r => r[k === '前' ? 'before' : 'now'][2]).length, L.length)}・曲がっても跳んでも逃げられない（詰み）${pct(L.filter(r => doom(r[k === '前' ? 'before' : 'now'])).length, L.length)}`;
    console.log(`床の点 ${pick.length}・場面 ${all}（この回 ${scenes.length}）・${(Date.now() - t0) / 1000 | 0} 秒`); if (before) { const both = res.filter(r => r.before); console.log(sum('前', both)); console.log(sum('今', both)); console.log('詰みでなくなった', both.filter(r => doom(r.before) && !doom(r.now)).length, '新しく詰みになった', both.filter(r => !doom(r.before) && doom(r.now)).length); } console.log('ぜんぶの場面：' + sum('今', res));
    const groups = []; for (const r of res.filter(r => doom(r.now))) { const h = groups.find(h => Math.abs(h.p[1] - r.p[1]) < 1.2 && Math.hypot(h.p[0] - r.p[0], h.p[2] - r.p[2]) < 4); if (h) h.n++, h.from.push(r.from); else groups.push({ p: r.p, n: 1, from: [r.from] }); }
    for (const h of groups.sort((a, b) => b.n - a.n).slice(0, E.LIST ? 400 : 20)) console.log(`  詰み (${h.p.join(', ')}) ${h.n} 場面・追手が居る方角 ${[...new Set(h.from)].join('・')}°`); const err = [...now.errors, ...(before?.errors || [])].filter(e => !/404|Failed to load/.test(e)); if (err.length) console.log('エラー', err.slice(0, 3)); }
  finally { await now.close(); await before?.close(); } })().catch(e => { console.error(e); process.exit(1); });
