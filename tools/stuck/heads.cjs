// 天井の低い所（建物・台の下）へ滑り込んで、しゃがんだまま出られなくなる所を探す。走って来ると自動のスライディングでくぐるので、向こう側へ抜けられない低い所は「しゃがんだまま止まる」になり、
// そこで跳ぶと、立った体が天井の箱に入って、エンジンが箱の上＝屋根へ乗せる（一瞬で 8 m 上へ飛ぶ）。
//   床の上を 0.5 m おきに見て「足元は通れるのに、頭の高さがふさがっている点」を拾い、16 向きから 4 m 走り込む。止まったら 1 回ジャンプも押す。
//   node tools/stuck/heads.cjs [出力.json]     ROOT=<前の版>・PAGE=temple.html・QUERY='&trap=0'・PORT=…
// 足場・階段を足したら回す（docs/TRAP_SPOTS_2026-12-29.md の 9 章）
const { open } = require((process.env.ROOT || require('path').resolve(__dirname, '../..')) + '/tools/temple/harness.cjs');
(async () => { const { page, close } = await open({ page: process.env.PAGE || 'index.html', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&fallSave=0' + (process.env.QUERY || ''), port: +(process.env.PORT || 8987), difficulty: 'normal' });
  try {
    const found = await page.evaluate(() => { const g = __game, s = __skyInternals, c = g.P, r = c.r, H = 1.75, key = (x, y, z) => [x, y, z].map(v => Math.round(v * 4)).join(), seen = new Set(), out = [], free = (x, y, z, h = H) => s.oe(x, y + .02, z, r, h - .03);
      const tops = new Map(); for (const b of s.jn) { if (b.off || b.solid === false || b.maxX - b.minX > 200) continue; for (let i = Math.floor(b.minX / 2); i <= Math.floor(b.maxX / 2); i++) for (let j = Math.floor(b.minZ / 2); j <= Math.floor(b.maxZ / 2); j++) { const k = i + ',' + j; if (!tops.has(k)) tops.set(k, []); tops.get(k).push(b); } }
      const floor = (x, y, z, up = .45, down = .45) => { let best = null; for (const b of tops.get(Math.floor(x / 2) + ',' + Math.floor(z / 2)) || []) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.maxY <= y + up && b.maxY >= y - down && (best === null || b.maxY > best)) best = b.maxY; return best; };
      for (const b of s.jn) { if (b.off || b.solid === false || b.maxX - b.minX > 200) continue; const y = b.maxY;
        for (let x = Math.ceil(b.minX * 2) / 2 - .5; x <= b.maxX + .5; x += .5) for (let z = Math.ceil(b.minZ * 2) / 2 - .5; z <= b.maxZ + .5; z += .5) {
          const k = key(x, y, z); if (seen.has(k)) continue; seen.add(k); if (x < b.minX - .3 || x > b.maxX + .3 || z < b.minZ - .3 || z > b.maxZ + .3 || !free(x, y, z, .9) || free(x, y, z)) continue;   // 足元は通れる・頭はふさがる
          for (let a = 0; a < 16; a++) { const an = a * Math.PI / 8, dx = Math.sin(an), dz = Math.cos(an); let from = null, Y = y; for (let d = .5; d <= 4; d += .5) { const X = x - dx * d, Z = z - dz * d, f = floor(X, Y, Z); if (f === null || !free(X, f, Z, .9)) break; Y = f; if (free(X, f, Z)) from = [X, f, Z]; }
            if (from && Math.hypot(from[0] - x, from[2] - z) > 1.4) out.push([...from, dx, dz, x, y, z].map(v => +v.toFixed(3))); } } }
      return out; });
    console.log('候補', found.length);
    const hits = []; for (let i = 0; i < found.length; i += 300) hits.push(...await page.evaluate(list => { const g = __game, s = __skyInternals, c = g.P, out = []; g.startGame(); Object.assign(g.S, { autoFire: false, gunOn: false, sendLog: false }); const rd = g.debug.renderer; rd.render = () => {}; rd.clear = () => {};
      const key = (t, k) => dispatchEvent(new KeyboardEvent(t, { code: k })), clear = () => { for (const q of [...s.Jt]) { q.dead = q.remove = true; } s.Jt.length = 0; };
      for (const [x, y, z, dx, dz] of list) { s.z.t = 5; c.life = 9; c.invuln = 0; const yaw = Math.atan2(-dx, -dz); clear(); g.placeAt({ x, y: y + .02, z, yaw }); window.skyIndoorAccess?.reset?.(c.pos); key('keydown', 'KeyW'); let low = 0;
        for (let k = 0; k < 132; k++) { c.yaw = yaw; clear(); g.frameOnce(1 / 60); low = c.state === 'normal' && c.h < 1.2 && Math.hypot(c.vel.x, c.vel.z) < 1.5 ? low + 1 : 0; if (low > 30) break; }
        if (low > 30) { const at = [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)); let up = 0, py = c.pos.y; key('keydown', 'Space'); for (let k = 0; k < 20; k++) { clear(); c.yaw = yaw; g.frameOnce(1 / 60); up = Math.max(up, c.pos.y - py); py = c.pos.y; if (k === 6) key('keyup', 'Space'); } out.push({ from: [x, y, z], dir: [dx, dz], at, warp: +up.toFixed(1) }); }
        key('keyup', 'KeyW'); key('keyup', 'Space'); }
      return out; }, found.slice(i, i + 300)));
    // 近い物は 1 つにまとめる
    const spots = []; for (const h of hits) { const q = spots.find(p => Math.hypot(p.at[0] - h.at[0], p.at[2] - h.at[2]) < 2.5 && Math.abs(p.at[1] - h.at[1]) < 2.5); if (q) { q.n++; q.warp = Math.max(q.warp, h.warp); } else spots.push({ ...h, n: 1 }); }
    console.log('しゃがんだまま止まる走り方', hits.length, '・場所', spots.length, '・跳ぶと屋根へ飛ぶ', spots.filter(p => p.warp > 1.2).length); for (const p of spots) console.log(JSON.stringify(p)); if (process.argv[2]) require('fs').writeFileSync(process.argv[2], JSON.stringify(hits));
  } finally { await close(); } })().catch(e => { console.error(e); process.exit(1); });
