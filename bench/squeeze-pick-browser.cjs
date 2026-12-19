// 12/19：挟み撃ちの候補探し（ページの td）を軽くした版が、前の実装（td0）と同じ点を返すこと、
// 辺の値段の先埋め（challenge-difficulty.js の leadWarm）が、その場で値付けしたのと同じ値で、乱数を使わないことを実マップで確かめる。
// docs/PERF_CONTROLS_2026-12-19.md
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.SQUEEZE_PICK_PORT || '8896', base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  try {
    for (const url of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const page = await (await browser.newContext({ viewport: { width: 480, height: 270 } })).newPage();
      page.on('pageerror', e => errors.push(url + ': ' + e.message));
      await page.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
      await page.goto(base + url);
      await page.waitForFunction(() => window.__game && window.skyChallenge && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
      const out = await page.evaluate(() => {
        const g = __game, I = __skyInternals, C = window.skyChallenge, NE = window.skyNightEvents;
        const selector = document.getElementById('challengeDifficulty'); selector.value = 'hard'; selector.dispatchEvent(new Event('change'));
        let seed = 7, draws = 0; const random = () => { draws++; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        Math.random = random;
        let options = null; const original = C.escapeLead;
        C.escapeLead = function (start, enemies, o) { options = o; return original.call(this, start, enemies, o); };
        // 先埋めの入口を数える。最初の 1 回の前後で乱数の回数が変わらないことも見る。
        let warmCalls = 0, warmDraws = 0; const warm = C.leadWarm;
        C.leadWarm = function (...a) { const before = draws; try { return warm.apply(this, a); } finally { warmCalls++; warmDraws += draws - before; } };
        window.__hold = true; g.startGame(); g.P.invuln = 1e9;
        for (let i = 0; i < 60 * 12; i++) { g.P.invuln = 1e9; g.advance(1 / 60); }
        const early = C.leadTables(g.NAV), earlyPriced = early.enemy.reduce((n, v) => n + (v === v), 0);
        for (let i = 0; i < 60 * 80 && !options; i++) {
          g.P.invuln = 1e9;
          if (g.GAME.t > 28 && i % 60 === 0) { const n = g.NAV.nodes[random() * g.NAV.nodes.length | 0]; g.P.pos.set(n.x, n.y + .02, n.z); g.P.vel.set(0, 0, 0); }
          g.advance(1 / 60);
        }
        C.escapeLead = original; C.leadWarm = warm;
        if (!options) return { captured: false };
        // (1) 先埋めの値＝その場の値付け（全部の辺）
        const T = C.leadTables(g.NAV), E = g.NAV.E; let priceDiff = 0, priced = 0;
        for (let i = 0; i < E.length; i++) {
          if (T.enemy[i] === T.enemy[i]) { priced++; if (!Object.is(T.enemy[i], options.enemyCost(E[i]))) priceDiff++; }
          if (T.player[i] === T.player[i] && !Object.is(T.player[i], options.playerCost(E[i]))) priceDiff++;
        }
        // (2) 候補探し：人を置き直しながら、実際の計画と同じ引数（帯・向き・前後）で新旧を比べる
        const pick = g.squeezePick, ref = g.squeezePickRef, bands = NE.bands() || [[12, 20], [20, 26]];
        let asks = 0, differ = 0, found = 0, memoHits = 0; const samples = [];
        for (let k = 0; k < 160; k++) {
          const n = g.NAV.nodes[random() * g.NAV.nodes.length | 0];
          g.P.pos.set(n.x + (random() - .5) * 3, n.y + .02, n.z + (random() - .5) * 3);
          const center = g.NAV.nodes[random() * g.NAV.nodes.length | 0], r = random() < .7 ? n : center;
          const yaw = random() * Math.PI * 2, o = Math.cos(yaw), l = Math.sin(yaw);
          pick.m.clear();
          for (const [h, f] of bands) for (const [u, d] of NE.axes(o, l)) for (const [sign, hidden] of [[1, true], [-1, undefined]]) {
            const before = pick.m.size, a = pick(r, u, d, sign, h, f, hidden), b = ref(r, u, d, sign, h, f, hidden);
            asks++; if (a) found++; if (a !== b) { differ++; if (samples.length < 4) samples.push([k, h, f, sign, a?.id, b?.id]); }
            if (pick.m.size === before) memoHits++;
          }
        }
        // (3) 速さ（同じ入力、見通しのメモは計画ごとに捨てる）
        const time = fn => { const a = performance.now(); for (let k = 0; k < 40; k++) { const n = g.NAV.nodes[(k * 97) % g.NAV.nodes.length]; g.P.pos.set(n.x, n.y + .02, n.z); pick.m.clear(); for (const [h, f] of bands) for (const [u, d] of NE.axes(1, 0)) { fn(n, u, d, 1, h, f, true); fn(n, u, d, -1, h, f); } } return (performance.now() - a) / 40; };
        const msRef = time(ref), msNew = time(pick);
        return { captured: true, nodes: g.NAV.nodes.length, edges: E.length, warmCalls, warmDraws, earlyPriced, priced, priceDiff, asks, found, differ, samples, msRef: +msRef.toFixed(2), msNew: +msNew.toFixed(2) };
      });
      console.log(url, JSON.stringify(out));
      assert.ok(out.captured, url + ': 挟み撃ちの予測が呼ばれなかった');
      assert.ok(out.warmCalls > 600, url + ': 先埋めが毎フレーム呼ばれていない');
      assert.equal(out.warmDraws, 0, url + ': 先埋めが乱数を使った');
      assert.equal(out.earlyPriced, out.edges, url + ': 12 秒で辺の値段が埋まっていない');
      assert.equal(out.priceDiff, 0, url + ': 先埋めの値段がその場の値付けと違う');
      assert.ok(out.found > out.asks * .2, url + ': 候補がほとんど見つかっていない（検査が空回り）');
      assert.equal(out.differ, 0, url + ': 候補探しの答えが前と違う ' + JSON.stringify(out.samples));
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('squeeze-pick browser checks passed');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
