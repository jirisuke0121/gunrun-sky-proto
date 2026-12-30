// 足踏みを数える（2026-12-30、docs/SNAG_PASS_2026-12-28.md の 2 章の 5）：物の角へ斜めに走り込んだとき、速さは出ているのに位置が進まない所。
//   角をよける処理（corner-slip.js）が押し出した分を、次のコマの走りが戻していた。probe.cjs・edges.cjs は速さで「止まった」を数えるので、この形は見えない。
//   node tools/stuck/tread.cjs [出力.json]     ROOT=<前の版>・PAGE=temple.html・Q='&slipThrough=0'・V=9.4（走る速さ）・AXIS=x（横が塞がれる角。既定は奥）
//   既定は「角のすぐ脇（0.75 m 以内）が別の壁で行き止まり」の角だけ（旧市街 201・寺 302）。ALL=1 で全部の角（PART=0/3 で分けて並べる。SNAG_PORT も変える）。
//   角ごとに 4 つの角度（20・35・50・62°）× 3 つのずれ（−0.3・0・0.3 m）で 1.3 秒走らせる。戸は開けておく。
//   抜け道が 0.6〜1.25 m 横にある内側の角へは、ほぼまっすぐ（3・6・10°、奥の壁の側へ倒して）も走らせ、終わりの 0.5 秒で 0.25 m 進まない「震え」を数える（速さはほぼ 0 と出る）。INNER=1 でこれだけ（10 秒）。
//   FLANK=1：階段の横腹（足もとに 0.42 m までの段が 2 つ以上並ぶ所）。本編の 1 歩（moveBody）を 5 cm おきに当てて、上がれる高さなのに壁と読まれる所を拾い、
//            そこへ 5 つの向き（0・±8・±25°）で走り込む。足踏みと、止まった走りを数える（直しは corner-slip.js の climb）。
const fs = require('fs'), E = process.env, out = process.argv[2];
async function flank(page, t0) {
  const found = await page.evaluate(() => { const s = __skyInternals, c = __game.P, r = .32, out = [], seen = new Set(), solid = b => !b.off && b.solid !== false; let all = 0;
    const under = (x, z, y) => s.near(x - r, z - r, x + r, z + r).filter(b => solid(b) && x + r > b.minX && x - r < b.maxX && z + r > b.minZ && z - r < b.maxZ && b.maxY > y + .01 && b.minY < y + 1.7);
    for (const b of s.jn) { if (!solid(b)) continue; for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a0 = nx ? b.minZ : b.minX, a1 = nx ? b.maxZ : b.maxX;
      for (let a = a0 - .2; a <= a1 + .2; a += .05) { const x = nx ? (nx > 0 ? b.maxX + r + .01 : b.minX - r - .01) : a, z = nz ? (nz > 0 ? b.maxZ + r + .01 : b.minZ - r - .01) : a;
        for (const f of s.near(x, z, x, z)) { if (!solid(f) || !(x > f.minX && x < f.maxX && z > f.minZ && z < f.maxZ)) continue; const y = f.maxY; if (!(b.maxY > y + .01 && b.maxY <= y + .42) || !s.oe(x, y + .002, z, r, 1.7)) continue;
          const hit = under(x - nx * .06, z - nz * .06, y), top = Math.max(...hit.map(q => q.maxY)); if (hit.length < 2 || top > y + .42 || !s.oe(x - nx * .06, top + .002, z - nz * .06, r, 1.7)) continue;
          all++; c.pos.set(x, y + .001, z); c.vel.set(0, 0, 0); c.onGround = true; c.h = 1.7; const q = s.moveBody(-nx * .05, -nz * .05); if (!(nx ? q.hitX : q.hitZ)) continue;   // 本編の 1 歩で上がれた
          const k = [x, y, z, nx, nz].map(v => v.toFixed(1)).join(); if (!seen.has(k)) { seen.add(k); out.push([x, y, z, -nx, -nz]); } } } } }
    return { out, all }; }), sites = found.out;
  const res = []; let runs = 0;
  for (let k = 0; k < sites.length; k += 40) { const r = await page.evaluate(list => { const g = __game, s = __skyInternals, c = g.P, out = [], dt = 1 / 60, r2 = v => Math.round(v * 100) / 100, key = t => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' })); let n = 0;
      for (const [x, y, z, nx, nz] of list) for (const deg of [-25, -8, 0, 8, 25]) { const a = deg * Math.PI / 180, dx = nx * Math.cos(a) - nz * Math.sin(a), dz = nz * Math.cos(a) + nx * Math.sin(a), X = x - dx * .7, Z = z - dz * .7, yaw = Math.atan2(-dx, -dz); if (!s.oe(X, y + .05, Z, .32, 1.6)) continue;
        window.__put(X, y + .02, Z, yaw); n++; key('keydown'); const at = []; let tread = 0, still = 0, where = null;
        for (let i = 0; i < 48; i++) { g.advance(dt); if (c.state === 'normal') c.yaw = yaw; at.push([c.pos.x, c.pos.z]); if (i < 14 || !c.onGround || c.state !== 'normal') continue;
          if (Math.hypot(c.pos.x - at[i - 10][0], c.pos.z - at[i - 10][1]) < .1) { if (Math.hypot(c.vel.x, c.vel.z) > 1) tread += dt; else still += dt; where ||= [c.pos.x, c.pos.y, c.pos.z].map(r2); } }
        key('keyup'); if (tread + still > .15) out.push({ at: [x, y, z].map(r2), dir: [dx, dz].map(r2), tread: r2(tread), still: r2(still), where }); }
      return { out, n }; }, sites.slice(k, k + 40)); res.push(...r.out); runs += r.n; }
  if (out) fs.writeFileSync(out, JSON.stringify(res)); const by = {}; for (const q of res) (by[q.where.map(v => Math.round(v)).join()] ||= []).push(q);
  console.log(`${E.PAGE || 'index.html'} 階段の横腹 ${found.all} 点のうち壁と読まれる ${sites.length}・走り ${runs}・足踏み ${res.filter(r => r.tread > .1).length}・止まる ${res.filter(r => r.still > .15).length}（${Object.keys(by).length} か所）・${(Date.now() - t0) / 1000 | 0} 秒`);
  for (const [k, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length).slice(0, 30)) console.log('  ', k, `${l.length} 回`, JSON.stringify(l[0]));
}
(async () => {
  const { open } = require('./probe.cjs'), { chromium } = require('playwright'), t0 = Date.now(), X = E.AXIS === 'x', { browser, server, page } = await open(chromium, '&bigLap=0&pack=0&paraglider=0' + (E.Q || ''));
  try {
    await page.evaluate(V => { const g = __game; g.debug.renderer.render = g.debug.renderer.clear = () => {}; for (const b of __skyInternals.jn) if (b.type === 'door') b.off = true; if (V) g.U.sprintSpeed = V; }, +E.V || 0);
    // 角を拾う：u＝角の並ぶ向き・w＝塞がれる向き（AXIS=x なら u が z、w が x）
    const sites = await page.evaluate(X => { const s = __skyInternals, r = .32, out = [], seen = new Set(), solid = b => !b.off && b.solid !== false, free = (u, y, w) => X ? s.oe(w, y + .03, u, r, 1.7) : s.oe(u, y + .03, w, r, 1.7);
      const floors = (u, w) => { const x = X ? w : u, z = X ? u : w; return [...new Set(s.jn.filter(b => solid(b) && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY > -6 && b.maxY < 20).map(b => +b.maxY.toFixed(2)))]; };
      for (const b of s.jn) { if (!solid(b)) continue; const [u0, u1, w0, w1] = X ? [b.minZ, b.maxZ, b.minX, b.maxX] : [b.minX, b.maxX, b.minZ, b.maxZ]; if (w1 - w0 < .1) continue;
        for (const su of [1, -1]) for (const sw of [1, -1]) { const u = (su > 0 ? u1 : u0) + su * (r + .01), w = (sw > 0 ? w0 : w1) - sw * (r + .01);   // 角の外側ぎりぎり
          for (const y of floors(u, w)) { if (b.maxY < y + .45 || b.minY > y + 1.6 || !free(u + su * .02, y, w) || !free(u + su * .02, y, w + sw * .5) || !free(u + su * .02, y, w + sw * .9)) continue;
            let pocket = 0; for (let o = .04; o <= 1.4 && free(u - su * o, y, w); o += .04) pocket = o;   // 角の内側へ横に入れる幅
            const k = [u, y, w, su, sw].map(v => v.toFixed(1)).join(); if (!seen.has(k)) { seen.add(k); out.push({ u, y, w, su, sw, pocket }); } } } }
      return out; }, X);
    if (E.FLANK) { await flank(page, t0); return; }
    const [part, parts] = (E.PART || '0/1').split('/').map(Number), use = (E.ALL ? sites : sites.filter(q => q.pocket <= .75)).filter((_, i) => !E.INNER && i % parts === part), res = []; let runs = 0, straight = 0; const inner = sites.filter(q => q.pocket >= .6 && q.pocket <= 1.25).filter((_, i) => i % parts === part), shook = [];
    for (let k = 0; k < inner.length; k += 40) { const r = await page.evaluate(({ list, X }) => { const g = __game, s = __skyInternals, c = g.P, out = [], r2 = v => Math.round(v * 100) / 100, key = t => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' })); let n = 0;
        for (const q of list) for (const deg of [3, 6, 10]) { const a = deg * Math.PI / 180, du = -q.su * Math.sin(a), dw = q.sw * Math.cos(a), u = q.u - q.su * (q.pocket - .06) - du * 1.2, w = q.w - dw * 1.2, [x, z, dx, dz] = X ? [w, u, dw, du] : [u, w, du, dw], yaw = Math.atan2(-dx, -dz);
          if (!s.oe(x, q.y + .05, z, .32, 1.7)) continue; window.__put(x, q.y + .02, z, yaw); n++; key('keydown'); let from = null;
          for (let i = 0; i < 90; i++) { g.advance(1 / 60); if (c.state === 'normal') c.yaw = yaw; if (i === 59) from = [c.pos.x, c.pos.z]; }
          key('keyup'); if (c.onGround && c.state === 'normal' && Math.abs(c.pos.y - q.y) < .15 && Math.abs((X ? c.pos.x : c.pos.z) - q.w) < .4 && Math.hypot(c.pos.x - from[0], c.pos.z - from[1]) < .25) out.push({ corner: X ? [q.w, q.y, q.u].map(r2) : [q.u, q.y, q.w].map(r2), deg, pocket: r2(q.pocket), where: [c.pos.x, c.pos.y, c.pos.z].map(r2), dir: [dx, dz].map(r2) }); }
        return { out, n }; }, { list: inner.slice(k, k + 40), X }); shook.push(...r.out); straight += r.n; }
    for (let k = 0; k < use.length; k += 20) { const r = await page.evaluate(({ list, X }) => { const g = __game, s = __skyInternals, c = g.P, out = [], dt = 1 / 60, r2 = v => Math.round(v * 100) / 100, key = t => dispatchEvent(new KeyboardEvent(t, { code: 'KeyW' })); let n = 0;
        for (const q of list) for (const deg of [20, 35, 50, 62]) for (const off of [-.3, 0, .3]) { const a = deg * Math.PI / 180, du = -q.su * Math.sin(a), dw = q.sw * Math.cos(a), u = q.u + q.su * off - du * 1.3, w = q.w - dw * 1.3, [x, z, dx, dz] = X ? [w, u, dw, du] : [u, w, du, dw], yaw = Math.atan2(-dx, -dz);
          if (!s.oe(x, q.y + .05, z, .32, 1.7)) continue; window.__put(x, q.y + .02, z, yaw); n++; key('keydown'); const at = []; let tread = 0, where = null;
          for (let i = 0; i < 80; i++) { g.advance(dt); if (c.state === 'normal') c.yaw = yaw; at.push([c.pos.x, c.pos.z]); if (i < 16 || !c.onGround || c.state !== 'normal') continue;
            if (Math.hypot(c.pos.x - at[i - 12][0], c.pos.z - at[i - 12][1]) < .1 && Math.hypot(c.vel.x, c.vel.z) > 2.5) { tread += dt; where ||= [c.pos.x, c.pos.y, c.pos.z].map(r2); } }
          key('keyup'); if (tread > .1) out.push({ corner: X ? [q.w, q.y, q.u].map(r2) : [q.u, q.y, q.w].map(r2), deg, off, tread: r2(tread), where, dir: [dx, dz].map(r2) }); }
        return { out, n }; }, { list: use.slice(k, k + 20), X }); res.push(...r.out); runs += r.n; }
    if (out) fs.writeFileSync(out, JSON.stringify({ res, shook })); const at = [...new Set(res.map(r => r.corner.join()))], pins = [...new Set(shook.map(r => r.corner.join()))];
    console.log(`${E.PAGE || 'index.html'} 内側の角（抜け道が 0.6〜1.25 m 横）${inner.length}・ほぼまっすぐの走り ${straight}・進まない ${shook.length}（角 ${pins.length} か所）`); for (const k of pins.slice(0, 20)) { const l = shook.filter(r => r.corner.join() === k); console.log('   ', k, `${l.length} 回・抜け道まで ${l[0].pocket} m・止まる所 ${l[0].where}・向き ${l[0].dir}`); }
    if (!E.INNER) console.log(`${E.PAGE || 'index.html'} 角 ${use.length}/${sites.length}・走り ${runs}・足踏み ${res.length}（角 ${at.length} か所・合わせて ${res.reduce((n, r) => n + r.tread, 0).toFixed(1)} 秒）・${(Date.now() - t0) / 1000 | 0} 秒`);
    for (const k of at) { const l = res.filter(r => r.corner.join() === k); console.log('  ', k, `${l.length} 回・最長 ${Math.max(...l.map(r => r.tread))} 秒・止まる所 ${l[0].where}・向き ${l[0].dir}`); }
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
