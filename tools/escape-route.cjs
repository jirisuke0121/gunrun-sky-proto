// 逃げるルートとして成立するか（旧市街）：追手を後ろに置いて道を走らせ、途中で捕まらないか・止まらないか・着いた所で先行できるかを測る。
//   node tools/escape-route.cjs [クエリ（既定 &street=1）] [出力.json]      ONLY=正規表現 で道を絞る
//   人は無敵・撃たない・自動のかわしなし（?autoDodge=0）。追手は普通の追い方。追手の置き方は 3 距離 × 3 横ずれ × 2 乱数 = 18 回。
//   成立の条件（docs/STREET_LINE_2026-12-06.md 14 章）：
//     1. 追われながら入れる（よじ登る間に追い付かれない）  2. 途中で止まらない（道の最後まで行ける）
//     3. 行き止まりにならない（着いた所から次へ逃げられる＝先行の秒）  4. 付いて来られても途中で捕まらない
//   比べるのは、同じ所から地上を走って逃げる道（「地上」で始まる名前）。
const { open } = require('./temple/harness.cjs');
const query = process.argv[2] ?? '&street=1', out = process.argv[3] || '/tmp/escape-route.json';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
// 道 = [名前, 出発 [x,y,z], 区間 [{ to:[x,z], y: 着く高さ, jump: [軸, '>='|'<=', 値] , at: [軸, '>='|'<=', 値]（着いたとみなす線）}], 秒の上限]
const L = (to, y, at, jump) => ({ to, y, at, jump });
const R0 = [
  // 壁A の通り（中央の建物の西の壁の前）。出発は扉の前の北、追手は北から
  ['地上：壁A の通りを南へ（比べる）', [-16.6, 0, -6], [L([-16.6, 0], 0, ['z', '>=', -.5]), L([-15.2, 9.5], 0, ['z', '>=', 9])], 8],
  ['8 回め：地面 → #67 の下屋 → 張り出し② → ③ → #67 の屋根 → 中央の屋上', [-17.6, 0, -4.6], [
    L([-17.6, 2.4], 2.6, ['z', '>=', 1.7], ['z', '>=', .75]),
    L([-14.6, 1.3], 4.2, ['x', '>=', -15.15], ['x', '>=', -16.75]),
    L([-14.6, 6.8], 4.2, ['z', '>=', 5.25], ['z', '>=', 2.1]),
    L([-18, 6], 7, ['x', '<=', -16.1], ['x', '<=', -14.75]),
    L([-12, 6], 8, ['x', '>=', -13.9], ['x', '>=', -16.3])], 12],
  ['既存：北の階段 → 窓破りの台 → 張り出し① → ② → ③ → #67 の屋根 → 中央の屋上', [-21.3, 0, -4.6], [
    L([-21.3, -12.4], 4.2, ['z', '<=', -11.3]),
    L([-14.55, -9.6], 4.2, ['x', '>=', -15.15], ['x', '>=', -18.17]),
    L([-14.6, 1], 4.2, ['z', '>=', -.5], ['z', '>=', -3.65]),
    L([-14.6, 6.8], 4.2, ['z', '>=', 5.25], ['z', '>=', 2.1]),
    L([-18, 6], 7, ['x', '<=', -16.1], ['x', '<=', -14.75]),
    L([-12, 6], 8, ['x', '>=', -13.9], ['x', '>=', -16.3])], 14],
  // 1 回め：西の広場の東。出発は木箱の西、追手は西から
  //   地上は東へ抜けられない（梁の下の先は家 #67 の西の壁と南の階段）ので、北へ回って壁A の通りへ出る
  ['地上：西の広場から東へ・北へ回る（比べる）', [-28.6, 0, 8.6], [L([-23.4, 6], 0, ['x', '>=', -23.6]), L([-21, 5.5], 0, ['x', '>=', -21.4]), L([-21, 0], 0, ['z', '<=', .4]), L([-16.6, 0], 0, ['x', '>=', -17])], 9],
  ['1 回め：地面 → 木箱 → 物置の屋根 → 梁 → #67 の屋根 → 中央の屋上', [-28.6, 0, 8.6], [
    L([-26.7, 6.0], 1.2, ['x', '>=', -27.9], ['x', '>=', -28.1]),
    L([-25, 5.8], 4.2, ['x', '>=', -26.2], ['x', '>=', -27.3]),
    L([-22, 6.0], 4.2, ['x', '>=', -23]),
    L([-19, 6.0], 7, ['x', '>=', -19.9], ['x', '>=', -20.9]),
    L([-12, 6.0], 8, ['x', '>=', -13.9], ['x', '>=', -16.3])], 12],
  // 5・6 回め：北の通りの下屋（南 3.0 m → 北 3.6 m → #25 の屋根 6.4 m）。出発は東、追手は東から
  ['地上：北の通りを西へ（比べる）', [-21, 0, -3.85], [L([-31, -3.85], 0, ['x', '<=', -30.4])], 8],
  ['5 回め：地面 → 南の下屋 → 北の下屋 → #25 の屋根', [-21.5, 0, -3.3], [
    L([-24.6, -3.3], 0, ['x', '<=', -24.3]),
    L([-24.6, -5.85], 3.0, ['z', '<=', -5.25], ['z', '<=', -4.3]),
    L([-25.75, -5.9], 3.0, ['x', '<=', -25.55]),
    L([-25.75, -1.75], 3.6, ['z', '>=', -2.55], ['z', '>=', -5.3]),
    L([-26.5, .6], 6.4, ['z', '>=', -.95], ['z', '>=', -1.6])], 12],
];
const R = ONLY ? R0.filter(r => ONLY.test(r[0])) : R0;
(async () => {
  const { page, close } = await open({ page: 'index.html', difficulty: 'normal', query: query + '&autoDodge=0&campRush=0', port: 8961 });
  const res = await page.evaluate(R => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    const cmp = (p, [ax, op, v]) => op === '>=' ? p[ax] >= v : p[ax] <= v;
    g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const rows = [];
    for (const [name, start, legs, limit] of R) {
      const runs = [];
      for (const back of [3.5, 5, 6.5]) for (const side of [-1.2, 0, 1.2]) for (const seed of [1, 2]) {
        let v = (20261207 + seed * 7919 + back * 131 + side * 17) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup'); window.skySwing?.reset?.(); window.skyDash?.reset?.(false);
        g.GAME.over = false; g.GAME.t = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
        const [x0, y0, z0] = start, [x1, z1] = legs[0].to, len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
        g.placeAt({ x: x0, y: y0 + .02, z: z0, yaw: Math.atan2(-ux, -uz) }); c.life = 99; c.invuln = 1e9;
        Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, edgeJump: false, edgeOff: null });
        c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); g.updateField();
        // 追手 2 体：後ろ back m（横 side）と、その 1.2 m 後ろ
        for (const [b, sd] of [[back, side], [back + 1.2, -side * .6]]) { const e = new g.Zombie(x0 - ux * b - uz * sd, y0 + .003, z0 - uz * b + ux * sd); Object.assign(e, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, pz: false, speedMul: 1 }); g.zombies.push(e); }
        const near = () => Math.min(99, ...g.zombies.filter(e => !e.dead && !e.remove).map(e => Math.abs(e.pos.y - c.pos.y) < 1.5 ? Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) : 99));
        key('KeyW', 'keydown');
        let k = 0, t = 0, held = 0, jumped = false, caught = null, minGap = 99, stuck = 0, last = [c.pos.x, c.pos.z], lastT = 0;
        for (let i = 0; i < 120 * limit && k < legs.length; i++) {
          const leg = legs[k];
          if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = Math.atan2(-(leg.to[0] - c.pos.x), -(leg.to[1] - c.pos.z));
          g.advance(dt); t += dt;
          if (held > 0 && --held === 0) key('Space', 'keyup');
          if (leg.jump && !jumped && cmp(c.pos, leg.jump) && c.onGround) { key('Space', 'keydown'); held = 4; jumped = true; }
          const d = near(); minGap = Math.min(minGap, d); if (caught === null && d < 1.0) caught = r2(t);
          if (Math.abs(c.pos.y - leg.y) < .15 && c.onGround && cmp(c.pos, leg.at)) { k++; jumped = false; }
          if (t - lastT > 1) { if (Math.hypot(c.pos.x - last[0], c.pos.z - last[1]) < .4 && c.state === 'normal') stuck++; last = [c.pos.x, c.pos.z]; lastT = t; }
        }
        key('KeyW', 'keyup'); key('Space', 'keyup');
        const done = k === legs.length, gapAtEnd = r2(near());
        // 着いた所で止まって、追手が 1.6 m に来るまでの秒（＝そこから次へ逃げる余裕。12 秒で打ち切り）
        let lead = null; if (done) { for (let i = 0; i < 120 * 12; i++) { g.advance(dt); if (near() < 1.6) { lead = r2(i * dt); break; } } if (lead === null) lead = 12; }
        runs.push({ back, side, seed, done, t: done ? r2(t) : null, leg: k, caught, minGap: r2(minGap), gapAtEnd, lead, stuck, end: [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z)] });
      }
      rows.push({ name, legs: legs.length, runs });
    }
    return rows;
  }, R);
  require('fs').writeFileSync(out, JSON.stringify(res, null, 1));
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
  for (const r of res) {
    const ok = r.runs.filter(x => x.done), caught = r.runs.filter(x => x.caught !== null);
    console.log(`${r.name}\n   最後まで ${ok.length}/${r.runs.length}・途中で追い付かれた ${caught.length}/${r.runs.length}` +
      (caught.length ? `（${med(caught.map(x => x.caught))} 秒ごろ）` : '') +
      (ok.length ? `・所要 中央 ${med(ok.map(x => x.t))} 秒・着いた時の差 中央 ${med(ok.map(x => x.gapAtEnd))} m・着いてからの先行 中央 ${med(ok.map(x => x.lead))} 秒（最短 ${Math.min(...ok.map(x => x.lead))}）` : '') +
      (ok.length < r.runs.length ? `\n   止まった区間 ${JSON.stringify(r.runs.filter(x => !x.done).map(x => x.leg))} 例 ${JSON.stringify(r.runs.find(x => !x.done).end)}` : ''));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
