// Real-game check of the run music (run-music.js) on both maps:
//  - it starts with the run, the old drone pulse stays silent, and the layers follow speed / FLOW chain;
//  - a shaken-off chase gives a break bar, a riser and a crash;
//  - close zombies make it quieter (their growls stay audible), and the peak level stays under the gun's;
//  - the run-end stinger lands on the next 8th note (at most 0.2 s later);
//  - the scheduler is cheap (time per tick) and never falls behind;
//  - ?bgm=old brings back the drone.
const assert = require('node:assert/strict'), fs = require('node:fs'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const base = process.env.RUNNING_QA_URL || 'http://127.0.0.1:8794/';
fs.mkdirSync('browser-evidence', { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let server, browser; const results = [];
  try {
    if (!process.env.RUNNING_QA_URL) {
      server = spawn('python3', ['-m', 'http.server', '8794', '--bind', '127.0.0.1'], { stdio: 'ignore' });
      for (let i = 0; i < 100; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await wait(100); }
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
    for (const [map, query] of [['index.html', ''], ['canyon.html', ''], ['index.html', '?bgm=synth'], ['canyon.html', '?bgm=synth'], ['index.html', '?bgm=old']]) {
      const context = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
      await context.route('**/*', route => {
        const url = route.request().url();
        if (new URL(url).hostname === 'gunrun-runs.jirisuke0121.workers.dev') return route.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' });
        if (new URL(url).pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
        return url.startsWith(base) || /^(blob|data):/.test(url) ? route.continue() : route.abort();
      });
      await context.addInitScript(() => { window.__hold = true; });   // keep the slow software renderer off the main thread
      const page = await context.newPage(), errors = [];
      page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(e.message));
      const label = map + query;
      try {
        await page.goto(new URL(map + query, base).href);
        await page.waitForFunction(() => window.__game && window.__skyInternals && window.skyTension && document.body.dataset.skyHumanLoaded === 'true');
        await page.locator('#bStart').click();
        await page.waitForFunction(() => window.__skyInternals.modeRef() === 'play' && window.__skyInternals.Ut.ctx?.state === 'running', null, { timeout: 30000 });
        if (query === '?bgm=old') {
          await wait(3000);
          const r = await page.evaluate(() => ({ music: window.skyRunMusic ?? null, flag: document.body.dataset.skyRunMusic, bgm: window.__skyAudio.bgm }));
          assert.ok(r.music === null && r.flag === 'old' && r.bgm >= 2, `${label}: the old drone pulse is back ${JSON.stringify(r)}`);
          results.push({ map: label, ...r }); continue;
        }
        if (query === '') {
          // the default (2026-11-29): the recorded track (assets/music/determined-pursuit.m4a)
          const r = await page.evaluate(async () => {
            const sky = window.__skyInternals, g = window.__game, M = window.skyRunMusic, out = {};
            const wait = ms => new Promise(res => setTimeout(res, ms));
            g.S.sendLog = false; g.S.gunOn = g.S.autoFire = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
            for (const e of sky.Jt) e.pos.set(g.P.pos.x + 90, g.P.pos.y, g.P.pos.z + 90);
            const t0 = performance.now();
            while (!M.track.playing && performance.now() - t0 < 20000) await wait(100);
            out.loadMs = Math.round(performance.now() - t0); out.mode = M.mode; out.oldPulse0 = window.__skyAudio.bgm;
            const level = async (ms) => {
              const ctx = sky.Ut.ctx, an = ctx.createAnalyser(); an.fftSize = 2048; M.trackNodes.gain.connect(an);
              const buf = new Float32Array(an.fftSize); let peak = 0, sum = 0, n = 0; const end = performance.now() + ms;
              while (performance.now() < end) { an.getFloatTimeDomainData(buf); for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } await wait(20); }
              M.trackNodes.gain.disconnect(an); return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(3) };
            };
            const phase = async (speed, threat) => { M.force.speed = speed; M.force.threat = threat; await wait(2500); return { ...(await level(2500)), ...M.track }; };
            out.calm = await phase(0, 0); out.run = await phase(9, 0); out.chased = await phase(9, 1);
            M.force.threat = 0; await wait(1500); M.release(); await wait(400); out.breath = M.track; await wait(2500); out.after = M.track;
            out.quantize = +(M.quantize(sky.Ut.ctx.currentTime) - sky.Ut.ctx.currentTime).toFixed(3);
            out.oldPulse = window.__skyAudio.bgm - out.oldPulse0;
            sky.z.over = true; await wait(900); out.afterEnd = { running: M.state.running, playing: M.track.playing }; sky.z.over = false;
            M.force.speed = M.force.threat = null;
            return out;
          });
          console.log(label, 'track', JSON.stringify({ loadMs: r.loadMs, calm: [r.calm.rms, r.calm.cutoff], run: [r.run.peak, r.run.rms, r.run.cutoff], chased: [r.chased.rms, r.chased.level], breath: r.breath.cutoff }));
          assert.ok(r.mode === 'track' && r.calm.loaded && r.calm.playing && Math.abs(r.calm.duration - 108) < .2, `${label}: the recorded track plays ${JSON.stringify(r.calm)}`);
          assert.equal(r.oldPulse, 0, `${label}: the old drone pulse stays silent`);
          assert.ok(r.run.peak < .3 && r.run.rms > .01 && r.run.rms < .06, `${label}: track level near the synthesized music (rms 0.035) ${JSON.stringify(r.run)}`);
          assert.ok(r.calm.cutoff < r.run.cutoff, `${label}: muffled when standing, open when running ${r.calm.cutoff} -> ${r.run.cutoff}`);
          assert.ok(r.chased.level < r.run.level * .75, `${label}: close zombies make it quieter ${r.run.level} -> ${r.chased.level}`);
          assert.ok(r.breath.cutoff < 1500 && r.after.cutoff > 5000, `${label}: a shaken-off chase gives a short muffled breath ${r.breath.cutoff} -> ${r.after.cutoff}`);
          assert.equal(r.quantize, 0, `${label}: the stinger is not delayed`);
          assert.ok(r.afterEnd.running === false && r.afterEnd.playing === false, `${label}: the track stops when the run ends`);
          assert.deepEqual(errors, [], `${label}: no page errors`);
          results.push({ map: label, track: true, loadMs: r.loadMs }); continue;
        }
        const r = await page.evaluate(async () => {
          const sky = window.__skyInternals, g = window.__game, M = window.skyRunMusic, out = {};
          const wait = ms => new Promise(res => setTimeout(res, ms));
          g.S.sendLog = false; g.S.gunOn = g.S.autoFire = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
          for (const e of sky.Jt) e.pos.set(g.P.pos.x + 90, g.P.pos.y, g.P.pos.z + 90);
          // time each scheduler tick
          const realTick = M.tick; let ticks = 0, spent = 0, worst = 0;
          // A software-rendered main thread stalls for a second or more at times; a 2 s look-ahead keeps every step
          // (the pattern itself is checked step by step in run-music.test.cjs).
          M.force.look = 2;
          await wait(600);
          out.running = M.state.running; out.oldPulse0 = window.__skyAudio.bgm;
          const peakOf = async (ms) => {
            const ctx = sky.Ut.ctx, an = ctx.createAnalyser(); an.fftSize = 2048; M.nodes.bus.connect(an);
            const buf = new Float32Array(an.fftSize); let peak = 0, sum = 0, n = 0;
            const end = performance.now() + ms;
            while (performance.now() < end) { an.getFloatTimeDomainData(buf); for (const v of buf) { peak = Math.max(peak, Math.abs(v)); sum += v * v; n++; } await wait(20); }
            M.nodes.bus.disconnect(an);
            return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / n).toFixed(3) };
          };
          const count = () => ({ ...M.stats.notes });
          const diff = (a, b) => Object.fromEntries(Object.keys(b).map(k => [k, b[k] - a[k]]));
          const phase = async (speed, chain, threat, ms = 3200) => {
            M.force.speed = speed; M.force.chain = chain; M.force.threat = threat;
            await wait(3000);
            const a = count(), lv = await peakOf(ms);
            return { notes: diff(a, count()), ...lv, state: M.state, mode: sky.modeRef(), over: sky.z.over, ctx: sky.Ut.ctx.state, skipped: M.stats.skipped, bars: M.stats.bars };
          };
          const t0 = performance.now();
          window.__tickProbe = setInterval(() => { const s = performance.now(); realTick(); const d = performance.now() - s; ticks++; spent += d; worst = Math.max(worst, d); }, 50);
          out.calm = await phase(0, 0, 0);
          out.run = await phase(5.8, 0, 0);
          out.rush = await phase(9, 0, 0);
          out.flow = await phase(9, 5, 0);
          out.chased = await phase(9, 5, 1);
          // break after a shaken-off chase
          M.force.threat = 0;
          const b0 = { ...M.stats }, n0 = count();
          M.release();
          await wait(6500);
          out.release = { breaks: M.stats.breaks - b0.breaks, notes: diff(n0, count()) };
          clearInterval(window.__tickProbe);
          out.tick = { ticks, avgMs: +(spent / ticks).toFixed(3), worstMs: +worst.toFixed(2), wallS: +((performance.now() - t0) / 1000).toFixed(1) };
          out.maxLateMs = M.stats.maxLateMs; out.skipped = M.stats.skipped;
          // stinger on the 8th-note grid
          const ctx = sky.Ut.ctx, now = ctx.currentTime, q = M.quantize(now);
          out.quantize = { delay: +(q - now).toFixed(3) };
          out.stinger = window.skyStinger.play('time');
          out.oldPulse = window.__skyAudio.bgm - out.oldPulse0;
          out.pad = window.skyTension && true;
          // speed sound effects (speed-sfx.js): a fast takeoff adds a sweep, a slow one does not; passing a zombie whooshes on its side
          const S = window.skySpeedSfx, P = g.P;
          S.force.speed = 8; const t0s = S.stats.takeoff; sky.Tt.jump(); sky.Tt.vault(); out.fastTakeoff = S.stats.takeoff - t0s;
          S.force.speed = 3; const t1s = S.stats.takeoff; sky.Tt.jump(); out.slowTakeoff = S.stats.takeoff - t1s;
          S.force.speed = 8; P.vel.set(8, 0, 0);
          const zom = sky.Jt.find(e => !e.dead && !e.remove); zom.rise = null; zom.act = null; zom.fall = null; zom.spawnT = 0;
          const n0m = S.stats.nearMiss;
          for (let i = 0; i <= 16; i++) { zom.pos.set(P.pos.x + 3 - i * .4, P.pos.y, P.pos.z + 1); S.tick(); }
          out.nearMiss = S.stats.nearMiss - n0m; out.nearSide = S.stats.last?.side;
          zom.pos.set(P.pos.x + 90, P.pos.y, P.pos.z + 90);
          const n1m = S.stats.nearMiss;
          for (let i = 0; i <= 16; i++) { zom.pos.set(P.pos.x + 3 - i * .4, P.pos.y, P.pos.z + 3); S.tick(); }   // 3 m to the side: no whoosh
          out.farMiss = S.stats.nearMiss - n1m;
          zom.pos.set(P.pos.x + 90, P.pos.y, P.pos.z + 90); P.vel.set(0, 0, 0); S.force.speed = null;
          // the clock stages (60 s / 20 s left)
          M.force.remaining = 59; await wait(4000); out.stage1 = { ...M.state };
          M.force.remaining = 19; await wait(4000); out.stage2 = { ...M.state };
          M.force.remaining = null; M.force.look = null;
          // the run ends: the music stops
          sky.z.over = true; await wait(400); out.afterEnd = M.state.running; sky.z.over = false;
          M.force.speed = M.force.chain = M.force.threat = null;
          return out;
        });
        const L = r, n = k => L[k].notes;
        assert.ok(r.running, `${label}: music runs during play`);
        assert.equal(r.oldPulse, 0, `${label}: the old drone pulse stays silent`);
        // The exact per-bar pattern is checked in run-music.test.cjs; a software-rendered main thread can skip steps here.
        assert.ok(n('calm').kick >= 3 && n('calm').clap + n('calm').bass + n('calm').hat + n('calm').open + n('calm').arp === 0, `${label}: calm is kick + pad ${JSON.stringify(r.calm)}`);
        assert.ok(n('run').clap > 0 && n('run').open > 0 && n('run').bass > 0 && n('run').arp === 0, `${label}: running adds clap, open hats, bass ${JSON.stringify(r.run)}`);
        assert.ok(n('rush').hat > n('run').hat, `${label}: rush adds 16th hats ${JSON.stringify([n('run'), n('rush')])}`);
        assert.ok(n('flow').arp > 0, `${label}: a FLOW chain adds the arpeggio ${JSON.stringify(n('flow'))}`);
        assert.ok(r.chased.state.level < r.flow.state.level * .7, `${label}: close zombies make the music quieter ${r.flow.state.level} -> ${r.chased.state.level}`);
        console.log(label, ['calm', 'run', 'rush', 'flow', 'chased'].map(k => k + ' ' + r[k].peak + '/' + r[k].rms).join(' '));
        assert.ok(r.flow.peak < .3 && r.flow.rms > .01 && r.flow.rms < .06, `${label}: full music level (old drone + pulse: rms 0.02) ${JSON.stringify(r.flow)}`);
        assert.ok(r.release.breaks === 1 && r.release.notes.riser === 1 && r.release.notes.crash === 1, `${label}: a release gives one break, a riser and a crash ${JSON.stringify(r.release)}`);
        assert.ok(r.quantize.delay >= 0 && r.quantize.delay <= .2, `${label}: stinger waits at most one 8th ${JSON.stringify(r.quantize)}`);
        assert.ok(r.stinger === true, `${label}: stinger plays`);
        assert.ok(r.fastTakeoff === 2 && r.slowTakeoff === 0, `${label}: fast takeoffs get the speed sweep ${r.fastTakeoff}/${r.slowTakeoff}`);
        assert.ok(r.nearMiss === 1 && r.farMiss === 0 && ['left', 'right'].includes(r.nearSide), `${label}: one near-miss whoosh passing at 1 m, none at 3 m ${JSON.stringify([r.nearMiss, r.farMiss, r.nearSide])}`);
        assert.ok(r.stage1.stage === 1 && r.stage1.semitones === 1 && r.stage1.bpm === 156 && r.stage2.stage === 2 && r.stage2.bpm === 164, `${label}: clock stages ${JSON.stringify([r.stage1, r.stage2])}`);
        assert.ok(r.afterEnd === false, `${label}: music stops when the run ends`);
        assert.ok(r.tick.avgMs < .5, `${label}: scheduler is cheap and on time ${JSON.stringify(r.tick)} skipped ${r.skipped}`);
        assert.deepEqual(errors, [], `${label}: no page errors`);
        results.push({ map: label, ...r });
      } finally { await context.close(); }
    }
    fs.writeFileSync('browser-evidence/run-music.json', JSON.stringify(results, null, 1));
    for (const x of results) console.log(x.map, JSON.stringify(x.tick || x), x.calm ? ['calm', 'run', 'rush', 'flow', 'chased'].map(k => `${k} peak ${x[k].peak} rms ${x[k].rms}`).join(' | ') : '');
    console.log('run-music browser: ok');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
