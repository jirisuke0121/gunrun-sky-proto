// 西 → 東の 1 本を、入り方をばらつかせて何回も走る（入口の横ずれ ±0.6 m・向き ±10°・踏み切り 縁の 0.4〜1.6 m 手前）
//   node tools/flow/robust.cjs "" 24 1      ／   node tools/flow/robust.cjs "&flow=1" 24 1   （最後の 1 を 0 にすると、ばらつきなし）
// 乱数は自前で固定。同じ回数なら、前後で同じ入り方になる（技の数が違うと、その後ろはずれる）。走者は着地がずれても別の道を選ばないので、人より厳しく出る。
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const Q = process.argv[2] || '', RUNS = +process.argv[3] || 24, NOISE = +(process.argv[4] || 1);
(async () => {
  const S = JSON.parse(fs.readFileSync(__dirname + '/spine-old-town.json')); let ch = S.tricks;
  if (/flow=1/.test(Q)) ch.splice(S.trench.at, 0, S.trench.trick);   // 橋の溝（flow-links.js）があるときは、溝を跳ぶ技を 1 つ足す
  const { page, close } = await open({ page: 'index.html', query: Q, port: 8970, difficulty: 'normal', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/lib.js' });
  const res = await page.evaluate(({ ch0, RUNS, NOISE }) => { const { g, c, K, yawTo, reset, quiet, jump, floorAt } = F; let seed = 12345; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), sym = () => rnd() * 2 - 1; const out = [];
    for (let r = 0; r < RUNS; r++) { const ch = ch0.map(t => { const off = sym() * .6 * NOISE, a = sym() * .175 * NOISE, ca = Math.cos(a), sa = Math.sin(a); return { ...t, way: t.way.slice(), A2: [t.A[0] - t.u[1] * off, t.A[1], t.A[2] + t.u[0] * off], u2: [t.u[0] * ca - t.u[1] * sa, t.u[0] * sa + t.u[1] * ca], ahead: NOISE ? .4 + rnd() * 1.2 : .9 }; });
      const t0 = ch[0]; let back = 0; while (back < 3 && floorAt(t0.A[0] - t0.u[0] * (back + .5), t0.A[2] - t0.u[1] * (back + .5), t0.A[1], .3) != null) back += .5;
      reset(t0.A[0] - t0.u[0] * back, t0.A[1], t0.A[2] - t0.u[1] * back, yawTo(...t0.u));
      let k = 0, phase = 'approach', i = 0, ph0 = 0, jumped = 0, air = 0, yaw = yawTo(...t0.u), where = null, miss = [];
      const turn = (target, rate) => { const d = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)); yaw += Math.max(-rate, Math.min(rate, d)); };
      for (; i < 60 * 45 && k < ch.length; i++) { const t = ch[k]; quiet(); K.KeyW = true;
        const dx = t.A2[0] - c.pos.x, dz = t.A2[2] - c.pos.z, d = Math.hypot(dx, dz), pr = -(dx * t.u[0] + dz * t.u[1]);
        if (phase === 'approach') { while (t.way.length > 1 && Math.hypot(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z) < .9) t.way.shift();
          if ((d < .7 || (pr > -.3 && d < 1.6)) && Math.abs(c.pos.y - t.A[1]) < 1) { phase = 'do'; ph0 = i; jumped = 0; air = 0; } else if (t.way.length > 1) turn(yawTo(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z), .2); else turn(yawTo(dx, dz), .2); }
        if (phase === 'do') { turn(yawTo(...t.u2), .2); if (t.cls === 'U') { if (c.onGround && c.pos.y < t.B[1] - .3 && jumped < 4) { jump(); jumped++; } } else if (!jumped && c.onGround && floorAt(c.pos.x + t.u[0] * t.ahead, c.pos.z + t.u[1] * t.ahead, c.pos.y, .5) == null) { jump(); jumped++; } }
        c.yaw = yaw; g.advance(1 / 60);
        if (phase === 'do') { if (!c.onGround) air++; if (c.onGround && c.state === 'normal' && (t.cls === 'U' ? c.pos.y >= t.B[1] - .45 && c.pos.y - t.A[1] > .3 : jumped && air >= 4)) {
            if (t.land && (Math.abs(c.pos.y - t.land[1]) > .7 || Math.hypot(c.pos.x - t.land[0], c.pos.z - t.land[2]) > 3)) miss.push([k, [+c.pos.x.toFixed(1), +c.pos.y.toFixed(1), +c.pos.z.toFixed(1)]]);
            k++; phase = 'approach'; ph0 = i; } }
        if (i - ph0 > 240) { where = [k, phase, [+c.pos.x.toFixed(1), +c.pos.y.toFixed(1), +c.pos.z.toFixed(1)], c.state]; break; } }
      for (const q of Object.keys(K)) K[q] = false; out.push({ ok: k >= ch.length, sec: +(i / 60).toFixed(1), where, miss }); }
    return out; }, { ch0: ch, RUNS, NOISE });
  const okN = res.filter(r => r.ok).length, secs = res.filter(r => r.ok).map(r => r.sec).sort((a, b) => a - b);
  console.log(Q || '(既定)', 'ばらつき', NOISE, '完走', okN + '/' + RUNS, '秒', secs[0], secs[secs.length >> 1], secs[secs.length - 1]);
  const by = {}; for (const r of res) if (!r.ok) { const k = r.where[0]; (by[k] = by[k] || []).push(r.where[1][0] + ' ' + r.where[2].join(',') + ' ' + r.where[3]); }
  for (const [k, v] of Object.entries(by)) console.log('  切れた', +k + 1, '番め', ch[k].kind, JSON.stringify(ch[k].A), '×' + v.length, v.slice(0, 4).join(' | '));
  const ms = {}; for (const r of res) for (const [k, p] of r.miss) (ms[k] = ms[k] || []).push(p.join(','));
  for (const [k, v] of Object.entries(ms)) console.log('  着地が別の所', +k + 1, '番め', ch[k].kind, JSON.stringify(ch[k].A), '×' + v.length, v.slice(0, 4).join(' | '));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
