// Drive the actual movement bindings. Freeze the clock between inputs to sample both sides of the timing window.
const assert = require('node:assert/strict');
const { open } = require('./harness.cjs');

const standard = process.argv.includes('--standard');
const secondFloor = process.argv.includes('--second-floor');
const tower = secondFloor || process.argv.includes('--pagoda');
const bar = tower ? 'pagoda-east-grip' : 'kodo-timber-grip';
const routeStart = tower ? [[70.75, 31.05, secondFloor ? 7.6 : 13.6], [74.6, 31.05]] : [[41.75, 54.05, 3.6], [24, 54.05]];
const spawn = tower ? {x:34.75,y:secondFloor ? 7.61 : 13.61,z:.95} : {x:5.75,y:3.61,z:-22.05};

const calm = '&campRush=0&returnRush=0&loopRush=0&flingFoe=0&pack=0&tv=noambush';

async function check(touch) {
  const { page, context, close, errors } = await open({
    // 同じ始点へ何度も置き直して近道を繰り返す検査なので、戻りの先回り（12/13、追手が落ちてくる）と、滑り板へ降りてくる追手（12/27、fling-foe.js。噛まれた直後に始点へ戻すと、よろけの間の押しが捨てられる）は切る。
    // 12/29：塔の四層に着くと出る待ち伏せ（temple-ambush の 2 体）も切る。9.7 秒に湧いて歩いて来て、7 本め（約 29 秒）の直前に噛む回があり、よろけの間に置き直すのでジャンプが捨てられた（5 回に 2 回ほど落ちた）。居座り・小さい輪の先回りも同じ理由で切る。
    query: standard ? '&paraglider=0&channel=dev&qa=1' + calm
      : '&' + (tower ? 'pagodaVent' : 'kodoVent') + '=1&paraglider=0&channel=dev&qa=1' + calm + (secondFloor ? '&ventFloor=2' : ''),
    touch,
    viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }
  });
  try {
    const origin = { id: 1, x: 140, y: 280 }, stick = { ...origin, y: 195 };
    const session = touch && await context.newCDPSession(page);
    const fingers = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const forward = async () => {
      if (!touch) return page.keyboard.down('w');
      await fingers('touchStart', [origin]);
      await fingers('touchMove', [stick]);
    };
    const jump = async () => {
      if (!touch) return page.keyboard.press('Space');
      const b = await page.locator('#tJump').boundingBox();
      const button = { id: 2, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await fingers('touchStart', [stick, button]);
      await fingers('touchEnd', [button]);
    };
    const tick = n => page.evaluate(n => {
      for (let i = 0; i < n; i++) __game.advance(1 / 120);
    }, n);
    if (standard) {
      const ready = await page.evaluate(() => ({
        normalSpawn: !skyTempleStart() && __game.P.pos.distanceTo(SKY_TEMPLE.start) < .15,
        hall: SKY_TEMPLE.MAP.bars.some(bar => bar.id === 'kodo-timber-grip'),
        floor2: SKY_TEMPLE.MAP.ropes.some(rope => rope.id === 102 && rope.park[2] === 7.6),
        floor4: SKY_TEMPLE.MAP.bars.some(bar => bar.id === 'pagoda-east-grip'),
        version: skyChallenge.version,
      }));
      assert.deepEqual(ready, {
        normalSpawn: true, hall: true, floor2: true, floor4: false, version: 'corridor-balanced-score-v17-temple',
      });
      await page.evaluate(args => __game.placeAt(SKY_TEMPLE.startPose(...args)), routeStart);
    }
    assert.ok(await page.evaluate(p => __game.P.pos.distanceTo(p) < .1, spawn), 'start near ' + bar);
    // Isolate traversal across repeats; the shared hunt clock would otherwise keep spawning enemies.
    await page.evaluate(() => {
      __game.SCR.off = __game.PACE.off = __game.MARK.off = true;
      __game.GAME.spawnT = __game.GAME.surgeT = 1e9;
      const S = __game.SCRIPT; if (S) S.length = 0;   // 30 秒の群れなど、夜の出来事も止める（最後の 1 本は 41 秒まで続く）
      for (const enemy of __game.zombies) __skyInternals.ue.remove(enemy.m.root);
      __game.zombies.length = 0;
      window.ventLife = __game.P.life;
    });
    // 追手が 1 体でも来たら、「跳べなかった」ではなく、どの追手が来たかで落とす。
    const alone = async at => {
      const seen = await page.evaluate(() => ({ bitten: ventLife - __game.P.life, foes: __game.zombies.map(z => z.born || z.kind || '?') }));
      assert.ok(!seen.bitten && !seen.foes.length, 'chasers during ' + at + ': ' + JSON.stringify(seen));
    };
    const samples = secondFloor ? [.155, .04, .285, -.22, .005, .33, null] : [.65, .51, .95, -.15, .44, 1.06, null];
    for (const angle of samples) {
      const perfect = angle !== null && (secondFloor ? angle >= .035 && angle <= .31 : angle >= .5 && angle <= 1);
      await page.evaluate(args => __game.placeAt(args ? SKY_TEMPLE.startPose(...args) : skyTempleStart()), standard ? routeStart : null);
      await tick(10);
      await forward();
      await tick(34);
      await jump();
      const caught = await page.evaluate(({angle, bar, secondFloor}) => {
        for (let i = 0; i < 160; i++) {
          __game.advance(1 / 120);
          if (secondFloor) {
            const rope = skyRopeStations.current();
            if (rope?.id === 102 && rope.th >= (angle ?? 0)) return i + 1;
          } else if (skySwing.active?.bar.id === bar && skySwing.active.angle >= (angle ?? 0)) return i + 1;
        }
        return false;
      }, {angle, bar, secondFloor});
      await alone('approach ' + angle);
      assert.ok(caught, JSON.stringify(await page.evaluate(()=>({p:__game.P.pos.toArray(),state:__game.P.state,mode:__game.mode,stick:__skyInternals.inputState.on,over:__game.GAME.over}))));
      if (angle !== null) await jump();
      const end = await page.evaluate(({tower, waitForDrop, frames}) => {
        const c = __game.P;
        const releaseX = c.pos.x, releaseY = c.pos.y, mouthX = SKY_TEMPLE.at(tower ? 86.3 : 25.5,0,0)[0];
        let peak = releaseY, mouthSeconds = null, mouthDrop = null, uprightFlight = 0, landing = null;
        let inPassage = false, exitPeak = 0, lowCamera = false, clearedBridge = false;
        for (let i = 0; i < (waitForDrop ? 1350 : 480); i++) {
          __game.advance(1 / 120);
          const {x,y,z} = c.pos, e = x+36, n = 32-z;
          if (mouthSeconds === null) peak = Math.max(peak, y);
          if (mouthSeconds === null && c.h < .85 && (tower ? x >= mouthX : x <= mouthX)) {
            mouthSeconds = (i+1)/120;
            mouthDrop = releaseY-y;
          }
          if (mouthSeconds === null && !c.onGround && c.h >= 1.7 && c.state === 'normal') uprightFlight += 1/120;
          if (c.h < .85 && (tower ? e > 86.56 && n > 33 && n < 40 : e < 25.3 && n > 56)) {
            inPassage = true;
            if (!lowCamera) {
              __game.cam(1/120);
              lowCamera = c.eye < .74 && c.eye > .2;
            }
          }
          if (inPassage && n > (tower ? 40.5 : 59.5) && !c.onGround) exitPeak = Math.max(exitPeak, y);
          if (!landing && c.onGround) landing = {e,n,y,seconds:(34 + frames + i + 1)/120};
          if (c.onGround && y < .1 && e > 88.4 && n > 29.7 && n < 32.7) clearedBridge = true;
        }
        return { peak, mouthSeconds, mouthDrop, releaseDistance: Math.abs(releaseX-mouthX), uprightFlight, inPassage,
          lowCamera, exitPeak, landing, clearedBridge, x: c.pos.x, y: c.pos.y, z: c.pos.z, ground: c.onGround };
      }, {tower, frames: caught, waitForDrop: tower && !secondFloor && angle === null});
      await alone('flight ' + angle);
      const info = JSON.stringify(end);
      assert.equal(end.inPassage, perfect, info);
      if (perfect) {
        assert.ok(end.lowCamera && end.releaseDistance > (secondFloor ? 5 : 9.5) && end.uprightFlight >= .85, info);
        if (tower) {
          assert.ok(end.mouthSeconds >= 1.15 && end.mouthSeconds < 1.6, info);
          if (secondFloor) {
            assert.ok(end.peak > 8.3 && end.peak < 9.5, info);
            assert.ok(end.landing?.seconds < 3.85, info);
          }
          assert.ok(secondFloor ? end.mouthDrop > 3 && end.mouthDrop < 4.5 : end.mouthDrop > 9, info);
          assert.ok(end.landing?.n > 43 && end.landing.n < 47 && Math.abs(end.landing.y-2.3) < .04, info);
        } else {
          assert.ok(end.releaseDistance > 10 && end.mouthSeconds >= .9 && end.mouthSeconds < 1.4, info);
          assert.ok(end.landing?.n > 59.5 && Math.abs(end.landing.y-3.5) < .04 && end.exitPeak > 4.6, info);
        }
      } else if (tower) {
        assert.ok(end.landing?.y < .1 && end.landing.e < 86.3 && end.clearedBridge, info);
      } else assert.ok(end.x < -12 && end.y < .1, info);
      if (secondFloor) assert.equal(await page.evaluate(() => skyTempleBell.strikes), 0);
      if (touch) await fingers('touchEnd', []); else await page.keyboard.up('w');
      console.log(touch ? 'touch' : 'desktop', angle, end);
    }
    const approaches = tower ? [[[83,31.05,0], [88,31.05]], [[87.3,44,2.3], [87.3,39]]]
      : [[[21.7,55,0], [28,55]], [[24.8,60,3.5], [24.8,55]]];
    for (const [start, face] of approaches) {
      await page.evaluate(([p, target]) => __game.placeAt(SKY_TEMPLE.startPose(p, target)), [start, face]);
      await tick(10);
      await forward();
      await jump();
      const entered = await page.evaluate(tower => {
        for (let i = 0; i < 200; i++) {
          __game.advance(1 / 120);
          const c = __game.P;
          const {x, y, z} = c.pos;
          if (tower && x > 50.3 && x < 52.1 && z < 1.65 && z > -8 && y > 3.2 && y < 3.3) return true;
          if (!tower && x < -10.7 && x > -11.75 && z < -23.7 && z > -25.8 && y > 3.4 && y < 3.65) return true;
        }
        return false;
      }, tower);
      assert.equal(entered, false, 'direct jump from ' + start);
      if (secondFloor) assert.equal(await page.evaluate(() => skyTempleBell.strikes), 0);
      if (touch) await fingers('touchEnd', []); else await page.keyboard.up('w');
    }
    // The full length of each mouth is too low for ordinary slide/jump bodies, in either direction.
    assert.ok(await page.evaluate(tower => {
      const { oe, c } = __skyInternals;
      for (const [e,n] of tower ? [[86.65,31.05],[87.3,39.9]] : [[25.15,55],[24.8,57.9]]) {
        const [x,y,z] = SKY_TEMPLE.at(e,n,tower ? 3.25 : 3.49);
        if (oe(x,y,z,c.r,.9) || oe(x,y,z,c.r,1.75) || !oe(x,y,z,c.r,.74)) return false;
      }
      return true;
    }, tower));
    assert.deepEqual(errors.filter(e => !e.startsWith('console:')), []);
  } finally { await close(); }
}

(async () => { await check(false); await check(true); })().catch(e => { console.error(e); process.exitCode = 1; });
