// 武器箱の置き場を測る（12/12、docs/WEAPON_DROPS_2026-12-12.md）。
// 経路の点から人の位置を N 通り選び、走っている向きを乱数で決めて、箱を 3 つ（SG → SMG → MG）落とす。
// 落ちた所までの「道のり」（よじ登れる 3.25 m までの経路）・直線・進む向きとの角度を、前（?drops=old）と今で比べる。
//   node tools/drop-reach.cjs [index.html|temple.html] [難易度=hard] [N=60]
const path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const PAGE = process.argv[2] || 'index.html', DIFF = process.argv[3] || 'hard', N = +(process.argv[4] || 60);
const dir = path.resolve(__dirname, '..'), port = process.env.PORT || '18877';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore', cwd: dir });
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const run = async (query, need) => {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 270 } });
    await ctx.addInitScript(() => { window.__hold = true; });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(180000);
    await page.goto(`http://127.0.0.1:${port}/${PAGE}?lang=ja&paraglider=0&campRush=0&${query}`);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    await page.locator(`#homeDifficulty [data-difficulty="${DIFF}"]`).first().click();
    await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    if (process.env.TRACE) console.error('playing', query);
    page.on('pageerror', e => console.error('pageerror', e.message));
    const out = await page.evaluate(async ({ N, need }) => {
      const { routeDistances } = await import('./weapon-drops.js?measure');
      const g = __skyInternals, c = g.c, nav = __game.NAV, wd = skyWeaponDrops;
      const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {};
      let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
      const realRandom = Math.random; Math.random = rnd;
      wd.reset(); wd.placePickups(c.pos);
      const ids = wd.candidateIds(), rows = [];
      for (let k = 0; k < N; k++) {
        const n = nav.nodes[ids[Math.floor(rnd() * ids.length)]], a = rnd() * Math.PI * 2;
        c.pos.set(n.x, n.y, n.z); c.vel.set(Math.cos(a) * 6, 0, Math.sin(a) * 6);
        wd.reset(); wd.placePickups(c.pos);
        if (need) { g.U.gunOn = true; g.Et.ammo = 0; g.Et.reserve = 0; }
        const here = __game.nodeAt(n.x, n.y + .1, n.z), route = routeDistances(nav, here, 400);
        for (let j = 0; j < 3; j++) {
          wd.spawnNow(); const d = wd.lastDrop(); if (!d) { rows.push({ weapon: '-', none: true }); continue; }
          const p = nav.nodes[d.id], dx = p.x - n.x, dz = p.z - n.z, flat = Math.hypot(dx, dz);
          rows.push({ weapon: d.weapon, flat, route: route[d.id], up: p.y - n.y, cos: (dx * Math.cos(a) + dz * Math.sin(a)) / (flat || 1) });
        }
      }
      Math.random = realRandom;
      return rows;
    }, { N, need });
    await ctx.close();
    return out;
  };
  const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
  const table = (name, rows) => {
    for (const w of ['SG', 'SMG', 'MG']) {
      const r = rows.filter(x => x.weapon === w), ok = r.filter(x => isFinite(x.route));
      console.log(`${name}\t${w}\tn=${r.length}\t直線 ${med(r.map(x => x.flat)).toFixed(1)} m\t道のり 中央 ${med(ok.map(x => x.route)).toFixed(1)} m・9割 ${[...ok.map(x => x.route)].sort((a, b) => a - b)[Math.floor(ok.length * .9)]?.toFixed(1)} m\t登れない ${(100 * (r.length - ok.length) / r.length).toFixed(0)}%\t前方(±60°) ${(100 * r.filter(x => x.cos > .5).length / r.length).toFixed(0)}%\t高さの差 ${med(r.map(x => x.up)).toFixed(1)} m`);
    }
    console.log(`${name}\t置けなかった ${rows.filter(x => x.none).length}/${rows.length}`);
  };
  try {
    table('前', await run('drops=old', false));
    table('今', await run('', false));
    table('今・弾切れ', await run('', true));
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
