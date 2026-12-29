// Do the scripted night events actually happen? (2026-12-05, docs/NIGHT_EVENTS_2026-12-05.md)
//
// The player is moved along real 120 s runs (bench/data/night-trails.json, 1 Hz trail interpolated to 20 Hz) while the
// zombies, the respawns and the event script run live with fixed seeds. The render loop is held (window.__hold) and the
// game is stepped with __game.advance, so software WebGL speed does not matter. The player cannot be hurt (invulnerable),
// so a run always reaches 120 s: this measures the events, not the player's survival.
//
// For every scheduled event it records whether it happened and how late: a surge or a dog pack counts when at least one
// zombie arrived; a squeeze counts when its front-and-back (or back-only) bodies arrived, or its fallback surge did.
// The same bench runs on the version before the change (the script log is read through an injected `window.__ve`) so the
// two can be compared: node bench/night-events-browser.cjs [dir] [port]
//   NIGHT_TIERS=hard,normal,easy  NIGHT_SEEDS=1,2  NIGHT_MAPS=index.html  NIGHT_OUT=file.json  NIGHT_ASSERT=1
//   NIGHT_PRIOR=said,squeezes,pass  counts of the earlier passes, added to this one, and which pass this is (set by the bench itself)
const {chromium} = require('playwright'), {spawn} = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
const dir = process.argv[2] || path.resolve(__dirname, '..'), port = process.argv[3] || '18841';
const tiers = (process.env.NIGHT_TIERS || 'hard,normal,easy').split(','), seeds = (process.env.NIGHT_SEEDS || '1,2').split(',').map(Number);
const maps = (process.env.NIGHT_MAPS || 'index.html').split(',');
const allTrails = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/night-trails.json'), 'utf8')).trails;
const trails = process.env.NIGHT_TRAILS ? Object.fromEntries(Object.entries(allTrails).filter(([id]) => process.env.NIGHT_TRAILS.split(',').includes(id))) : allTrails;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], {stdio: 'ignore', cwd: dir});
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const runs = [];
  try {
    for (const map of maps) for (const tier of tiers) for (const [trailId, trail] of Object.entries(trails)) for (const seed of seeds) for (let attempt = 1; attempt <= 3; attempt++) {
      // Software WebGL in a container sometimes takes the page down mid-run; such a run is started again from scratch.
      let ctx;
      try {
      ctx = await browser.newContext({viewport: {width: 800, height: 450}});
      await ctx.addInitScript(([tier, seed]) => {
        window.__hold = true;
        try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-challenge-difficulty-v1', tier); } catch {}
        let s = seed * 7919 + 17; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
      }, [tier, seed]);
      await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0}'}));
      // The version before 2026-12-05 keeps its script log in a closure; expose it (no-op on the new version, which exposes it).
      await ctx.route(`http://127.0.0.1:${port}/${map}`, async route => {
        const response = await route.fetch(); let body = await response.text();
        body = body.replace('ve={i:0,pending:null,warn:null,log:[],off:!1};', 've={i:0,pending:null,warn:null,log:[],off:!1};window.__ve=ve;');
        // 2026-12-13: does an event arrive the way its banner says? Hooks that only read: where the squeeze's bodies land
        // relative to the runner, and whether a surge lands at the spot its pin pointed to.
        body = body.replace('function gh(n,t){', 'function gh(n,t){window.__sqHook&&window.__sqHook(n,t);');
        if (process.env.NIGHT_TIME) body = body.replace('function lp(n,t,e){', 'function lp(n,t,e){let T0=performance.now(),R=lp0(n,t,e);(window.__lpT||(window.__lpT=[])).push(performance.now()-T0);return R}function lp0(n,t,e){');
        body = body.replace('h=h||l[Math.random()*l.length|0];', 'h=h||l[Math.random()*l.length|0];window.__gaHook&&window.__gaHook(h0,h);');
        await route.fulfill({response, body});
      });
      const page = await ctx.newPage(), errors = [];
      page.setDefaultTimeout(240000);
      page.on('pageerror', e => errors.push(e.message)); page.on('crash', () => console.error('page crashed'));
      await page.goto(`http://127.0.0.1:${port}/${map}`);
      await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skyChallenge);
      await page.locator('#bStart').click();
      await page.waitForFunction(() => __game.mode === 'play');
      await page.evaluate(trail => {
        const g = __game, c = g.P;
        window.__night = {trail, born: [], alive: [], dogs: 0, sq: [], ga: []};
        const S = window.__skyInternals, N0 = window.__night;
        // Angle (degrees, 0 = straight ahead) of a point from the runner, against where the runner is heading (the
        // trail's velocity) and against where the camera looks.
        const ang = (q, hx, hz) => { const dx = q.x - S.c.pos.x, dz = q.z - S.c.pos.z, d = Math.hypot(dx, dz) || 1, h = Math.hypot(hx, hz) || 1;
          return Math.round(Math.acos(Math.max(-1, Math.min(1, (dx * hx + dz * hz) / d / h))) * 180 / Math.PI); };
        window.__sqHook = (n, backOnly) => {
          const v = S.c.vel, sp = Math.hypot(v.x, v.z), hx = sp > 1 ? v.x : -Math.sin(S.c.yaw), hz = sp > 1 ? v.z : -Math.cos(S.c.yaw);
          const cx = -Math.sin(S.c.yaw), cz = -Math.cos(S.c.yaw);
          N0.sq.push({t: +S.z.t.toFixed(1), backOnly: !!backOnly, saidBack: !!n.back, front: ang(n.f, hx, hz), back: ang(n.b, hx, hz), frontCam: ang(n.f, cx, cz), backCam: ang(n.b, cx, cz),
            frontDist: +Math.hypot(n.f.x - S.c.pos.x, n.f.z - S.c.pos.z).toFixed(1), backDist: +Math.hypot(n.b.x - S.c.pos.x, n.b.z - S.c.pos.z).toFixed(1)});
        };
        window.__gaHook = (h0, h) => { if (h0) N0.ga.push({t: +S.z.t.toFixed(1), sameSpot: Math.hypot(h0.x - h.x, h0.z - h.z) < .5, off: +Math.hypot(h0.x - h.x, h0.z - h.z).toFixed(1)}); };
        Object.assign(g.S, {sendLog: false});
        c.life = 99; c.invuln = 1e9;
      }, trail);
      // 2 s of game time per call (a long synchronous call can get the page killed), 20 Hz.
      for (let k = 0; k < 70; k++) {
        const done = await page.evaluate(() => {
          const g = __game, c = g.P, z = g.GAME, N = window.__night, tr = N.trail, dt = .05;
          const seen = N.seen || (N.seen = new WeakSet());
          const at = t => {
            let i = 0; while (i < tr.length - 2 && tr[i + 1][0] < t) i++;
            const a = tr[i], b = tr[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1)));
            return {x: a[1] + (b[1] - a[1]) * u, y: a[2] + (b[2] - a[2]) * u, z: a[3] + (b[3] - a[3]) * u,
              vx: (b[1] - a[1]) / (b[0] - a[0] || 1), vz: (b[3] - a[3]) / (b[0] - a[0] || 1), st: (u < .5 ? a : b)[4]};
          };
          const end = Math.min(120, z.t + 2);
          let guard = Math.ceil(2 / dt) + 20;
          while (z.t < end && !z.over && g.mode === 'play' && guard-- > 0) {
            const p = at(z.t);
            // Teleporting past a rope or bar would grab it (any state but 'normal' places the player itself).
            if (c.state !== 'normal') c.state = 'normal';
            c.pos.set(p.x, p.y, p.z); const v = Math.hypot(p.vx, p.vz), k = v > 9 ? 9 / v : 1; c.vel.set(p.vx * k, 0, p.vz * k); c.life = 99; c.invuln = 1e9;
            g.advance(dt); g.cam?.(dt);   // the camera follows, so 'off the screen' means what it does in play
            // The kind (dog or walker) is given by skyZombieTypes.tick at the start of the next step, so keep the body and read it at the end.
            for (const e of g.zombies) if (!seen.has(e)) { seen.add(e); (N.refs || (N.refs = [])).push(e); N.born.push({t: +z.t.toFixed(2), born: e.born || '', dog: false, boss: !!e.boss}); }
            if (Math.floor(z.t) !== N.lastSecond) N.lastSecond = Math.floor(z.t), N.alive.push([+z.t.toFixed(0), g.zombies.filter(e => !e.dead && !e.boss).length]);
          }
          return [z.t >= 119.9 || z.over || g.mode !== 'play' || guard <= 0, +z.t.toFixed(1), performance.memory ? performance.memory.usedJSHeapSize >> 20 : -1, g.zombies.length];
        });
        if (process.env.NIGHT_VERBOSE && k % 5 === 0) console.error('  t', done[1], 'heap', done[2], 'MB bodies', done[3]);
        if (done[0]) break;
      }
      const result = await page.evaluate(() => {
        const ve = window.__ve || window.skyNight?.state?.(), N = window.__night;
        return {t: +__game.GAME.t.toFixed(1), script: (window.__game.SCRIPT || []).map(e => ({...e})), log: ve ? ve.log.slice() : null,
          boss: window.skyBossZombie ? {spawns: window.skyBossZombie.spawns, at: window.skyBossZombie.spawnedAt ?? null} : null,
          born: N.born.map((b, i) => ({...b, dog: !!N.refs[i].dog, kind: N.refs[i].kind || ''})), alive: N.alive, sq: N.sq, ga: N.ga, lpT: window.__lpT || null};
      });
      runs.push({map, tier, trail: trailId, seed, errors, ...result});
      console.error(`${map} ${tier} ${trailId} seed ${seed}: t=${result.t} log=${JSON.stringify(result.log)}`);
      await ctx.close();
      break;
      } catch (error) {
        console.error(`${map} ${tier} ${trailId} seed ${seed}: attempt ${attempt} failed: ${error.message.split('\n')[0]}`);
        await ctx?.close().catch(() => {});
        if (attempt === 3) throw error;
      }
    }
  } finally { await browser.close(); server.kill(); }
  // Score every scheduled event of every run.
  const rows = [];
  let dup = 0;
  for (const r of runs) {
    const log = r.log || [];
    // 12/28: a squeeze that turned into an announced surge logs its own 'surge' when it lands. It belongs to the squeeze, not to the next scheduled surge (squeeze@90 → 95.8 s, surge@96 → 98.4 s was counted as "surge@96 twice").
    const landing = w => log.find(l => l.t > w.t && l.do === 'surge'), handed = new Set(log.filter(l => l.warned).map(landing));
    for (const e of r.script) {
      if (e.do === 'note' || e.do === 'stalker2') continue;
      const arrive = e.at ?? e.t;
      if (arrive > r.t) continue;
      let ok = false, late = null;
      // Hard has two bosses (2026-12-06): the n-th boss event counts when n bosses have spawned.
      if (e.do === 'boss') { ok = (r.boss?.spawns || 0) > r.script.filter(x => x.do === 'boss' && x.t < e.t).length; late = 0; }
      else {
        // The log entry that belongs to this event: the first one at or after its trigger and before the next event's trigger.
        const next = r.script.find(x => (x.t > e.t) && x.do !== 'note');
        const mine = l => !(e.do === 'surge' && handed.has(l)) && l.t >= e.t - .01 && (!next || l.t < next.t - .01) && (l.do === e.do || l.do.startsWith(e.do) || (e.do === 'squeeze' && l.do === 'squeeze→surge'));
        const entry = log.find(mine);
        // An event lands once: a second successful entry means it spawned twice.
        if (log.filter(l => mine(l) && (l.do === 'squeeze' || l.ok)).length > 1) dup++;
        if (entry) {
          ok = entry.do === 'squeeze' ? true : !!entry.ok;
          // 2026-12-13: a squeeze that could not be planned is announced as a surge first; it counts when that surge lands.
          if (entry.warned) { const landed = landing(entry); ok = !!landed?.ok; }
          late = +(entry.t - arrive).toFixed(1);
        }
      }
      rows.push({map: r.map, tier: r.tier, trail: r.trail, seed: r.seed, do: e.do, name: e.name || '', at: arrive, ok, late});
    }
  }
  const summary = {};
  for (const row of rows) {
    const key = `${row.tier} ${row.do}@${row.at}`, s = summary[key] || (summary[key] = {n: 0, ok: 0, late: []});
    s.n++; if (row.ok) { s.ok++; if (row.late !== null) s.late.push(row.late); }
  }
  const total = rows.length, ok = rows.filter(r => r.ok).length;
  // 2026-12-06: dogs come from the ordinary respawns (one in six on Normal and above), not from the script.
  const dogs = runs.map(r => { const bodies = r.born.filter(b => !b.boss); return {tier: r.tier, trail: r.trail, bodies: bodies.length, born: bodies.filter(b => b.dog).length}; });
  // 2026-12-13: does the squeeze come the way the banner says (「前と後ろから」)? Front = within 60° of where the runner is
  // heading, back = more than 120° away. Surges: did the bodies land where the pin pointed?
  const sqs = runs.flatMap(r => (r.sq || []).map(q => ({...q, tier: r.tier})));
  // Since 12/13 the banner switches to 「後ろから」 when only the back can come; that counts as said when it lands back-only.
  const asSaid = q => q.backOnly ? q.saidBack : !q.saidBack && q.front <= 60 && q.back >= 120;
  const warnedFallbacks = runs.reduce((n, r) => n + (r.log || []).filter(l => l.do === 'squeeze→surge' && l.warned).length, 0);
  const unwarned = runs.reduce((n, r) => n + (r.log || []).filter(l => l.do === 'squeeze→surge' && !l.warned && !l.skipped).length, 0);
  // A surge that was announced (banner + pin) but then had no room to land; and one dropped before any banner (honest).
  const announcedMissing = runs.reduce((n, r) => n + (r.log || []).filter(l => l.do === 'surge' && !l.ok && !l.skipped).length, 0);
  const skippedQuietly = runs.reduce((n, r) => n + (r.log || []).filter(l => l.skipped).length, 0);
  const truth = {announcedMissing, skippedQuietly, unannouncedSurges: unwarned, announcedFallbacks: warnedFallbacks, squeezes: sqs.length, asSaid: sqs.filter(asSaid).length, backOnly: sqs.filter(q => q.backOnly).length, backOnlyAnnounced: sqs.filter(q => q.backOnly && q.saidBack).length,
    sideways: sqs.filter(q => !q.backOnly && !asSaid(q)).length,
    surgesWithPin: runs.reduce((n, r) => n + (r.ga || []).length, 0), surgesAtPin: runs.reduce((n, r) => n + (r.ga || []).filter(g => g.sameSpot).length, 0)};
  console.log(JSON.stringify({truth}, null, 1));
  if (process.env.NIGHT_VERBOSE) console.log(JSON.stringify(sqs));
  console.log(JSON.stringify({total, ok, rate: +(ok / Math.max(1, total)).toFixed(3), duplicates: dup, dogs,
    byEvent: Object.fromEntries(Object.entries(summary).map(([k, s]) => [k, {n: s.n, ok: s.ok, maxLate: s.late.length ? Math.max(...s.late) : null}]))}, null, 1));
  const errors = runs.flatMap(r => r.errors);
  if (errors.length) console.log('page errors:', errors.slice(0, 5));
  if (process.env.NIGHT_OUT) fs.writeFileSync(process.env.NIGHT_OUT, JSON.stringify({runs, rows}, null, 1));
  if (process.env.NIGHT_ASSERT) {
    if (errors.length) throw new Error('page errors');
    if (ok / total < .9) throw new Error(`events happened ${ok}/${total} (< 90%)`);
    if (dup) throw new Error(`${dup} events spawned more than once`);
    if (dogs.some(d => d.tier === 'easy' && d.born)) throw new Error('dogs on Easy: ' + JSON.stringify(dogs));
    // 12/13: what the banner says is what comes. Measured: 23/27 squeezes as said (before: 8/27), no announced-but-missing.
    // 12/25: the same build gives anything from 19 to 26 of 27 (16 runs: 84.5% on average), so one pass falls under 75% by chance one time in nine. When it does,
    // two more seeds are run and the passes are counted together.
    // 12/29: up to three passes. 38 runs on GitHub (12/28-29, many builds) averaged 77.6% on the first pass; 15 of them fell under 75% and 7 failed on both passes, while the
    // same scenes came out alike on the build before and after. False alarms with 1 / 2 / 3 passes: at 84.5% 6 / 1 / 0.3 in 100, at 81% 15 / 6 / 3, at 77.6% 28 / 17 / 12.
    // A build where it really is 60% is still caught 92 times in 100.
    const [saidBefore, squeezesBefore, pass] = (process.env.NIGHT_PRIOR || '0,0,1').split(',').map(Number), said = truth.asSaid + saidBefore, squeezes = truth.squeezes + squeezesBefore;
    if (squeezes && said / squeezes < .75) {
      if (pass >= 3) throw new Error(`squeezes as announced ${said}/${squeezes} (< 75%)`);
      console.log(`squeezes as announced ${said}/${squeezes} (< 75%): two more seeds`);
      const more = require('node:child_process').spawnSync(process.execPath, [__filename, dir, port], {stdio: 'inherit', env: {...process.env, NIGHT_SEEDS: pass === 1 ? '3,4' : '5,6', NIGHT_PRIOR: `${said},${squeezes},${pass + 1}`}});
      if (more.status) throw new Error('squeezes as announced: see the next pass');
    }
    if (truth.announcedMissing || truth.unannouncedSurges) throw new Error('announced but missing / unannounced: ' + JSON.stringify(truth));
    const mixed = dogs.filter(d => d.tier !== 'easy'), share = mixed.reduce((n, d) => n + d.born, 0) / Math.max(1, mixed.reduce((n, d) => n + d.bodies, 0));
    if (mixed.length && (share < .08 || share > .28)) throw new Error(`dog share ${share.toFixed(2)} (expected about 1/6)`);
  }
})().catch(e => { console.error(e); process.exit(1); });
