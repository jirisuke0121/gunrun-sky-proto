// はしごを降りる・ジップの行き先を選ぶボタン（escape-routes.js）が、スマホ・タブレットのどの大きさでも、ほかのボタンに重ならないこと（12/29、docs/TRAP_SPOTS_2026-12-29.md の 5 章）。
// 前は画面下の中央で、道具のボタンの上に載っていた：はしごの上に居る間、分身は全部隠れ、緊急退避・衝撃玉は端が隠れて、押すとはしごを降りていた。
//   node bench/route-buttons-browser.cjs [index.html|temple.html]
const { open } = require('../tools/temple/harness.cjs');
const only = process.argv[2]; let ok = true; const check = (v, m) => { console.log((v ? 'ok  ' : 'NG  ') + m); ok &&= v; };
const SIZES = [[640, 320], [667, 375], [740, 360], [812, 375], [844, 390], [932, 430], [1024, 768], [390, 844]];
(async () => { let port = +(process.env.PORT || 8958);
  for (const page of only ? [only] : ['index.html', 'temple.html']) { const g = await open({ page, port: port++, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: '&paraglider=0&manualFire=1&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&trap=0' });
    try { const at = await g.page.evaluate(() => { const g = __game, c = g.P, R = g.debug.renderer; R.render = () => {}; R.clear = () => {}; Object.assign(g.S, { sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        __skyInternals.U.gunOn = true; __skyInternals.U.reserveAmmo = 24; const bar = document.getElementById('escapeRouteActions'), down = document.getElementById('tLadderDown');
        // はしごの上（縁から 0.7 m 内側）に立って、ボタンが出る所を 1 つ選ぶ
        window.__stand = L => { g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.t = 30; g.GAME.over = false; c.life = 3; c.state = 'normal'; c.ladder = null; c.ladderDescending = false; g.placeAt({ x: L.x - L.nx * .7, y: L.y1 + .01, z: L.z - L.nz * .7, yaw: Math.atan2(L.nx, L.nz) }); c.vel.set(0, 0, 0); for (let i = 0; i < 12; i++) { c.invuln = 1e9; g.frameOnce(1 / 60); } return !bar.hidden && !down.hidden && c.state === 'normal'; };
        const k = g.LADDERS.findIndex(L => window.__stand(L)); return k; });
      check(at >= 0, page + '：はしごの上でボタンが出る（はしご ' + at + '）'); if (at < 0) continue;
      const bad = [];
      for (const [w, h] of SIZES) { await g.page.setViewportSize({ width: w, height: h }); await g.page.waitForTimeout(250);
        const hit = await g.page.evaluate(at => { window.__stand(__game.LADDERS[at]); const bar = document.getElementById('escapeRouteActions'), vis = e => { const s = getComputedStyle(e), q = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && q.width > 4; }, out = [];
          const others = [...document.querySelectorAll('#skillDock button,#tJump,#tSlide,#tFire,#ammoBox,.ammo,#autoDodgeGauge,#stick,.stick,#skyMinimap')].filter(e => vis(e) && !bar.contains(e)), kids = [...bar.children], was = kids.map(e => e.hidden), W = document.getElementById('app').getBoundingClientRect();
          const look = name => { let n = 0; for (const b of kids.filter(vis)) { n++; const p = b.getBoundingClientRect(); if (p.left < W.left || p.right > W.right || p.top < W.top || p.bottom > W.bottom) out.push(name + '：画面の外'); for (const e of others) { const q = e.getBoundingClientRect(), x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (x > 1 && y > 1) out.push(name + '：' + (e.id || e.className) + ' に ' + Math.round(x) + '×' + Math.round(y)); } } if (!n) out.push(name + '：ボタンが無い'); return n; };
          look('はしご'); if (kids.length > 2) { kids.forEach((e, i) => e.hidden = !(i === 1 || i === 2)); look('ジップ 2 つ'); kids.forEach((e, i) => e.hidden = was[i]); } return { out, n: others.length }; }, at);
        if (hit.n < 6) bad.push(w + '×' + h + '：比べるボタンが ' + hit.n + ' 個しか無い'); bad.push(...hit.out.map(t => w + '×' + h + ' ' + t)); }
      check(!bad.length, page + '：' + SIZES.length + ' つの大きさで、ほかのボタンに重ならない ' + bad.slice(0, 6).join(' / '));
      // 本物のタッチ：はしごの上でも、分身を押せば分身が出る／はしごのボタンを押せば降りる
      await g.page.setViewportSize({ width: 844, height: 390 }); await g.page.waitForTimeout(250);
      const tap = async id => { const p = await g.page.evaluate(([id, at]) => { window.__stand(__game.LADDERS[at]); const q = document.getElementById(id).getBoundingClientRect(); window.__got = null; const d = document.getElementById(id); d.addEventListener('pointerdown', () => window.__got = id, { once: true, capture: true }); return [q.left + q.width / 2, q.top + q.height / 2]; }, [id, at]); await g.page.touchscreen.tap(p[0], p[1]); await g.page.waitForTimeout(80); return g.page.evaluate(() => ({ got: window.__got, state: __game.P.state, down: !!__game.P.ladderDescending })); };
      for (const id of ['tDecoy', 'tRescue', 'tFlash']) { const r = await tap(id); check(r.got === id && !r.down, page + '：はしごの上で ' + id + ' の真ん中を押すと、そのボタンに届く ' + JSON.stringify(r)); }
      const r = await tap('tLadderDown'); check(r.got === 'tLadderDown' && r.down && r.state === 'ladder', page + '：「梯子で降りる」を押すと降り始める ' + JSON.stringify(r));
      const err = g.errors.filter(e => !/404|Failed to load/.test(String(e))); check(!err.length, page + '：エラーなし ' + err.slice(0, 2).join(' / ')); } finally { await g.close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
