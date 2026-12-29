// 2026-12-04 (docs/TEMPLE_PERF_2026-12-04.md): when only the list of jammed edges changes, the field search's cost memo
// forgets only the edges that were jammed or freed. Check on all three maps that every field equals the same search
// without the memo, through a series of jams, expiries and (where the map has them) door changes.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium, devices } = require('playwright');
const port = process.env.PATH_JAMS_PORT || '8883', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const url of ['temple.html', 'index.html']) {
      const context = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 420, height: 195 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      await page.goto(base + url);
      await page.waitForFunction(() => window.__game && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      const out = await page.evaluate(() => {
        const g = __game, I = __skyInternals, S = I.searchNav, E = g.NAV.E, N = g.NAV.nodes.length;
        Object.assign(g.S, g.DEF, { sendLog: false }); g.startGame(); g.P.invuln = 1e9; window.__hold = true;
        let seed = 5; const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        const walk = []; for (let i = 0; i < E.length; i++) if (E[i].kind <= 3 && !E[i].door) walk.push(i);
        const doors = [...new Set(E.filter(e => e.door).map(e => e.door))];
        const a = new Float32Array(N), b = new Float32Array(N), A = new Uint32Array(a.buffer), B = new Uint32Array(b.buffer);
        let steps = 0, compared = 0, mismatch = 0, partial = 0; const jammed = [];
        const check = () => {
          const targets = [random() * N | 0, random() * N | 0];
          S.field(targets, S.cost, 400, a, null, S.memo());
          S.field(targets, S.cost, 400, b, null, null);
          for (let i = 0; i < N; i++) if (A[i] !== B[i]) mismatch++;
          compared += N; steps++;
        };
        check(); check();
        for (let round = 0; round < 24; round++) {
          if (round % 3 !== 2) { // jam a few walking edges (on the path or not)
            for (let k = 0; k < 4; k++) { const id = walk[random() * walk.length | 0]; g.jamNavigationEdge(id, 1e9); jammed.push(id); }
            partial++;
          } else { // free some (as if they expired)
            for (let k = 0; k < 3 && jammed.length; k++) E[jammed.splice(random() * jammed.length | 0, 1)[0]].jamT = 0;
            partial++;
          }
          if (round % 8 === 7 && doors.length) { const d = doors[round % doors.length]; d.off = !d.off; }
          check();
        }
        // 2026-12-29 (tools/path-memo-patch.py): the same through everything else that used to throw all prices away (a building entered, a new
        // run closing them again, a box or a door switched), for both searches (walkers and droppers), the leap prices and the squeeze forecast.
        const R = window.skyZombieRouting, access = window.skyIndoorAccess, rooms = access?.snapshot() || [], solids = I.jn, asks = { n: 0 }, leaps = [], live = R.leapCosts, late = [];
        E.forEach((e, i) => { if (R.owns(e)) leaps.push(i); }); let edgePrices = 0, wrong = 0, worst = 0, first = 0; const seen = new Set();
        const clock = I.ceRef, near = b => Math.min(b.maxX - b.minX, b.maxZ - b.minZ) < 6;
        const all = () => {
          const targets = [random() * N | 0], asked = { n: 0 }, count = cost => e => { asked.n++; return cost(e); };
          for (const [cost, memo] of [[S.cost, S.memo()], [S.dropCost, S.dropMemo()]]) {
            S.field(targets, count(cost), 400, a, null, memo); R.leapCosts = () => null; S.field(targets, cost, 400, b, null, null); R.leapCosts = live;
            for (let i = 0; i < N; i++) if (A[i] !== B[i]) mismatch++; compared += N;
          }
          const kept = R.leapCosts(); if (kept) for (const id of leaps) if (kept[id] === kept[id]) { edgePrices++; if (kept[id] !== R.leapCost(E[id])) wrong++; }
          steps++; return asked.n;
        };
        // Finish what the home screen prepares (home-warm.js): both answers of every building's edges. Without it `worst` counted first
        // questions, not repeated ones, and depended on how far a slow machine had got (12/29: 164 here, 5,833 of 57,148 on a CI runner).
        for (const warm of [R.warm, S.warm, R.warmRest]) for (let i = 0; warm && i < 4000 && warm(50) === false; i++);
        first = all(); all();
        for (let round = 0; round < 40; round++) {
          const kind = round % 5;
          if (kind === 0 && rooms.length) { const r = rooms[(round / 5 | 0) % rooms.length]; access.observe({ x: (r.minX + r.maxX) / 2, y: r.minY + .5, z: (r.minZ + r.maxZ) / 2 }); seen.add('room'); }
          else if (kind === 1) { let b = null; while (!b || !near(b)) b = solids[random() * solids.length | 0]; b.off = !b.off; late.push(b); seen.add('box'); }
          else if (kind === 2 && doors.length) { const d = doors[round % doors.length]; d.off = !d.off; seen.add('door'); }
          else if (kind === 3) { g.jamNavigationEdge(random() * E.length | 0, 1e9); seen.add('jam'); }
          else if (rooms.length && round % 20 === 19) { access.reset(); seen.add('reset'); }
          const from = I.ceRef(); while (I.ceRef() < from + .3) g.frameOnce(1 / 30);   // the leap prices look at the boxes four times a second
          worst = Math.max(worst, all());
        }
        for (const b of late) b.off = !b.off;
        // the forecast's tables after entering a building, against tables priced afresh
        let forecast = 0, table = 0;
        if (rooms.length) { const nav = g.NAV, fresh = window.skyChallenge.leadTables(nav), costs = g.squeezePick?.o; if (costs) { while (!window.skyChallenge.leadWarm(costs, 50)); access.observe({ x: (rooms[0].minX + rooms[0].maxX) / 2, y: rooms[0].minY + .5, z: (rooms[0].minZ + rooms[0].maxZ) / 2 });
          for (let k = 0; k < 90; k++) window.skyChallenge.leadWarm(costs, 50); for (let i = 0; i < E.length; i++) { table++; if (fresh.enemy[i] !== costs.enemyCost(E[i]) || fresh.player[i] !== costs.playerCost(E[i])) forecast++; } } }
        return { steps, compared, mismatch, partial, doors: doors.length, edges: E.length, edgePrices, wrong, first, worst, kinds: [...seen].join('+'), forecast, table };
      });
      assert.equal(out.mismatch, 0, url + ': memo fields equal fresh searches ' + JSON.stringify(out));
      assert.equal(out.wrong, 0, url + ': kept leap prices equal fresh ones ' + JSON.stringify(out)); assert.ok(out.edgePrices > 1e4);
      assert.equal(out.forecast, 0, url + ': the forecast prices equal fresh ones ' + JSON.stringify(out));
      assert.ok(out.worst < out.edges * .1, url + ': a change asks again only for the edges it can touch, not for all of them ' + JSON.stringify(out));
      console.log(`PASS ${url}: ${out.steps} searches after ${out.partial} jam/expiry changes${out.doors ? ' and door changes' : ''} and ${out.kinds}, ${out.compared} distances and ${out.edgePrices} leap prices identical; at most ${out.worst} of ${out.edges} edges asked again (forecast: ${out.table} prices)`);
      await context.close();
    }
    assert.deepEqual(errors, [], 'no page errors');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
