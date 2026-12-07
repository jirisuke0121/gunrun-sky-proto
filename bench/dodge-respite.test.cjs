// 自動のかわしの「余裕」の見積もり（dodge-respite.js、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 17 章）。
//   余裕＝着地してから次の追手が噛める距離に来るまでの秒数。候補はこの値で選ぶ：
//   巻き込める技（よろけが多い）・追手が回り道になる着地点（経路で遠い）が勝つ。行きたい向き（O4）はその中で優先。
const assert = require('node:assert/strict');
(async () => {
  const { RESPITE, arrival, respite, lineTravel, reach, pick } = await import('../dodge-respite.js');
  const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

  // 1) 着くまで＝よろけ＋（道のり − 噛める距離）÷ 速さ − 技の時間。0 より小さくならない。
  assert.ok(near(arrival(2, 3.1, 6.5, .8), 2 + 2 / 6.5 - .8));
  assert.equal(arrival(0, .5, 6.5, .8), 0);
  assert.ok(near(arrival(0, 7.6, 6.5, .5), .5));
  // 2) 候補の余裕は、いちばん早い 1 体。誰もいなければ上限。
  const zs2 = [{ speed: 6.5 }, { speed: 6.5 }, { speed: 8 }];
  const r2 = respite(zs2, .8, i => [3, 9, 30][i], i => [2.5, 0, 0][i]);
  assert.equal(r2.by, 1); assert.ok(near(r2.t, (9 - 1.1) / 6.5 - .8));
  assert.deepEqual(respite([], .8, () => 0, () => 0), { t: RESPITE.cap, by: -1 });
  assert.equal(respite([{ speed: 6 }], .8, () => 500, () => 0).t, RESPITE.cap);
  // 3) 直線の道のり：高さの差が 0.8 m を超えたら、1 m を climb m に数える（経路で測る前の並べ方）。
  assert.ok(near(lineTravel({ x: 0, y: 0, z: 0 }, { x: 3, y: .5, z: 4 }), 5));
  assert.ok(near(lineTravel({ x: 0, y: 0, z: 0 }, { x: 3, y: 2, z: 4 }), 5 + 2 * RESPITE.climb));

  // 4) 経路：着地点から逆向きに測る。一方通行・回り道・届かない点・打ち切り。
  //    0 → 1 → 2 → 3（各 1 m）、0 → 3 の近道（一方通行 1.5 m）、3 → 4 は 100 m、5 は孤立。
  const E = [
    { from: 0, to: 1, len: 1 }, { from: 1, to: 2, len: 1 }, { from: 2, to: 3, len: 1 },
    { from: 0, to: 3, len: 1.5 }, { from: 3, to: 4, len: 100 }, { from: 3, to: 2, len: 1 }, { from: 2, to: 1, len: 1 }, { from: 1, to: 0, len: 1 },
  ];
  const nodes = [0, 1, 2, 3, 4, 5].map(id => ({ id }));
  const inn = nodes.map(n => E.map((e, i) => e.to === n.id ? i : -1).filter(i => i >= 0));
  const nav = { nodes, inn, E };
  const len = e => e.len;
  const a = reach(nav, len, 3, [0, 1, 2, 5]);
  assert.ok(near(a.get(0), 1.5) && near(a.get(1), 2) && near(a.get(2), 1) && !a.has(5));
  const b = reach(nav, len, 0, [3]);            // 3 → 0 は近道を戻れない（一方通行）＝ 3 m
  assert.ok(near(b.get(3), 3));
  assert.equal(reach(nav, len, 4, [0]).size, 0, '100 m の辺は打ち切り（navCap）の外');
  assert.ok(near(reach(nav, len, 4, [0], 200).get(0), 101.5));
  assert.equal(reach(nav, e => e.len === 1.5 ? Infinity : e.len, 3, [0]).get(0), 3, '通れない辺は使わない');
  assert.equal(reach(nav, len, -1, [0]).size, 0);
  assert.equal(reach(nav, len, 3, []).size, 0);
  // 続けて呼んでも前の結果が残らない。
  assert.ok(near(reach(nav, len, 3, [0]).get(0), 1.5) && near(reach(nav, len, 0, [3]).get(3), 3));

  // 5) 選び方。人は原点、追手 3 体が後ろに列（-z 側）。
  const from = { x: 0, y: 0, z: 0 };
  const line = [{ x: 0, y: 0, z: -1.1, speed: 6.5, node: 1 }, { x: .3, y: 0, z: -2.5, speed: 6.5, node: 2 }, { x: -.4, y: 0, z: -3.9, speed: 6.5, node: 3 }];
  const item = (kind, land, total, stun = [], extra = {}) => ({ kind, dir: norm(land), from, land: { y: 0, ...land }, total, stunOf: i => stun[i] || 0, shiftOf: () => 0, ...extra });
  function norm(p) { const d = Math.hypot(p.x, p.z) || 1; return { x: p.x / d, z: p.z / d }; }
  // 5a) 巻き込む：前転（噛んだ 1 体だけよろける）より、列を倒す蹴り（3 体よろける）が勝つ。着地点は同じ。
  const roll = item('roll', { x: 0, z: 3.4 }, .62, [1.62, 0, 0]);
  const kick = item('kick', { x: 0, z: 3.2 }, .8, [2.5, 1.8, 1.8]);
  const p5a = pick([roll, kick], line, null);
  assert.equal(p5a.index, 1); assert.ok(p5a.options[1].t > p5a.options[0].t + .5, JSON.stringify(p5a.options));
  // 足した候補（extra）でも、余裕がはっきり増えるなら選ぶ。少ししか増えないなら前の技のまま。
  assert.equal(pick([roll, { ...kick, extra: true }], line, null).index, 1);
  const little = item('kick', { x: 0, z: 3.2 }, .62, [1.62, .1, .1], { extra: true });
  assert.equal(pick([roll, little], line, null).index, 0);
  // 余裕が十分（enough 以上）なら、巻き込む技へ寄せない＝前の出し分け（正面は倒立越え）。
  const alone = [line[0]];
  const overAlone = item('over', { x: 0, z: -4.3 }, .7, [2.4]), kickAlone = item('kick', { x: 0, z: 3.5 }, .78, [2.68], { extra: true });   // よろけ＝技の時間＋1.7 s（12/07）
  const pa = pick([overAlone, kickAlone], alone, null);
  assert.ok(pa.options.every(o => o.t >= RESPITE.enough), JSON.stringify(pa.options)); assert.equal(pa.index, 0); assert.equal(pa.enough, true);
  // 前からある候補が十分なら、足した候補がどれだけ良くても選ばない（出し分けを変えない）。足りなければ、差がそのまま効く（上限で切らない）。
  assert.equal(pick([overAlone, item('kick', { x: 0, z: 3.5 }, .78, [5], { extra: true })], alone, null).index, 0);
  const weak = item('crowd', { x: 0, z: 3.4 }, .7, [1.7, 1.2, 0]), ledgeKick = item('kick', { x: 0, y: 1, z: 3.2 }, .8, [3.2, 3.2, 3.2], { extra: true });
  const pw = pick([weak, ledgeKick], line, null);
  assert.equal(pw.index, 1); assert.equal(pw.enough, false); assert.ok(pw.options[0].t < RESPITE.enough && pw.options[1].t > RESPITE.enough);
  // 5b) 余裕が同じなら、前の優先順（壁キック → 囲まれ → 相手の向きの技 → 逃げ道）。順番ではなく技の種類で決まる。
  const same = k => item(k, { x: 0, z: 3.4 }, .7, [1.7, 1.7, 1.7]);
  assert.equal(pick([same('roll'), same('over'), same('wall'), same('crowd')], line, null).index, 2);
  assert.equal(pick([same('roll'), same('kick'), same('over')], line, null).index, 2);
  // 5c) 行きたい向き（O4）：±60° 以内に候補があれば、その中から選ぶ（余裕が小さくても）。無ければ全部から。
  const side = item('roll', { x: 3.4, z: 0 }, .62, [1.62, 0, 0]);
  assert.equal(pick([side, kick], line, null).index, 1);
  assert.equal(pick([side, kick], line, null, { x: 1, z: 0 }).index, 0);
  assert.equal(pick([side, kick], line, null, { x: -1, z: 0 }).index, 1, '向きの中に候補が無ければ全部から');
  // 蹴りは「行きたい向きへ飛ぶ」ではなく「相手を蹴って反対へ」＝ wishDir があればそちらで比べる。
  assert.equal(pick([side, { ...kick, wishDir: { x: 1, z: 0 } }], line, null, { x: 1, z: 0 }).index, 1);

  // 5d) 地形で離す：段の上（直線では近いが、追手の経路では回り道）が、平らな遠い着地点に勝つ。
  //     直線の見積もりでは段の上（y 1.2）は climb 分だけ遠く出るが、ここでは経路の値で決まることを確かめる。
  const flat = item('roll', { x: 0, z: 3.4 }, .62, [1.62, 0, 0]);
  const ledge = item('roll', { x: 3.2, y: 1.2, z: 0 }, .62, [1.62, 0, 0], { extra: true });
  const travel = (land, zs) => zs.map(z => land.y > .5 ? 22 : Math.hypot(z.x - land.x, z.z - land.z));
  const p5d = pick([flat, ledge], line, travel);
  assert.equal(p5d.index, 1); assert.ok(p5d.nav && p5d.t > 2, JSON.stringify(p5d));
  // 段の上でも、追手がすぐ上がれる（経路でも近い）なら選ばない。
  assert.equal(pick([flat, ledge], line, (land, zs) => zs.map(z => Math.hypot(z.x - land.x, z.z - land.z) + (land.y > .5 ? .5 : 1.5))).index, 0);
  // 5e) 経路で測り直していない候補は、測り直した候補を超えない（直線は短く出る＝甘い）。
  const many = [];
  for (let i = 0; i < RESPITE.refine + RESPITE.terrain + 4; i++) many.push(item('roll', { x: Math.sin(i) * 3.4, z: 3 + i * .01 }, .62, [1.62, 0, 0]));
  let asked = 0;
  const p5e = pick(many, line, (land, zs) => { asked++; return zs.map(z => Math.hypot(z.x - land.x, z.z - land.z)); });
  assert.equal(asked, RESPITE.refine, '平らな候補だけなら、測り直すのは上位 refine 個');
  const top = Math.max(...p5e.options.filter(o => o.nav).map(o => o.t));
  for (const o of p5e.options) if (!o.nav) assert.ok(o.t <= top - .01 + 1e-9);
  assert.ok(p5e.nav);
  // 高さの違う着地点は、上位でなくても terrain 個まで測る。
  const mixed = [...many, ...[0, 1, 2, 3, 4, 5].map(i => item('roll', { x: -3 + i * .1, y: -1.4, z: .2 }, 2.4, [1.62, 0, 0], { terrain: true }))];   // 技が長い＝直線の見積もりでは下位
  asked = 0;
  pick(mixed, line, (land, zs) => { asked++; return zs.map(z => Math.hypot(z.x - land.x, z.z - land.z)); });
  assert.ok(asked > RESPITE.refine && asked <= RESPITE.refine + RESPITE.terrain, `測り直し ${asked}`);
  // 経路が分からない追手（空中など＝NaN）は、直線の detour 倍。着地点の経路の点が無ければ（null）直線のまま。
  const one = [{ x: 0, y: 0, z: -6, speed: 6, node: -1 }];
  const far = item('roll', { x: 0, z: 3.4 }, .6);
  assert.ok(near(pick([far], one, () => [NaN]).t, +((9.4 * RESPITE.detour - 1.1) / 6 - .6).toFixed(2)));
  assert.ok(near(pick([far], one, () => null).t, +((9.4 - 1.1) / 6 - .6).toFixed(2)));
  // 候補なし・追手なし。
  assert.equal(pick([], line, null), null);
  assert.equal(pick([roll, kick], [], null).t, RESPITE.cap);
  console.log('dodge-respite ok');
})().catch(e => { console.error(e); process.exit(1); });
