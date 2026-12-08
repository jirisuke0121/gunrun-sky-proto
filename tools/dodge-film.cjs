// Films the auto dodge moves in the real page (docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md): the chasers walk in and bite on their
// own (nothing is forced after placing them 2.6 m away), and after the move the chasers keep chasing, so the clip shows whether the
// dodge really buys distance. Two views from the same run: the player's follow camera (page screenshot, HUD included, real time)
// and a side camera every game step (for 1/2 speed). Wall kick and slide use a real wall / low ceiling found in the map.
// Writes frames to $OUT/<kind>/{f,s}-NNNN.jpg and $OUT/<kind>.json (measured distances). Encode with tools/dodge-film.py.
//   node tools/dodge-film.cjs [kinds...]   (MAP=index|canyon|temple, OUT=browser-evidence/dodge-film)
const fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18931), base = `http://127.0.0.1:${port}/`;
const out = process.env.OUT || 'browser-evidence/dodge-film', page = (process.env.MAP || 'index') + '.html';
const frames = process.env.FRAMES !== '0', sideFrames = frames && process.env.SIDE !== '0';
// SIDE_ONLY=1: only the side camera, every other step, saved as f-NNNN.jpg (for tools/dodge-compare.py: shows what the chasers do behind the player). SIDE_DIST: metres off the line.
const sideOnly = frames && process.env.SIDE_ONLY === '1', sideDist = Number(process.env.SIDE_DIST || 5.5);   // SIDE=0: follow camera only (about twice as fast)
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['wall', 'crowd', 'over', 'kick', 'roll', 'slide', 'chain'];
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
    await ctx.addInitScript(() => window.__hold = true);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
    await p.goto(base + page + '?dodgeDemo=1&shakeMoment=0&parry=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''));
    await p.waitForFunction(() => window.skyAutoDodge && window.skyDodgeDemo && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
    await p.locator('#bStart').click();
    await p.waitForFunction(() => __game.mode === 'play' && document.body.dataset.skyDodgeDemo === 'on');
    if (process.env.PRESS) await p.evaluate(v => { window.__press = v === 'mash' ? 'mash' : +v; }, process.env.PRESS);
    const layers = await p.evaluate(() => document.body.dataset.skyHumanDodgePoses);
    console.log('dodge poses:', layers);
    await p.evaluate(() => {
      const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
      g.S.sendLog = false;
      // The same scenes as the in-game entrance (dodge-demo.js): placed chasers walk in and bite by themselves.
      window.__setup = (kind, seed = 1) => {
        if (!window.skyDodgeDemo.setup(kind, seed)) return false;
        const R = window.__dodgeDemoRun;
        document.getElementById('toast')?.classList.remove('on'); document.getElementById('hint')?.classList.remove('on');
        window.__Z = window.skyDodgeDemo.own;
        window.__run = { kind, home: R.home, A: window.__Z[0], t: 0, trig: null, startDodges: window.skyAutoDodge.counts.dodges, life: c.life, minAfter: Infinity, sideA: R.ang, cam: null,
          camMax: 0, firstPerson: 0, reacts: {}, contact: 0 };
        for (let i = 0; i < 20; i++) { g.cam(dt); skyHumanView.update(dt); }
        return true;
      };
      window.__findSpot = kind => (window.skyDodgeDemo.packs[kind] ? window.skyDodgeDemo.packSpot(kind) : window.skyDodgeDemo.findSpot(kind)) || (kind === 'free' ? {} : null);
      const side = new (g.debug.camera.constructor)(50, 16 / 9, .05, 400);
      window.__step = (wantSide, wantFollow, sideDist = 5.5) => {
        const R = window.__run, A = R.A;
        const k = window.skyTimeScale ? window.skyTimeScale(dt) : 1, gdt = dt * k; R.k = k;
        // PRESS（判定「合わせて押す」?parry=1 を撮るとき）：数字＝合図が出て（判定なしなら追手が構えに入って）からその秒数後にジャンプを 1 回／mash＝1 秒に 5 回の連打。
        if (window.__press != null) {
          const key = type => dispatchEvent(new KeyboardEvent(type, { code: 'Space' }));
          if (R.pressUp) { key('keyup'); R.pressUp = false; }
          const P = window.skyParry;   // 判定が有効なら、合図（構えの 0.2 s 前からの予告を含む）が出た時から数える＝人が見てから押す形
          const wind = P && P.on ? !!P.cue && !P.cue.hit : window.__Z.some(z => !z.dead && z.atkT > 0 && !z.biteHold);
          if (wind && R.windAt === undefined) R.windAt = R.t; if (!wind && !window.skyAutoDodge.flying) R.windAt = undefined;
          const go = window.__press === 'mash' ? R.t - (R.pressAt ?? -9) >= .2 : wind && R.pressedFor !== R.windAt && R.t - R.windAt >= window.__press;
          if (go && !window.skyAutoDodge.flying) { key('keydown'); R.pressUp = true; R.pressAt = R.t; R.pressedFor = R.windAt; R.presses = (R.presses || 0) + 1; }
        }
        g.advance(gdt); g.cam(gdt); skyHumanView.update(gdt); R.t += dt;
        const counts = window.skyAutoDodge.counts;
        if (!R.trig && counts.dodges > R.startDodges) {
          const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
          R.trig = { t: R.t, kind: info.kind, from: { x: c.pos.x, z: c.pos.z }, dir: info.to ? { x: info.to[0] - info.from[0], z: info.to[1] - info.from[1] } : null };
        }
        const near = Math.min(...window.__Z.filter(z => !z.dead).map(z => Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z)));
        if (R.trig && !window.skyAutoDodge.flying && c.onGround) { R.landed = R.landed || { t: R.t, near, x: c.pos.x, y: c.pos.y, z: c.pos.z }; R.minAfter = Math.min(R.minAfter, near); }
        if (c.life < R.life) R.hurt = R.hurt || +R.t.toFixed(2);
        // 余裕：着地してから、よろけていない追手が 1.1 m 以内に来るまで（tools/dodge-respite.cjs と同じ物差し）。
        if (R.landed && R.gap === undefined && window.__Z.some(z => !z.dead && !(z.stun > 0) && Math.abs(z.pos.y - c.pos.y) < 1.2 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.1)) R.gap = +(R.t - R.landed.t).toFixed(2);
        if (R.trig && !R.choice) R.choice = window.skyAutoDodge.lastChoice || {};
        if (window.skyAutoDodge.flying) {
          const cam = g.debug.camera.position;
          R.camMax = Math.max(R.camMax, Math.hypot(cam.x - c.pos.x, cam.z - c.pos.z));
          if (document.body.dataset.skyHumanView !== 'third') R.firstPerson++;
          for (const z of window.__Z) { const r = window.skyDodgeShow?.reaction?.(z); if (r) R.reacts[r.type] = Math.max(R.reacts[r.type] || 0, Math.abs(r.ang)); }
          if (document.body.dataset.skyHumanDodgeContact) R.contact++;
          // 体の大きさ（画面の高さに対する、足〜頭 1.7 m の割合）と、相手が画面に入っているか（引き継ぎ 4 章の判断基準 15〜40%）。
          const view = g.debug.camera, V = view.position.constructor, ndc = (x, y, z) => new V(x, y, z).project(view);
          const feet = ndc(c.pos.x, c.pos.y, c.pos.z), head = ndc(c.pos.x, c.pos.y + 1.7, c.pos.z);
          if (feet.z < 1 && head.z < 1) { (R.body = R.body || []).push(Math.abs(head.y - feet.y) / 2); (R.feet = R.feet || []).push((1 - feet.y) / 2); }
          const a = ndc(A.pos.x, A.pos.y + 1, A.pos.z);
          R.seen = (R.seen || 0) + (a.z < 1 && Math.abs(a.x) < 1 && Math.abs(a.y) < 1 ? 1 : 0); R.flyN = (R.flyN || 0) + 1;
        }
        let url = null;
        if (wantSide) {
          // Side camera: 5.5 m off the dodge line, tracking the player.
          const d = R.trig?.dir, dl = d ? Math.hypot(d.x, d.z) || 1 : 1;
          const ux = d ? d.x / dl : Math.sin(R.sideA), uz = d ? d.z / dl : Math.cos(R.sideA);
          R.cam = R.cam || { x: c.pos.x, z: c.pos.z };
          R.cam.x += (c.pos.x - R.cam.x) * .15; R.cam.z += (c.pos.z - R.cam.z) * .15;
          side.aspect = g.debug.camera.aspect; side.updateProjectionMatrix();
          side.position.set(R.cam.x + uz * sideDist, R.home.y + 1.5 + (sideDist - 5.5) * .35, R.cam.z - ux * sideDist);
          side.lookAt(R.cam.x, R.home.y + 1.1, R.cam.z); side.updateMatrixWorld(true);
          // dodge-show.js paints the chasers' reactions (falls) only for the game camera, so the side view borrows it: move it to the side pose, render, put it back.
          const G = g.debug.camera, keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov };
          G.position.copy(side.position); G.quaternion.copy(side.quaternion); G.fov = side.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
          // The engine hides chasers the player's own camera cannot see (they are behind the player after the dodge): show them for this shot.
          const hidden = window.__Z.filter(z => !z.dead).map(z => z.m?.root).filter(r => r && !r.visible);
          for (const r of hidden) r.visible = true;
          g.debug.renderer.render(g.debug.scene, G); url = g.debug.renderer.domElement.toDataURL('image/jpeg', .92);
          for (const r of hidden) r.visible = false;
          G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        }
        if (wantFollow) g.debug.renderer.render(g.debug.scene, g.debug.camera);
        if (k < 1) { R.slowN = (R.slowN || 0) + 1; R.slowMin = Math.min(R.slowMin ?? 1, k); R.slowAdd = (R.slowAdd || 0) + (1 - k) * dt; }
        return { url, t: R.t, k: +k.toFixed(2), trig: !!R.trig, flying: window.skyAutoDodge.flying, near: +near.toFixed(2), clip: document.body.dataset.skyHumanDodgeClip || '',
          pos: [+(c.pos.x - R.home.x).toFixed(2), +(c.pos.y - R.home.y).toFixed(2), +(c.pos.z - R.home.z).toFixed(2)], st: c.state, A: [+(A.pos.x - R.home.x).toFixed(2), +(A.pos.y - R.home.y).toFixed(2), +(A.pos.z - R.home.z).toFixed(2)], stun: +(A.stun || 0).toFixed(2) };
      };
    });
    for (const kind of kinds) {
      const spot = await p.evaluate(k => window.__findSpot(k), kind);
      if (!spot) { console.log(kind, 'no spot found'); continue; }
      const dir = `${out}/${kind}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      // The chasers' own steps vary from run to run, so the same start does not always give the same move. Try up to TRIES times
      // without frames and report every result; film the first run that gives this move (all results go to the json).
      const tries = [];
      for (let k = 0; k < Number(process.env.TRIES || 1); k++) {
        await p.evaluate(([k, sd]) => window.__setup(k, sd), [kind, k + 1]);
        let chosen = null;
        for (let i = 0; i < 300 && !chosen; i++) { const r = await p.evaluate(() => window.__step(false, false)); if (r.trig) chosen = await p.evaluate(() => window.__run.trig.kind); }
        tries.push(chosen);
        if (chosen === (kind === 'chain' ? 'over' : kind)) break;
      }
      console.log(kind, 'tries', tries.join(' '));
      await p.evaluate(([k, sd]) => window.__setup(k, sd), [kind, tries.length]);
      let fi = 0, si = 0, after = null, log = [];
      for (let step = 0; step < 60 * 6; step++) {
        const follow = step % 2 === 0;
        const r = await p.evaluate(([ws, wf, sd]) => window.__step(ws, wf, sd), [sideOnly ? follow : sideFrames, follow && frames && !sideOnly, sideDist]);
        if (sideOnly) { if (follow) fs.writeFileSync(`${dir}/f-${String(fi++).padStart(4, '0')}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); }
        else if (sideFrames) fs.writeFileSync(`${dir}/s-${String(si++).padStart(4, '0')}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'));
        if (follow && frames && !sideOnly) await p.screenshot({ path: `${dir}/f-${String(fi++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
        log.push([+r.t.toFixed(3), r.trig, r.flying, r.near, r.clip, r.pos, r.st, r.A, r.stun, r.k]);
        if (r.trig && !r.flying && after === null) after = step;
        if (after !== null && step - after >= 60 * Number(process.env.AFTER || 1.5)) break;
        if (!r.trig && step > 60 * 3.5) break;
      }
      const run = await p.evaluate(() => { const R = window.__run; return { trig: R.trig, landed: R.landed, gap: R.gap ?? null, choice: R.choice || null, dy: R.landed ? +(R.landed.y - R.home.y).toFixed(2) : null, minAfter: R.minAfter, hurt: R.hurt || null, kind: R.kind,
        camMax: +R.camMax.toFixed(2), firstPerson: R.firstPerson, body: R.body ? (b => [b[0], b[b.length >> 1], b[b.length - 1]].map(v => +v.toFixed(2)))([...R.body].sort((x, y) => x - y)) : null, seen: R.flyN ? +(R.seen / R.flyN).toFixed(2) : null, feetLow: R.feet ? +Math.max(...R.feet).toFixed(2) : null, reacts: R.reacts, contact: R.contact, slow: { frames: R.slowN || 0, min: +(R.slowMin ?? 1).toFixed(2), added: +(R.slowAdd || 0).toFixed(3), mode: window.skyDodgeShow?.slowMode }, info: JSON.parse(document.body.dataset.skyAutoDodge || '{}') }; });
      fs.writeFileSync(`${out}/${kind}.json`, JSON.stringify({ spot, run, tries, log }, null, 1));
      console.log(kind, JSON.stringify({ trigAt: run.trig?.t?.toFixed(2), chosen: run.trig?.kind, gap: run.gap, dy: run.dy, plan: run.choice && { t: run.choice.respite, enough: run.choice.enough, terrain: run.choice.terrain, best: run.choice.best }, heads: run.info.heads, landedNear: run.landed?.near?.toFixed(2), minAfter: isFinite(run.minAfter) ? run.minAfter.toFixed(2) : null, hurt: run.hurt,
        camMax: run.camMax, firstPerson: run.firstPerson, body: run.body, seen: run.seen, feetLow: run.feetLow, reacts: run.reacts, contact: run.contact, slow: run.slow, frames: fi }));
    }
    console.log('errors', errors);
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
