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
    for (const url of ['temple.html', 'index.html', 'canyon.html']) {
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
        return { steps, compared, mismatch, partial, doors: doors.length, edges: E.length };
      });
      assert.equal(out.mismatch, 0, url + ': memo fields equal fresh searches ' + JSON.stringify(out));
      console.log(`PASS ${url}: ${out.steps} searches after ${out.partial} jam/expiry changes${out.doors ? ' and door changes' : ''}, ${out.compared} distances identical`);
      await context.close();
    }
    assert.deepEqual(errors, [], 'no page errors');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
