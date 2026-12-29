// 旧市街の地上に、行き止まり・横へ逃げられない長い一本道・走る先の穴を作っていないか（2026-12-29、docs/OPEN_WAYS_2026-12-29.md）。
//   node bench/open-ways-browser.cjs
//   (1) 走るだけで出られる道の数（tools/stuck/ways.cjs と同じ数え方）：地上と下段に行き止まり（1 本以下）が無い・どこからでも横の出口（3 本以上）まで 10 m 以内。?ways=0（直す前）では、どちらも引っかかる＝検査が本当に見ている
//   (2) 北の道の東（前は 7 m の穴）を、道のどこを・どの向きで走っても通り抜ける
//   (3) 壁走り「リング西壁」の JUMP どおりに蹴って、奈落へ落ちずに床へ着く（前は 130 本のランで 8 回中 8 回落ちた）
//   (4) 中央の建物の 1 階をくり抜いても、真上（2 階・屋上）の追手の道が前と同じ（1 回めは、屋上の溝の登り降りなど約 1,000 本が消えていた。tools/open-ways-patch.py）
//   (5) 広間に、何も無い広い正方形を作っていない（8 m 以上。追手をかたまりにして、その場で回り続けられる）
// 足場を足す・外す・動かすときは、ここが落ちたら「その先に、走るだけで出られる道が 3 本あるか」を見る。
const { open } = require('../tools/temple/harness.cjs'), { measure } = require('../tools/stuck/ways.cjs');
let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const where = q => `(${q.x[0].toFixed(0)}〜${q.x[1].toFixed(0)}, ${q.y.toFixed(1)}, ${q.z[0].toFixed(0)}〜${q.z[1].toFixed(0)})`;
const RUN = () => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
  const put = (x, y, z, yaw) => { g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 30; c.life = 3; c.state = 'normal'; g.placeAt({ x, y: y + .01, z, yaw }); c.vel.set(0, 0, 0); c.jumpBuf = 0; for (let i = 0; i < 4; i++) g.advance(1 / 60); };
  // 北の道：東へ・西へ × 道の 5 か所 × 3 つの向き
  const north = []; for (const [a, b] of [[22, 34.5], [36.6, 24.5]]) for (const z of [-24.8, -24.4, -24, -23.6, -23.4]) for (const deg of [-6, 0, 6]) { const dir = Math.sign(b - a), yaw = (dir > 0 ? -Math.PI / 2 : Math.PI / 2) + deg * Math.PI / 180; put(a, 0, z, yaw); g.keys.KeyW = true; let t = 0;
    for (let i = 0; i < 240 && (c.pos.x - b) * dir < 0; i++) { if (c.state === 'normal') c.yaw = yaw; g.advance(1 / 60); t = i / 60; } g.keys.KeyW = false; north.push({ a, z, deg, ok: (c.pos.x - b) * dir >= 0 && c.pos.y > -.6, t: +t.toFixed(2), end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) }); }
  // リング西壁：壁ぎわを北へ走り、踏み切りの 4〜2 m 手前で跳ぶ
  const west = []; for (const back of [4, 3.5, 3, 2.5, 2]) for (const off of [.45, .8]) { const yaw = Math.atan2(-.18, 1); put(-14 - off, 0, -13.6 + back + 3, yaw); g.keys.KeyW = true; let wall = 0, land = null, low = 9, pressed = false;
    for (let i = 0; i < 240 && !land && c.pos.y > -8; i++) { if (!pressed && -c.pos.z - 13.6 >= -back) { c.jumpBuf = .15; pressed = true; } if (c.state === 'wallrun') wall++; if (c.state === 'normal') c.yaw = yaw; g.advance(1 / 60); low = Math.min(low, c.pos.y); if (wall && c.onGround) land = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)); } g.keys.KeyW = false; west.push({ back, off, wall: +(wall / 60).toFixed(2), land, low: +low.toFixed(1) }); }
  const N = g.NAV.nodes, over = n => n.y > 3.9 && Math.abs(n.x) < 14.1 && Math.abs(n.z) < 14.1, tag = n => [n.x, n.y, n.z].map(v => v.toFixed(1)).join(','), above = g.NAV.E.filter(e => over(N[e.from]) && over(N[e.to])).map(e => tag(N[e.from]) + '>' + tag(N[e.to]));
  let square = 0; { const at = new Set(N.filter(n => Math.abs(n.y) < .1 && Math.abs(n.x) < 13.1 && Math.abs(n.z) < 13.1).map(n => Math.round(n.x) + ',' + Math.round(n.z))), size = new Map(); for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) if (at.has(x + ',' + z)) { const v = 1 + Math.min(...[[1, 0], [0, 1], [1, 1]].map(([i, j]) => size.get((x - i) + ',' + (z - j)) || 0)); size.set(x + ',' + z, v); square = Math.max(square, v - 1); } }
  return { north, west, above, square }; };
// 絵だけの壁：町の土台（town-foundation.js）の三角形が、床に立つ人の胸の高さを横切っている床の点（12/29 夜：西の下段・東の谷の階段で、通れるのに行き止まりに見えていた）
const THRU = () => { const p = skyTownFoundation.mesh.geometry.attributes.position, bad = new Set(); for (let i = 0; i < p.count; i += 3) { const at = f => { const v = [p[f](i), p[f](i + 1), p[f](i + 2)]; return [Math.min(...v), Math.max(...v)]; }, [y0, y1] = at('getY'); if (y1 < -6) continue; const [x0, x1] = at('getX'), [z0, z1] = at('getZ');
  for (const n of __game.NAV.nodes) if (n.y <= 2 && n.x > x0 - .6 && n.x < x1 + .6 && n.z > z0 - .6 && n.z < z1 + .6 && n.y + 1 < y1 && n.y + 1 > y0) bad.add([n.x, n.y, n.z].map(v => v.toFixed(1)).join(', ')); } return [...bad]; };
const load = async (port, query) => { const w = await open({ page: 'index.html', port, difficulty: 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0' + query }); try { await w.page.waitForFunction(() => window.skyTownFoundation); const m = await measure(w.page), thru = await w.page.evaluate(THRU), r = await w.page.evaluate(RUN); return { m, r, thru, errors: w.errors.filter(e => !/404|Failed to load/.test(String(e))) }; } finally { await w.close(); } };
(async () => { const port = +(process.env.PORT || 8959), now = await load(port, ''), was = await load(port + 1, '&ways=0'), far = (m, d) => m.side.filter(q => q[0] > d).length;
  const line = m => `点 ${m.ground.n}・行き止まり ${m.ground.dead}・前後だけ ${m.ground.two}・3 本以上 ${m.ground.open}（${(m.ground.open / m.ground.n * 100).toFixed(1)}%）・横の出口まで 8 m より遠い ${far(m, 8)}・いちばん遠い ${m.side[0][0].toFixed(1)} m`; console.log('今：' + line(now.m)); console.log('前（?ways=0）：' + line(was.m));
  check(now.m.dead.length === 0, `地上と下段に行き止まりが無い ${now.m.dead.map(where).join(' ')}`); check(was.m.dead.length >= 8, `  前（?ways=0）は ${was.m.dead.length} か所：${was.m.dead.slice(0, 6).map(where).join(' ')}`);
  check(far(now.m, 10) === 0, `どこからでも、横の出口まで走って 10 m 以内 ${now.m.side.filter(q => q[0] > 10).slice(0, 3).map(q => q[0].toFixed(1) + ' m ' + q[1].slice(0, 3)).join(' / ')}`); check(far(was.m, 10) >= 10, `  前（?ways=0）は、10 m より遠い点が ${far(was.m, 10)}`);
  const bad = L => L.filter(q => !q.ok); check(bad(now.r.north).length === 0, `北の道の東を、どこを・どの向きで走っても通り抜ける ${now.r.north.length - bad(now.r.north).length}／${now.r.north.length} ${JSON.stringify(bad(now.r.north).slice(0, 3))}`); check(bad(was.r.north).length === was.r.north.length, `  前（?ways=0）は、縁で止まる ${bad(was.r.north).length}／${was.r.north.length}`);
  const ran = L => L.filter(q => q.wall > .1); check(ran(now.r.west).length >= 8 && ran(now.r.west).every(q => q.land && q.low > -4), `リング西壁：蹴った先は床 ${JSON.stringify(ran(now.r.west).slice(0, 3).map(q => q.land))}（${ran(now.r.west).length} 回）${JSON.stringify(ran(now.r.west).filter(q => !q.land || q.low <= -4).slice(0, 3))}`);
  const A = new Set(was.r.above), B = new Set(now.r.above), lost = was.r.above.filter(k => !B.has(k)), made = now.r.above.filter(k => !A.has(k)); check(A.size > 3000 && lost.length + made.length <= A.size * .004, `広間の真上（2 階・屋上）の追手の道は前と同じ：${A.size} 本のうち 消えた ${lost.length}・増えた ${made.length} ${lost.slice(0, 3).join(' ')}`);
  check(now.r.square < 8, `広間でいちばん広い、何も無い正方形 ${now.r.square} m`);
  check(now.thru.length === 0, `絵だけの壁が通り道を横切らない ${now.thru.slice(0, 4).join(' / ')}`);
  check(!now.errors.length, 'エラーなし ' + now.errors.slice(0, 2).join(' / ')); console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
