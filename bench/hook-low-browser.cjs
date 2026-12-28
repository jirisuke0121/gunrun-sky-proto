// 軒の下の的（東の塔の下 (36.2, 5.6, −16.2)）：的に着く前に頭が上の床に当たって綱が外れても、奈落へ投げ出されず、近くの床に降りる（12/29、hook-landing.js の hookLow、docs/TRAP_SPOTS_2026-12-29.md の 7 章）。
//   node bench/hook-low-browser.cjs
//   (1) 塔の南の通りの点から掛けると、どれも床に着く   (2) ?hookLow=0 では落ちる点がある（検査が本当にその直しを見ているか）   (3) 天井の無い的（中央屋上の西の上 (−18, 9.8, 5.5)）は、切り替えで 1 mm も変わらない   (4) 途中でジャンプを押して離したら、手を出さない
const { open } = require('../tools/temple/harness.cjs');
const LOW = [36.2, 5.6, -16.2], OPEN = [-18, 9.8, 5.5];
const FROM = [[38, 0, -6, 0], [38, 0, -4, 0], [38, 0, -4, 1], [38, 0, -2, 1], [40, 0, -4, 0], [40, 0, -2, 1], [36, 0, -4, 0], [36, 0, -2, 1], [42, 2.7, 0, 0]], FREE = [[-14, 8, 9, 0], [-26, 6.4, 3, 0], [-30, 4.4, 5, 0], [-27, 0, 7, 0], [-27, 0, 12, 1], [-14, 4.2, 14, 0]];
let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const run = async (port, query) => { const { page, close, errors } = await open({ page: 'index.html', port, difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&fallSave=0' + query, viewport: { width: 640, height: 360 } });
  try { await page.addScriptTag({ path: 'tools/flow/lib.js' });
    const r = await page.evaluate(({ LOW, OPEN, FROM, FREE }) => { const { g, c, K, yawTo, reset, quiet } = F, HA = __skyInternals.hookAssist(), at = h => { const p = h.position || h.pos || h.p || h; return [p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]]; }, r2 = v => +v.toFixed(2);
      const go = (a, [x, y, z, run], letGo) => { const h = g.HOOKS.find(q => Math.hypot(...at(q).map((v, i) => v - a[i])) < .3), A = at(h), face = () => c.yaw = yawTo(A[0] - c.pos.x, A[2] - c.pos.z); reset(x, y + .02, z, yawTo(A[0] - x, A[2] - z)); const f0 = g.stats.falls || 0;
        for (let k = 0; k < (run ? 24 : 6); k++) { quiet(); face(); K.KeyW = !!run; g.advance(1 / 60); } face(); c.pitch = Math.atan2(A[1] - c.pos.y - 1.6, Math.hypot(A[0] - c.pos.x, A[2] - c.pos.z)); g.frameOnce(0);
        if (!HA.valid(h)) { K.KeyW = false; return { from: [x, y, z], miss: 1 }; } c.hookPick = h; c.hookPressed = true; let was = false, land = null, ph = 0, t = 0, free = null;
        for (let k = 0; k < 420; k++) { quiet(); if (letGo && was && c.state === 'hook' && c.hookT > .25 && !free) { c.jumpBuf = .15; free = 1; } if (c.hookPressed) g.frameOnce(1 / 60); else g.advance(1 / 60); t += 1 / 60; if (c.state === 'hook') was = true; if (free === 1 && c.state !== 'hook') free = [r2(Math.hypot(c.vel.x, c.vel.z)), !!skyHookLanding.active];
          if ((g.stats.falls || 0) > f0) { land = '落ちた'; break; } if (was && c.state !== 'hook' && c.onGround) { if (++ph > 12) { land = [c.pos.x, c.pos.y, c.pos.z].map(r2); break; } } else ph = 0; }
        for (const k of Object.keys(K)) K[k] = false; return { from: [x, y, z], run, land, t: r2(t), ...(letGo ? { free } : {}) }; };
      return { low: FROM.map(f => go(LOW, f)), open: FREE.map(f => go(OPEN, f)), let: go(LOW, [38, 0, -4, 0], true) }; }, { LOW, OPEN, FROM, FREE });
    return { ...r, errors: errors.filter(e => !/404|Failed to load/.test(String(e))) }; } finally { await close(); } };
(async () => { const port = +(process.env.PORT || 8951), [now, before] = await Promise.all([run(port, ''), run(port + 1, '&hookLow=0')]);
  check(!now.errors.length, 'エラーなし ' + now.errors.slice(0, 2).join(' / ')); const say = q => q.map(o => `${o.from}${o.run ? ' 走' : ''} → ${o.miss ? '掛からない' : o.land}`).join(' ／ '), hung = now.low.filter(o => !o.miss), fell = q => q.filter(o => o.land === '落ちた').length;
  check(hung.length >= 6 && hung.every(o => Array.isArray(o.land)), `塔の下の的：掛かった ${hung.length}/${now.low.length}・落ちた ${fell(now.low)}　${say(now.low)}`); check(fell(before.low) >= 3, `  前（?hookLow=0）は落ちた ${fell(before.low)}　${say(before.low)}`);
  check(now.open.some(o => Array.isArray(o.land)) && JSON.stringify(now.open) === JSON.stringify(before.open), `天井の無い的は前と同じ　${say(now.open)}`); check(Array.isArray(now.let.free) && !now.let.free[1] && JSON.stringify(now.let) === JSON.stringify(before.let), `途中でジャンプで離したら前と同じ（速さ ${now.let.free?.[0]}・補助 ${now.let.free?.[1] ? 'あり' : 'なし'}・${now.let.land}）`);
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
