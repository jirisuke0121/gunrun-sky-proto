// 空中キック（12/08、docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 25 章）を実ページで撮る：跳んでいる途中に前の追手が構える → 合図を見て押す →
// 宙で止まって蹴る（大きいスロー）→ 近くの乗れる物へ着地 → 追手はよろけてから追ってくる。ゲームの画面（追うカメラ・HUD つき）を実時間 30 コマ/秒で。
// スローは各ページのループと同じに掛ける（skyTimeScale）。乗れる物は bench/air-kick-browser.cjs と同じ組の探し方で、着地できた最初の組。
//   node tools/air-kick-film.cjs   (OUT=フォルダ、既定は browser-evidence/air-kick-film。動画は OUT/air-kick.mp4)
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { open, root } = require('./temple/harness.cjs');
const out = path.resolve(root, process.env.OUT || 'browser-evidence/air-kick-film'), port = +(process.env.PORT || 8879);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  for (const f of fs.readdirSync(out)) if (/^f-\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(out, f));
  const { page, errors, close } = await open({ page: 'index.html', port, query: '&campRush=0&shakeMoment=0', difficulty: 'normal', viewport: { width: 960, height: 540 } });
  try {
    await page.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && __skyInternals.Jt.some(z => !z.dead));
    // 組を探す（撮らずに試す）。
    const pick = await page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, S = skyDodgeShow, dt = 1 / 60, n = g.NAV.nodes;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const Z = s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) z.dead = true;
      window.__Z = Z;
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      for (let i = 0; i < n.length; i += 3) {
        const a = n[i];
        for (let j = 0; j < n.length; j += 2) {
          const b = n[j], dy = b.y - a.y; if (dy < .6 || dy > 2.2) continue;
          const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 2.2 || d > 3.3) continue;
          const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
          // 追手は反対側 4 m から歩いてくる：その道に床と経路の点が続いているか
          let ok = true; for (let k = 1; k <= 8 && ok; k++) ok = g.nodeAt(a.x - ux * k * .5, a.y + .1, a.z - uz * k * .5) >= 0 && s.oe(a.x - ux * k * .5, a.y + .05, a.z - uz * k * .5, .35, 1.8);
          if (!ok || !s.oe(a.x, a.y + .05, a.z, .35, 2.8)) continue;
          A.reset(); P.reset(); P.cool = 3; S.reset?.();
          // bench/air-kick-browser.cjs と同じ試し方：人は床 +0.8 m を上へ、追手は前 1.6 m で構える → 合図から 0.15 s で押す。
          c.pos.set(a.x, a.y + .8, a.z); c.vel.set(0, 3, 0); c.state = 'normal'; c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.invuln = 0; c.life = 3; c.airT = .3; c.yaw = Math.atan2(ux, uz);
          Z.pos.set(a.x - ux * 1.6, a.y, a.z - uz * 1.6); Z.vel.set(0, 0, 0);
          Object.assign(Z, { stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true });
          const up0 = A.counts.airUp || 0;
          for (let k = 0; k < 9; k++) g.frameOnce(dt);
          key('Space', 'keydown'); g.frameOnce(dt); key('Space', 'keyup');
          for (let k = 0; k < 150 && (A.flying || !c.onGround); k++) g.frameOnce(dt);
          if ((A.counts.airUp || 0) > up0) return { a: [a.x, a.y, a.z], u: [ux, uz], dy };
          break;
        }
      }
      return null;
    });
    if (!pick) throw new Error('乗れる物の組が見つからない');
    console.log('組', JSON.stringify(pick));
    // 撮る：組を見つけたのと同じ場面（bench/air-kick-browser.cjs と同じ）。人は床 +0.8 m を上へ跳んでいる途中、追手は前 1.6 m で構える →
    // 合図から 0.15 s で押す → 宙で止まって蹴る（大きいスロー）→ 乗れる物へ着地 → 追手はよろけてから起きる。
    // 歩いてくる追手に合わせて跳ぶ撮り方は、コマの合間にページが動いて毎回ずれたのでやめた。1 コマ＝ゲームの 2 フレーム（スローはページのループと同じ skyTimeScale）。
    for (let take = 1; take <= 4; take++) {
      for (const f of fs.readdirSync(out)) if (/^f-\d+\.jpg$/.test(f)) fs.unlinkSync(path.join(out, f));
      await page.evaluate(({ a, u }) => {
        const g = __game, c = g.P, A = skyAutoDodge, P = skyParry, S = skyDodgeShow, Z = window.__Z;
        A.reset(); P.reset(); P.cool = 3; S.reset?.(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel?.();
        // カメラを落ち着かせる（撮らない）：人は床に立ち、追手は 4 m 後ろ。
        c.pos.set(a[0], a[1] + .02, a[2]); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 9; c.life = 3; c.yaw = Math.atan2(u[0], u[1]);
        Z.pos.set(a[0] - u[0] * 4, a[1], a[2] - u[1] * 4); Z.vel.set(0, 0, 0); Object.assign(Z, { stun: 9, atkT: 0, atkCD: 5 });
        for (let i = 0; i < 40; i++) g.frameOnce(1 / 60);
        c.pos.set(a[0], a[1] + .8, a[2]); c.vel.set(0, 3, 0); c.onGround = false; c.coyote = 0; c.jumpBuf = 0; c.invuln = 0; c.airT = .3; c.yaw = Math.atan2(u[0], u[1]);
        Z.pos.set(a[0] - u[0] * 1.6, a[1], a[2] - u[1] * 1.6); Z.vel.set(0, 0, 0);
        Object.assign(Z, { stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true });
        window.__film = { y0: a[1], frames: 0, pressed: -1, t: 0, log: [], kicked: false, landedUp: null };
      }, pick);
      let n = 0;
      for (let shot = 0; shot < 120; shot++) {
        await page.evaluate(() => {
          const g = __game, c = g.P, Z = window.__Z, F = window.__film;
          let k = 1;
          for (let i = 0; i < 2; i++) {
            if (F.frames === 9) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); F.pressed = F.t; }
            const s = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; k = Math.min(k, s); g.frameOnce(1 / 60 * s); F.t += 1 / 60 * s; F.frames++;
            if (F.frames === 10) dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
            if (skyAutoDodge.flight?.airKick) F.kicked = true;
            if (F.kicked && F.landedUp === null && !skyAutoDodge.flying && c.onGround) F.landedUp = +(c.pos.y - F.y0).toFixed(2);
          }
          F.log.push({ t: +F.t.toFixed(3), k: +k.toFixed(2), d: +Math.hypot(Z.pos.x - c.pos.x, Z.pos.z - c.pos.z).toFixed(2), y: +c.pos.y.toFixed(2), fly: skyAutoDodge.flying, beat: skyDodgeShow.beat?.name || null });
        });
        await page.screenshot({ path: path.join(out, `f-${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 80 });
      }
      const F = await page.evaluate(() => ({ kicked: __film.kicked, up: __film.landedUp }));
      console.log('撮った', take, JSON.stringify(F));
      if (F.kicked && F.up > .4) break;
    }
    const info = await page.evaluate(() => ({ film: window.__film, stats: skyParry.stats, counts: { air: skyAutoDodge.counts.air || 0, airUp: skyAutoDodge.counts.airUp || 0 }, last: document.body.dataset.skyAutoDodge || null }));
    fs.writeFileSync(path.join(out, 'air-kick.json'), JSON.stringify({ pick, ...info }, null, 1));
    console.log('空中キック', info.stats.airKicks || 0, '乗れる物へ', info.counts.airUp, '最後', info.last);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(out, 'f-%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', path.join(out, 'air-kick.mp4')]);
    console.log('動画', path.join(out, 'air-kick.mp4'), 'ページのエラー', errors.filter(e => !/favicon|Failed to load resource/.test(e)).length);
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
