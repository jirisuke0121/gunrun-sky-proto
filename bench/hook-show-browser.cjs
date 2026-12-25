// フックの見せ方（hook-show.js、docs/HOOK_SHOW_2026-12-26.md）を、両マップの本物のフックで ?hookShow=0（前）と並べて確かめる。
//   (1) 絵だけ：人の通り道・状態が、前と 1 コマも違わない
//   (2) 投げる：押した直後は綱が無く、手から伸びて、0.2 秒以内に支点へ掛かる／手は綱の上（誤差 6 cm 以内）
//   (3) 体が 1 つの形で固まらない：傾きが 0.8 rad 以上動く・脚の進みが 0.6 以上動く
//   (4) 綱が見える：引かれている間、画面での手 → 支点の長さの中央値が前より長い・人は画面の横 22〜78% に残る・一人称に化けるコマが増えない
//   (5) 離れ際の後、綱が消えて、カメラの横ずれが 0 に戻る
//   node bench/hook-show-browser.cjs [index.html] [temple.html]     （SITES＝1 マップの本数、PORT）
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), path = require('node:path');
const { chromium } = require('playwright');
const port = Number(process.env.PORT || 18977), base = `http://127.0.0.1:${port}/`, SITES = Number(process.env.SITES || 8);
const pages = process.argv.slice(2).filter(a => a.endsWith('.html')); if (!pages.length) pages.push('index.html', 'temple.html');
const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
(async () => {
  let browser; const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: path.resolve(__dirname, '..'), stdio: 'ignore' });
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const run = async (page, query, picks) => {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
      await ctx.addInitScript(() => { window.__hold = true; });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      await p.goto(base + page + '?controlpick=0&hookGuide=0&guides=0&firstGift=0&paraglider=0&climb=0&campRush=0&returnRush=0&loopRush=0&unlock=all' + query);
      await p.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      const out = await p.evaluate(({ SITES, picks }) => {
        const g = __game, s = __skyInternals, c = g.P, A = s.hookAssist(), dt = 1 / 60, D = document.body.dataset; g.startGame(); g.S.sendLog = false;
        const R = g.debug.renderer; R.render = () => {}; R.clear = () => {};
        g.SCR.off = g.PACE.off = g.MARK.off = true;
        for (const z of [...g.zombies]) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0;
        const frame = () => { g.GAME.t = 20; g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = 9; c.life = 3; g.frameOnce(dt); };
        const place = q => { window.skyHookLanding?.cancel(); g.placeAt({ x: q.x, y: q.y + .001, z: q.z, yaw: q.yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; c.pitch = .15; c.hookCD = 0; c.hook = null; window.skyFollowCamera?.reset?.(); for (let i = 0; i < 25; i++) frame(); };
        if (!picks) {
          picks = [];
          for (const a of g.HOOKS) { if (picks.length >= SITES) break; let tries = 0;
            for (const n of g.NAV.nodes) { const dx = a[0] - n.x, dy = a[1] - n.y - 1.6, dz = a[2] - n.z, d = Math.hypot(dx, dy, dz); if (d < 9 || d > 19 || dy < 1 || dy > 8 || ++tries % 5) continue; if (tries > 120) break;
              const q = { x: n.x, y: n.y, z: n.z, yaw: Math.atan2(-dx, -dz), a: g.HOOKS.indexOf(a) }; place(q); if (A.target() === a && c.onGround) { picks.push(q); break; } } }
        }
        const v = c.pos.clone(), screen = (x, y, z) => { v.set(x, y, z).project(s.Se); return v.z > 1 ? null : [(v.x + 1) * 422, (1 - v.y) * 195]; };
        const rows = picks.map(q => {
          place(q); c.hookPick = g.HOOKS[q.a]; c.hookPressed = true; const row = { track: [], gap: [], body: [], pitch: [], legs: [], grip: 0, first: 0, latch: null, early: null, lengths: [] }; let after = 0;
          for (let i = 0; i < 150 && after < 40; i++) {
            frame(); row.track.push([c.state, +c.pos.x.toFixed(5), +c.pos.y.toFixed(5), +c.pos.z.toFixed(5), +c.yaw.toFixed(5)].join());
            if (c.state === 'hook') {
              if (D.skyHumanView !== 'third') row.first++;
              const show = window.skyHookShow, rope = D.skyHookRope ? JSON.parse(D.skyHookRope) : null, far = Math.hypot(c.hook[0] - c.pos.x, c.hook[1] - c.pos.y, c.hook[2] - c.pos.z), mid = screen(c.pos.x, c.pos.y + 1, c.pos.z), end = screen(...c.hook), hand = rope && screen(...rope.from);
              if (show) { row.lengths.push(rope?.length || 0); row.pitch.push(show.state.pitch); row.legs.push(show.legs(show.state.u)); if (row.early === null) row.early = !!show.rope?.visible; if (row.latch === null && show.state.age >= show.state.latch) row.latch = show.state.age; }
              if (c.hookT > .1) row.grip = Math.max(row.grip, +D.skyHumanGripError || 0);
              if (c.hookT > .2 && far > 3) { if (mid) row.body.push(mid[0] / 844); if (hand && end) row.gap.push(Math.hypot(end[0] - hand[0], end[1] - hand[1])); }
            } else if (row.track.length > 3) after++;
          }
          row.left = window.skyHookShow ? { rope: !!window.skyHookShow.rope?.visible, side: window.skyHookShow.state.side } : null; return row;
        });
        return { picks, rows };
      }, { SITES, picks });
      await ctx.close(); return { ...out, errors };
    };
    for (const page of pages) {
      const now = await run(page, ''), old = await run(page, '&hookShow=0', now.picks), n = now.rows.length;
      assert.deepEqual([...now.errors, ...old.errors], [], page + ': ページのエラー'); assert.ok(n >= Math.min(4, SITES), page + ': 試せるフックが足りない ' + n);
      const gap = [], body = [];
      now.rows.forEach((r, i) => {
        const o = old.rows[i], name = `${page} フック ${now.picks[i].a}`, span = a => Math.max(...a) - Math.min(...a);
        console.log(name, JSON.stringify({ latch: r.latch, grip: [o.grip, r.grip], pitch: +span(r.pitch).toFixed(2), legs: +span(r.legs).toFixed(2), gap: [Math.round(median(o.gap)), Math.round(median(r.gap))], body: r.body.length ? [Math.min(...r.body).toFixed(2), Math.max(...r.body).toFixed(2)] : null, first: [o.first, r.first] }));
        if (process.env.LOOK) return;
        assert.deepEqual(r.track, o.track, name + ': 人の動きが前と違う');
        assert.equal(r.early, false, name + ': 最初のコマから綱が出ている'); assert.ok(r.latch !== null && r.latch <= .2, name + ': 0.2 秒以内に掛からない ' + r.latch);
        assert.ok(r.grip < .06, name + ': 手が綱から離れた ' + r.grip); assert.ok(span(r.pitch) > .8 && span(r.legs) > .6, name + ': 体が動いていない');
        assert.ok(r.first <= o.first, name + ': 一人称に化けるコマが増えた ' + o.first + ' → ' + r.first);
        assert.ok(!r.left.rope && Math.abs(r.left.side) < .2, name + ': 終わった後に綱・カメラのずれが残る ' + JSON.stringify(r.left));
        gap.push([median(o.gap), median(r.gap)]); body.push(...r.body);
      });
      if (process.env.LOOK) continue;
      const a = median(gap.map(x => x[0])), b = median(gap.map(x => x[1])), low = Math.min(...body), high = Math.max(...body);
      console.log(`${page}: ${n} 本、画面の綱の長さ（中央値）${a.toFixed(0)} → ${b.toFixed(0)} px、人の横の位置 ${(low * 100).toFixed(0)}〜${(high * 100).toFixed(0)}%`);
      assert.ok(b > a, page + ': 綱が前より見えていない'); assert.ok(low > .22 && high < .78, page + ': 人が画面の端へ寄りすぎた');
    }
    console.log('hook-show browser checks passed');
  } finally { await browser?.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
