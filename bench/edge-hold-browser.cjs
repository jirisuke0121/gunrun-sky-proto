// 縁ぎりぎりに降りても動けるか（12/29、edge-assist.js の reach、docs/TRAP_SPOTS_2026-12-29.md 2 章）。体は載っているのに、縁の見張りの幅では床が無い 6 cm の帯に立たせ、
// 内側・縁に沿う向き・外側へ本物の入力（W）で倒す。壁と縁が出会う角では、壁と外へ斜めに倒す（12/29：壁の下の床を続きと数えて、縁から押し出されて落ちていた）。node bench/edge-hold-browser.cjs [index.html|temple.html] [&edgeHold=0]     2 つめを付けると前の動き（落ちるのが正しい）
const { open } = require('../tools/temple/harness.cjs');
const only = process.argv[2], query = process.argv[3] || ''; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
(async () => { let port = +(process.env.PORT || 8953);
  for (const page of only ? [only] : ['index.html', 'temple.html']) { const g = await open({ page, port: port++, difficulty: 'normal', query: '&manualFire=1&paraglider=0&campRush=0&returnRush=0&loopRush=0&pack=0&gapAuto=0&autoJump=0&help=0' + query });
    try { const r = await g.page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false, autoFire: false });
        for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const rng = s => { let v = s; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); }, mix = rng(11);
        const floorIn = (x, y, z, r) => [...I.near(x - r, z - r, x + r, z + r)].some(b => !b.off && b.solid !== false && b.maxY >= y - .45 && b.maxY <= y + .42 && x - r < b.maxX && x + r > b.minX && z - r < b.maxZ && z + r > b.minZ);
        // 縁の 4 辺：箱の端から 0.29 m 外（体は 3 cm だけ載る）。内側 2 m は平らで空いている・外側は 1 m 以上低い
        const order = I.jn.map((b, i) => [mix(), b]).sort((a, b) => a[0] - b[0]).map(v => v[1]), spots = [];
        for (const b of order) { if (spots.length >= 40) break; if (b.off || b.solid === false || b.type === 'mono' && b.maxY > 60 || b.maxY < -3 || b.maxX - b.minX < 2.6 || b.maxZ - b.minZ < 2.6) continue;
          const y = b.maxY, mx = (b.minX + b.maxX) / 2, mz = (b.minZ + b.maxZ) / 2, sides = [[1, 0, b.maxX, mz], [-1, 0, b.minX, mz], [0, 1, mx, b.maxZ], [0, -1, mx, b.minZ]], [ox, oz, ex, ez] = sides[Math.floor(mix() * 4)];
          const x = ex + ox * .29, z = ez + oz * .29; if (floorIn(x, y, z, .262) || !I.oe(x, y + .02, z, .32, 1.75) || !I.oe(x + ox * .7, y - .9, z + oz * .7, .3, 1)) continue;
          let flat = true; for (let k = .4; k <= 2.4 && flat; k += .2) { const px = x - ox * k, pz = z - oz * k; flat = I.oe(px, y + .02, pz, .32, 1.75) && !I.oe(px, y - .1, pz, .1, .09); } if (!flat) continue;
          if ([.8, -.8].some(s => !I.oe(x + oz * s, y + .02, z - ox * s, .32, 1.75) || !floorIn(x + oz * s, y, z - ox * s, .315))) continue;
          spots.push({ x, y, z, ox, oz }); }
        const out = [], push = (s, dx, dz, sec) => { g.zombies.length = 0; g.GAME.spawnT = 1e9; g.GAME.t = 5; c.life = 3; c.state = 'normal'; const yaw = Math.atan2(-dx, -dz); g.placeAt({ x: s.x, y: s.y + .01, z: s.z, yaw }); c.vel.set(0, 0, 0); c.jumpBuf = 0;
          for (let i = 0; i < 4; i++) g.advance(1 / 60); const from = c.pos.clone(), stood = c.onGround && Math.abs(c.pos.y - s.y) < .06; g.keys.KeyW = true; let floor = c.pos.y, drop = 0, far = 0;
          for (let i = 0; i < sec * 60; i++) { c.yaw = yaw; g.advance(1 / 60); if (c.state === 'ledge') { floor = -99; drop = 0; } else if (c.onGround) floor = c.pos.y; else drop = Math.max(drop, floor - c.pos.y); far = Math.max(far, Math.hypot(c.pos.x - from.x, c.pos.z - from.z)); } g.keys.KeyW = false; return { stood, far: +far.toFixed(2), drop: +drop.toFixed(2) }; };   // drop＝宙に落ちた高さ（段を歩いて降りるのは数えない）
        for (const s of spots) { const T = [s.oz, -s.ox]; out.push({ at: [s.x, s.y, s.z].map(v => +v.toFixed(2)).join(','), box: 1,
          into: push(s, -s.ox, -s.oz, .6), slant: push(s, -s.ox * .5 + T[0] * .87, -s.oz * .5 + T[1] * .87, .6), along: push(s, T[0], T[1], .4), off: push(s, s.ox, s.oz, .8) }); }
        // 壁と縁が出会う角：縁の最後の 3 cm に載って、すぐ先（1.3 m まで）に壁がある所
        const corners = [], seen = new Set(), known = [[14.33, 0, 1.79, -1, .4], [-17.29, 0, 8.33, -.4, -1], [-37.17, 13.1, -2.89, -1, -1.8]];
        for (const b of order) { if (corners.length >= 40) break; if (b.off || b.solid === false || b.type === 'rail' || b.maxY < -6 || b.maxY > 16 || b.maxX - b.minX < .8 || b.maxZ - b.minZ < .8) continue; const y = b.maxY;
          for (let k = 0; k < 4 && corners.length < 40; k++) { const alongX = k > 1, o = [[-1, 0], [1, 0], [0, -1], [0, 1]][k], lo = alongX ? b.minX : b.minZ, hi = alongX ? b.maxX : b.maxZ; let got = false;
            for (let s = lo + .33; s <= hi - .3 && !got; s += .4) { const x = alongX ? s : k ? b.maxX + .29 : b.minX - .29, z = alongX ? (k === 2 ? b.minZ - .29 : b.maxZ + .29) : s; if (!I.oe(x, y + .02, z, .32, 1.75) || floorIn(x, y, z, .26)) continue;
              for (const dir of [1, -1]) { const tx = alongX ? dir : 0, tz = alongX ? 0 : dir; let d = 0; for (let q = .1; q <= 1.3 && !d; q += .1) if (!I.oe(x + tx * q, y + .5, z + tz * q, .3, 1.1)) d = q; const key = [k, dir, Math.round((x + tx * d) * 2), Math.round((z + tz * d) * 2), Math.round(y * 4)].join(); if (!d || seen.has(key)) continue; seen.add(key); got = true; corners.push({ x, y, z, tx, tz, ox: o[0], oz: o[1] }); break; } } } }
        const wall = []; for (const s of corners) for (const mix of [.4, 1, 1.8]) { const q = push(s, s.tx + s.ox * mix, s.tz + s.oz * mix, .9); wall.push({ at: [s.x, s.y, s.z].map(v => +v.toFixed(2)).join(','), dir: [s.tx + s.ox * mix, s.tz + s.oz * mix].map(v => +v.toFixed(1)).join(','), ...q }); }
        const spot = location.pathname.includes('temple') ? [] : known.map(([x, y, z, dx, dz]) => ({ at: [x, y, z].join(','), ...push({ x, y, z }, dx, dz, .9) }));
        // 体が 0.1〜0.4 mm だけ載っている所：外へ倒しても出ない（12/29：体より 4 mm 広く見ていて、すり抜けて落ちていた）
        const hair = []; for (const s of spots.slice(0, 16)) for (const mm of [.1, .4]) for (const q of [0, .6, 2]) { const h = .03 - mm / 1000; hair.push({ at: [s.x, s.y, s.z].map(v => +v.toFixed(2)).join(','), mm, q, ...push({ x: s.x + s.ox * h, y: s.y, z: s.z + s.oz * h }, s.ox + s.oz * q, s.oz - s.ox * q, .6) }); }
        return { out, wall, spot, hair }; });
      const S = r.out.filter(o => o.into.stood), stuck = k => S.filter(o => o[k].far < .5).map(o => o.at), fell = S.filter(o => o.off.drop > .6 || o.along.drop > .6);
      check(S.length >= 12 && S.length === r.out.length, page + '：縁の帯に立てた所 ' + S.length + '／' + r.out.length);
      for (const [k, name] of [['into', '内側へ'], ['slant', '斜め内側へ'], ['along', '縁に沿って']]) check(stuck(k).length === 0, page + '：' + name + '倒して動けない所 ' + stuck(k).length + ' ' + stuck(k).slice(0, 4).join(' / '));
      check(fell.length === 0, page + '：外へ・縁に沿って倒しても落ちない（落ちた ' + fell.length + '）' + fell.slice(0, 4).map(o => o.at).join(' / '));
      const W = r.wall.filter(o => o.stood), off = [...W, ...r.spot].filter(o => o.drop > .6); check(W.length >= 40 && !off.length, page + '：壁と縁の角で、壁と外へ斜めに倒しても落ちない（' + W.length + ' 回と決まった所 ' + r.spot.length + '。落ちた ' + off.length + '）' + off.slice(0, 5).map(o => o.at + ' → ' + (o.dir || '')).join(' / '));
      const H = r.hair.filter(o => o.stood), slip = H.filter(o => o.drop > .6); check(H.length >= 40 && !slip.length, page + '：体が 0.1〜0.4 mm だけ載っている所で外へ倒しても落ちない（' + H.length + ' 回。落ちた ' + slip.length + '）' + slip.slice(0, 5).map(o => o.at + ' ' + o.mm + ' mm').join(' / '));
      const bad = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!bad.length, page + '：エラーなし ' + bad.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
