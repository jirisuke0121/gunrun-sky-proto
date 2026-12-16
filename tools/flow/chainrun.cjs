// 洗い出した「まっすぐ続く区間」を、入力だけで通しで走って確かめる（技ごとに置き直さない）
//   node chainrun.cjs index.html town
const { open } = require('../temple/harness.cjs'); const fs = require('fs');
const PAGE = process.argv[2], TAG = process.argv[3];
(async () => {
  const A = JSON.parse(fs.readFileSync(TAG + '-an.json')); const T = A.T;
  const chains = A.chains.map((seq, n) => seq.map((j, a) => ({ A: T[j].A, B: T[j].B, u: T[j].u, cls: T[j].cls, kind: T[j].kind, T: T[j].T, way: (A.chainPaths[n][a] || []).slice() })));
  const { page, close } = await open({ page: PAGE, port: 8960, difficulty: 'normal', viewport: { width: 640, height: 360 } });
  await page.addScriptTag({ path: __dirname + '/lib.js' });
  const res = await page.evaluate(chains => chains.map(ch => {
    const { g, c, K, yawTo, reset, quiet, jump, floorAt } = F; const SP = 6, t0 = ch[0];
    let back = 0; while (back < 3 && floorAt(t0.A[0] - t0.u[0] * (back + .5), t0.A[2] - t0.u[1] * (back + .5), t0.A[1], .3) != null) back += .5;
    reset(t0.A[0] - t0.u[0] * back, t0.A[1], t0.A[2] - t0.u[1] * back, yawTo(...t0.u));
    let k = 0, phase = 'approach', i = 0, ph0 = 0, jumped = 0, air = 0, stall = 0, stallRun = 0, stalls = [], path = 0, px = c.pos.x, pz = c.pos.z, fail = null, done = [], started = -1, yaw = yawTo(...t0.u);
    const turn = (target, rate) => { const d = Math.atan2(Math.sin(target - yaw), Math.cos(target - yaw)); yaw += Math.max(-rate, Math.min(rate, d)); };
    for (; i < 60 * 40 && k < ch.length; i++) {
      const t = ch[k]; quiet(); K.KeyW = true;
      if (t.cls === 'G') { fail = '仕掛け（' + t.kind + '）の手前まで'; break; }
      const dx = t.A[0] - c.pos.x, dz = t.A[2] - c.pos.z, d = Math.hypot(dx, dz), pr = -(dx * t.u[0] + dz * t.u[1]);
      if (phase === 'approach') { while (t.way.length > 1 && Math.hypot(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z) < .9) t.way.shift();
        if ((d < .7 || (pr > -.3 && d < 1.6)) && Math.abs(c.pos.y - t.A[1]) < 1) { phase = 'do'; ph0 = i; jumped = 0; air = 0; if (started < 0) started = i; } else if (t.way.length > 1) turn(yawTo(t.way[0][0] - c.pos.x, t.way[0][2] - c.pos.z), .2); else turn(yawTo(dx, dz), .2); }
      if (phase === 'do') { turn(yawTo(...t.u), .2);
        if (t.cls === 'U') { if (c.onGround && c.pos.y < t.B[1] - .3 && jumped < 4) { jump(); jumped++; } }
        else if (!jumped && c.onGround && floorAt(c.pos.x + t.u[0] * .9, c.pos.z + t.u[1] * .9, c.pos.y, .5) == null) { jump(); jumped++; } }
      c.yaw = yaw; g.advance(1 / 60);
      const hs = Math.hypot(c.vel.x, c.vel.z); if (started >= 0) { path += Math.hypot(c.pos.x - px, c.pos.z - pz); if (hs < 3) { stall++; stallRun++; } else { if (stallRun >= 18) stalls.push([k, +(stallRun / 60).toFixed(2)]); stallRun = 0; } } px = c.pos.x; pz = c.pos.z;
      if (phase === 'do') { if (!c.onGround) air++;
        const arrived = c.onGround && c.state === 'normal' && (t.cls === 'U' ? c.pos.y >= t.B[1] - .45 && c.pos.y - t.A[1] > .3 : jumped && air >= 4);
        if (arrived) { done.push(+((i - started) / 60).toFixed(1)); k++; phase = 'approach'; ph0 = i; } }
      if (i - ph0 > 60 * 4) { fail = (phase === 'approach' ? '次の入口へ行けない' : '技が決まらない') + ' ' + (k + 1) + ' 番め ' + t.kind + ' 今 ' + [c.pos.x, c.pos.y, c.pos.z].map(v => v.toFixed(1)) + ' ' + c.state; break; }
    }
    for (const q of Object.keys(K)) K[q] = false;
    const sec = (i - started) / 60;
    return { tricks: ch.length, did: k, sec: +sec.toFixed(1), avg: +(path / Math.max(.1, sec)).toFixed(2), stall: +(stall / 60).toFixed(2), stalls, fail, done };
  }), chains);
  res.forEach((r, n) => console.log(String.fromCharCode(65 + n), JSON.stringify(r)));
  fs.writeFileSync(TAG + '-chainrun.json', JSON.stringify(res)); await close();
})().catch(e => { console.error(e); process.exit(1); });
