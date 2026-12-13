// Keyboard and touch input on the actual temple page. Exercise the automatic boarding and impact launch at several frame rates.
const assert = require('node:assert/strict');
const { open } = require('./harness.cjs');

async function check(touch) {
  const { page, context, close, errors } = await open({
    query: '&qa=1&channel=dev&paraglider=0',
    touch, viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 },
  });
  try {
    const session = touch && await context.newCDPSession(page);
    const fingers = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const stick = { id: 1, x: 140, y: 195 };
    const press = async slide => {
      if (!touch) return page.keyboard.press(slide ? 'e' : 'Space');
      const target = page.locator(slide ? '#tSlide' : '#tJump');
      const b = await target.boundingBox();
      const point = { id: 2, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await fingers('touchStart', [stick, point]);
      await fingers('touchEnd', [point]);
    };
    await page.evaluate(() => {
      const g = __game;
      if (!skyPondSkim || skyPondSkim.start || g.P.pos.distanceTo(SKY_TEMPLE.start) > .15)
        throw Error('standard temple must keep its usual start and include the raft');
      g.SCR.off = g.PACE.off = g.MARK.off = true;
      g.GAME.spawnT = g.GAME.surgeT = 1e9;
      for (const enemy of g.zombies) __skyInternals.ue.remove(enemy.m.root);
      g.zombies.length = 0;
      window.advancePond = (ticks,hz) => {
        const c = g.P, ride = window.trial;
        let remaining = ticks/120;
        while (remaining > 1e-7) {
          const dt = Math.min(remaining,1/hz);
          remaining -= dt;
          g.advance(dt);
          const deck = __skyInternals.ue.getObjectByName('Pond gallery deck');
          const e = c.pos.x + 36;
          if (skyPondSkim.phase === 'break' && deck.rotation.z < -.3) ride.broke = true;
          if (skyPondSkim.active && e > 2 && e < 4.2) ride.skim = true;
          if (skyPondSkim.riding && (skyPondSkim.active || skyPondSkim.phase === 'ramp')) {
            const local = deck.worldToLocal(c.pos.clone());
            if (Math.abs(local.y) > .01 || Math.abs(local.z) > .01 || local.x < -.81 || local.x > .01)
              throw Error('rider separated from deck');
            if (skyPondSkim.active) ride.speed = Math.max(ride.speed || 0,c.vel.x);
            if (deck.rotation.z > .5 && c.pos.y > 1) ride.climbed = true;
          }
          if (skyPondSkim.phase === 'impact') {
            const nose = deck.localToWorld(deck.position.clone().set(1.78,0,0));
            if (Math.abs(nose.x+36-16) > .03 || nose.y < 3.4 || nose.y > 4.3)
              throw Error('nose missed riser ' + nose.toArray());
            ride.hit = true;
            if (deck.rotation.z < .35) ride.kick = true;
          }
          if (c.vel.y > 10 && e > 13 && e < 15 && !skyPondSkim.riding) {
            if (!ride.hit) throw Error('rider left before impact');
            ride.launched = true;
          }
          if (e > 16 && e < 20) {
            if (c.onGround || c.state !== 'normal') ride.touched = true;
            if (e > 17.6 && e < 18.4) ride.peak = Math.max(ride.peak,c.pos.y);
          }
          if (!ride.landed && e > 20 && c.state === 'ledge') ride.caught = true;
          if (c.onGround && e > 8 && !ride.landed) ride.landed = c.pos.toArray();
          if (ride.landed && ride.launched && c.pos.y < 4.25) ride.fell = true;
        }
        skySlopeSlide.frame();
        skyPondSkim.frame();
      };
    });
    for (const [description, hz, leap, extra] of [
      ['forward only',120], ['60 fps',60], ['30 fps',30], ['20 fps',20],
      ['slide button on raft',60,null,'slide'], ['standing on deck',60,null,'stand'],
      ['landing on deck',30,null,'drop'], ['release forward on raft',60,null,'release'],
      ['release at 20 fps',20,null,'release'], ['jump during skim',60,249], ['jump on incline',60,301],
    ]) {
      const tick = ticks => page.evaluate(([n,hz])=>window.advancePond(n,hz),[ticks,hz]);
      const direct = extra === 'stand' || extra === 'drop';
      await page.evaluate(extra => {
        const g = __game;
        g.placeAt(SKY_TEMPLE.startPose([-12.3, 28.1, 3.5], [-7.3, 29.72]));
        if (extra === 'stand' || extra === 'drop') {
          const pose = SKY_TEMPLE.startPose([-5.62,30.27,extra === 'stand' ? 3.5 : 5.1],[-8,30]);
          g.placeAt(pose);
          g.P.vel.set(0,0,0);
          g.P.onGround = extra === 'stand';
        }
        window.trial = {peak:0,launched:false};
        if (skyPondSkim.phase !== 'ready') throw Error('deck not restored');
      },extra);
      await tick(12);
      if (!direct) {
        if (touch) {
          await fingers('touchStart', [{ ...stick, y: 280 }]);
          await fingers('touchMove', [stick]);
        } else await page.keyboard.down('w');
      }
      await tick(132);
      if (extra === 'slide') await press(true);
      if (extra === 'release') {
        if (touch) await fingers('touchEnd', []);
        else await page.keyboard.up('w');
      }
      const handsOff = direct || extra === 'release';
      if (leap != null) {
        await tick(leap - 132);
        await press(false);
      }
      await tick(640 - (leap ?? 132));
      if (touch && !handsOff) await fingers('touchEnd', []);
      if (!touch) await page.keyboard.up('w');
      const result = await page.evaluate(() => ({ ...window.trial, riding:skyPondSkim.riding,
        end: __game.P.pos.toArray() }));
      const detail = JSON.stringify({ touch, description, ...result });
      console.log(detail);
      assert.ok(result.broke && result.skim && result.climbed && !result.riding,detail);
      assert.ok(result.speed > 21 && result.hit && result.kick && result.launched,detail);
      assert.ok(result.landed, detail);
      const [x,y,z] = result.landed;
      assert.ok(result.peak > 5.3 && !result.touched && !result.caught,detail);
      // First ground contact belongs to the northwest eave, not the courtyard or the nearer roof.
      assert.ok(x+36 > 27 && x+36 < 28.7 && y >= 4.6 && y < 5.1 && 32-z > 36 && 32-z < 37.3, detail);
      assert.ok(!result.fell && result.end[1] >= 4.3,detail);
      // Releasing the controls should keep the roll on the tiles before the roof stairs.
      if (handsOff) assert.ok(result.end[0]+36 >= 27 && result.end[0]+36 < 29.4 &&
        32-result.end[2] >= 36 && 32-result.end[2] < 38 && result.end[1] >= 4.6 && result.end[1] < 5.1,detail);
      if (description === 'forward only') assert.ok(result.end[1] >= 6.9,detail);
    }
    assert.deepEqual(errors.filter(e => !e.startsWith('console:')), []);
  } finally { await close(); }
}
(async () => { await check(false); await check(true); })().catch(error => { console.error(error); process.exitCode = 1; });
