// Auto dodge: the "don't confuse the player" rules (docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md, chapter 5), in the real page.
// Phone with the default automatic camera, thumb held as a runner would. Positions are controlled; not a person.
//   O3  camera heading unchanged across the dodge (< 0.02 rad), running heading kept during it
//   O4  with the thumb held, the dodge goes to the thumb's side (within 60°)
//   C   under a low roof the jumps are skipped and the runner slides past the attacker
//   O8  "auto-dodged" once per player
//   O9  the gauge is in the skill dock, is not a button, and a tap explains it
//   O10 counts ride along in the play record (diagnostics.perf.autoDodge)
//   O11 no dodge in first person
const assert = require('node:assert/strict'), fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18861), base = `http://127.0.0.1:${port}/`, out = 'browser-evidence/auto-dodge-controls';
(async () => {
  let browser, server;
  try {
    fs.mkdirSync(out, { recursive: true });
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    // ---------- phone, automatic camera ----------
    {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
      await ctx.addInitScript(() => { window.__hold = true; try { localStorage.removeItem('sky.autoDodgeSeen'); } catch {} });
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      await p.goto(base + 'index.html?camera=after&controlpick=0&hookGuide=0&lang=ja&parry=0&dodgeSlow=0');
      await p.waitForFunction(() => window.skyAutoDodge && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('#bStart').tap();
      await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1 && skyFollowCamera.active);
      const r = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.GAME.spawnT = g.GAME.surgeT = Infinity;
        const alive = s.Jt.filter(z => !z.dead), A = alive[0];
        for (const z of alive.slice(1)) z.dead = true;
        const frame = () => { g.advance(dt); g.cam(dt); skyHumanView.update(dt); A.vel.set(0, A.vel.y, 0); };
        const thumb = a => Object.assign(s.inputState, { on: true, id: 1, x: Math.sin(a), y: -Math.cos(a) });
        const release = () => Object.assign(s.inputState, { on: false, id: null, x: 0, y: 0 });
        // An open spot: a path node with flat floor and nothing up to 3.4 m for 4 m in at least 14 of 16 directions.
        const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
        const openDirs = (x, y, z) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
          for (let d = .3; d <= 4 && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.4) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
        const far = n => Math.abs(n.x) < 70 && Math.abs(n.z) < 40, spot = g.NAV.nodes.find(n => far(n) && openDirs(n.x, n.y, n.z) === 16) || g.NAV.nodes.find(n => far(n) && openDirs(n.x, n.y, n.z) >= 14);   // 12/30：全方向が開けた所を先に。14 だけだと町の縁の板が選ばれ、親指の側に降りる床が無い回があった
        if (!spot) throw Error('no open spot');
        c.pos.set(spot.x, spot.y + .001, spot.z); c.vel.set(0, 0, 0); c.onGround = true;
        for (let i = 0; i < 30; i++) frame();
        const home = c.pos.clone(); window.__home = home.clone();
        const res = {};
        // Run with the thumb 50° to the right of "up" for 0.6 s, then get bitten from the front (relative to travel).
        // The attacker comes from the side opposite the thumb, so the thumb's side is open and the attacker is not on it.
        // The facing is chosen where 0.6 s of running stays on flat ground (the test is about controls, not terrain).
        function bitten(thumbAngle, setupRoof, attackerSide = Math.sign(thumbAngle) || 1) {
          let ok = false;
          for (let k = 0; k < 16 && !ok; k++) {
            window.skyAutoDodge.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel();
            c.pos.copy(home); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 0;
            c.yaw = k * Math.PI / 8; skyFollowCamera.view.yaw = c.yaw;
            A.pos.set(home.x + 40, home.y, home.z + 40);
            thumb(thumbAngle);
            for (let i = 0; i < 36; i++) frame();
            const v = Math.hypot(c.vel.x, c.vel.z), ux = c.vel.x / (v || 1), uz = c.vel.z / (v || 1);
            // ...and the thumb's way stays open for a 3.5 m dodge (same floor, nothing in the way), so a fallback is not mistaken for a failure.
            let clear = true;
            for (let d = .3; d <= 3.6 && clear; d += .15) {
              const x = c.pos.x + ux * d, z = c.pos.z + uz * d;
              clear = s.oe(x, c.pos.y + .1, z, .35, 3.4) && s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - c.pos.y) < .3);
            }
            ok = c.onGround && c.state === 'normal' && v > 3 && clear;
          }
          if (!ok) return { dodged: false, reason: 'no flat open run-up' };
          c.invuln = 0;
          const tx = -Math.sin(c.yaw), tz = -Math.cos(c.yaw), sx = Math.cos(c.yaw), sz = -Math.sin(c.yaw);
          const side = setupRoof ? 0 : -attackerSide;
          A.pos.set(c.pos.x + tx * (side ? .2 : .9) + sx * side * .9, c.pos.y, c.pos.z + tz * (side ? .2 : .9) + sz * side * .9); A.vel.set(0, 0, 0);
          Object.assign(A, { stun: 0, atkT: .2, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false });
          const restore = setupRoof?.(c.pos.clone());
          const before = { view: skyFollowCamera.view.yaw, yaw: c.yaw, wish: window.skyAutoDodge._wish() };
          const life = c.life; s.hurtPlayerFromZombie(A);
          const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
          const dodged = c.life === life, stun = A.stun;
          let maxView = 0, maxYaw = 0, landed = false, wasAir = false, states = new Set(), t = 0, viewAfter = skyFollowCamera.view.yaw;
          for (let i = 0; i < 120; i++) {
            frame(); t += dt; states.add(c.state);
            if (!c.onGround) wasAir = true;
            if (window.skyAutoDodge.flying) maxYaw = Math.max(maxYaw, Math.abs(wrap(c.yaw - before.yaw)));
            if (window.skyAutoDodge.holdView) { viewAfter = skyFollowCamera.view.yaw; maxView = Math.max(maxView, Math.abs(wrap(viewAfter - before.view))); }
            if (!window.skyAutoDodge.holdView && !window.skyAutoDodge.flying) { landed = true; break; }
          }
          restore?.();
          release(); for (let i = 0; i < 10; i++) frame();
          const wishAng = before.wish && info.to ? Math.acos(Math.max(-1, Math.min(1,
            ((info.to[0] - info.from[0]) * before.wish.x + (info.to[1] - info.from[1]) * before.wish.z) / Math.hypot(info.to[0] - info.from[0], info.to[1] - info.from[1])))) : null;
          return { dodged, kind: info.kind, wished: info.wished, wishAng: wishAng && +wishAng.toFixed(3), maxView: +maxView.toFixed(4),
            viewDiff: +Math.abs(wrap(viewAfter - before.view)).toFixed(4), maxYaw: +maxYaw.toFixed(4), landed, t: +t.toFixed(2), states: [...states],
            away: +Math.hypot(c.pos.x - A.pos.x, c.pos.z - A.pos.z).toFixed(2), stun: +stun.toFixed(2) };
        }
        res.right = bitten(.87);
        res.left = bitten(-.87);
        // Low roof everywhere within 2.6 m (1.2 m above the floor): jumps fail overhead, a slide fits under it and can stand up past it.
        const realFree = s.oe;
        res.slide = bitten(0, at => {
          s.oe = (x, y, z, r, h) => (Math.hypot(x - at.x, z - at.z) < 2.6 && y + h > at.y + 1.2 && y < at.y + 3) ? false : realFree(x, y, z, r, h);
          return () => { s.oe = realFree; };
        });
        s.oe = realFree;
        const note = document.getElementById('autoDodgeNote');
        res.note = { text: note?.textContent || null, seen: localStorage.getItem('sky.autoDodgeSeen') };
        const gauge = document.getElementById('autoDodgeGauge'), rect = gauge?.getBoundingClientRect(), dock = document.getElementById('skillDock');
        res.gauge = gauge && { inDock: dock.contains(gauge), tag: gauge.tagName, button: gauge.matches('button,[role=button]'), label: gauge.textContent,
          w: Math.round(rect.width), h: Math.round(rect.height), top: Math.round(rect.top), bottom: Math.round(rect.bottom), dockTop: Math.round(dock.getBoundingClientRect().top), right: Math.round(rect.right), firstLeft: Math.round(dock.querySelector('.player-skill,#tFlash').getBoundingClientRect().left),
          barW: Math.round(gauge.querySelector('.adg-bar').getBoundingClientRect().width), barH: Math.round(gauge.querySelector('.adg-bar').getBoundingClientRect().height) };
        res.record = window.skyPerfTrace?.snapshot?.()?.autoDodge || null;
        return res;
      });
      // Second dodge after the notice faded: the notice must not come back.
      await p.waitForTimeout(1700);
      const second = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, A = s.Jt.find(z => !z.dead);
        window.skyAutoDodge.reset(); window.skyBite?.reset?.(); c.pos.copy(window.__home); c.vel.set(0, 0, 0); c.invuln = 0; c.onGround = true; c.state = 'normal';
        A.pos.set(c.pos.x + .9, c.pos.y, c.pos.z); A.vel.set(0, 0, 0); Object.assign(A, { stun: 0, atkT: .2, act: null, biteHold: false });
        const life = c.life; s.hurtPlayerFromZombie(A);
        return { dodged: c.life === life, noteOpacity: document.getElementById('autoDodgeNote').style.opacity };
      });
      await p.locator('#autoDodgeGauge').tap();
      const tapText = await p.evaluate(() => ({ text: document.getElementById('autoDodgeNote').textContent, op: document.getElementById('autoDodgeNote').style.opacity, mode: __game.mode }));
      await p.screenshot({ path: `${out}/phone.png` });
      // First person: no dodge (O11).
      const fp = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, A = s.Jt.find(z => !z.dead), dt = 1 / 60;
        skyHumanView.setFirstPerson(true);
        for (let i = 0; i < 5; i++) { g.advance(dt); skyHumanView.update(dt); }
        window.skyAutoDodge.reset(); window.skyBite?.reset?.(); c.pos.copy(window.__home); c.vel.set(0, 0, 0); c.invuln = 0; c.onGround = true; c.state = 'normal';
        A.pos.set(c.pos.x + .9, c.pos.y, c.pos.z); A.vel.set(0, 0, 0); Object.assign(A, { stun: 0, atkT: .2, act: null, biteHold: false });
        const skipped = window.skyAutoDodge.counts.skipped, life = c.life; s.hurtPlayerFromZombie(A);
        const r = { view: skyHumanView.view, dodged: c.life === life, skipped: window.skyAutoDodge.counts.skipped - skipped };
        c.life = life; skyHumanView.setFirstPerson(false); return r;
      });
      console.log('phone', JSON.stringify({ ...r, second, tapText, fp }));
      for (const k of ['right', 'left']) {
        const t = r[k];
        assert.ok(t.dodged && t.landed, `${k}: dodged and landed`);
        assert.ok(t.maxView < .02 && t.viewDiff < .02, `${k}: camera heading held (max ${t.maxView}, after ${t.viewDiff})`);
        assert.ok(t.maxYaw < .02, `${k}: running heading kept during the dodge (${t.maxYaw})`);
        assert.ok(t.wished && t.wishAng <= Math.PI / 3 + .01, `${k}: went to the thumb's side (${t.wishAng} rad)`);
      }
      assert.equal(r.slide.kind, 'slide', 'low roof → slide');
      assert.ok(r.slide.dodged && r.slide.states.includes('slide') && r.slide.stun >= .5, 'slid under it, attacker staggered');
      assert.equal(r.note.text, '自動でかわした'); assert.equal(r.note.seen, '1');
      assert.ok(second.dodged && second.noteOpacity === '0', 'the notice is shown once per player');
      assert.ok(r.gauge?.inDock && r.gauge.tag === 'DIV' && !r.gauge.button && r.gauge.barW === 56 && r.gauge.barH === 5, 'thin gauge in the dock, not a button');
      assert.ok(r.gauge.right <= r.gauge.firstLeft - 4, 'the gauge sits left of the skill buttons (the game notices appear above them)');
      assert.equal(tapText.text, '自動で出ます'); assert.equal(tapText.op, '1'); assert.equal(tapText.mode, 'play');
      assert.ok(r.record && r.record.dodges >= 3 && r.record.byKind.slide >= 1 && r.record.cooldown === 8, 'counts ride along in the play record');
      assert.ok(fp.view === 'first' && !fp.dodged && fp.skipped === 1, 'no dodge in first person');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    // ---------- PC: the gauge is drawn (the old round mark showed only its text there) ----------
    {
      const ctx = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 720 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      await p.goto(base + 'index.html?lang=en');   // 既定（12/08 から手動のゲージ「かわし」）
      await p.waitForFunction(() => window.skyAutoDodge && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && document.getElementById('autoDodgeGauge'));
      await p.waitForTimeout(1500);
      const g = await p.evaluate(() => { const el = document.getElementById('autoDodgeGauge'), b = el.querySelector('.adg-bar').getBoundingClientRect();
        return { label: el.textContent, barW: Math.round(b.width), barH: Math.round(b.height), old: !!document.getElementById('tAutoDodge'), visible: b.width > 0 && getComputedStyle(el).visibility !== 'hidden' }; });
      await p.screenshot({ path: `${out}/pc.png` });
      console.log('pc', JSON.stringify(g));
      assert.ok(g.visible && g.barW === 56 && g.barH === 5 && !g.old && g.label === 'Dodge', 'PC gauge drawn, translated (manual gauge by default), old mark gone');
      assert.deepEqual(errors, []);
      await ctx.close();
    }
    console.log('PASS auto dodge controls: camera held, thumb side, slide under a roof, notice once, gauge not a button, record, first person');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
