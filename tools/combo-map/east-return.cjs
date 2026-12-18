// 東の橋 → 塔を飛び越える → 外周 → 北東の角 → 東の倉の台 → 取っ手 → 屋根 → フックで橋、を 1 本で通す（docs/COMBO_PLAN_2026-12-17.md 13 章）。
//   node tools/combo-map/east-return.cjs <arm> <quiet|live> [回数 6] [port]     OUT=… TRACE=1 TAIL=0（倉の台で止める）
// arm：
//   wait    ＝今の地図。角で止まってフックの待ちを消す（ChatGPT 側の warehouse-run.cjs と同じ入力）
//   detour  ＝今の地図。外周を南へ走って折り返し、止まらずに待ちを消す
//   nowait  ＝今の地図。角で待たずに跳ぶ（待ちが残るので落ちるはず）
//   bar1h   ＝?combo=bar1。角で待たずに跳ぶ → 鉄棒（北向き）→ 振って待つ → 待ちが切れたら、つかまったままフック
//   bar1r   ＝?combo=bar1。同じ → 待ちが切れる前へ振れで離す → 空中でフック
//   bar1early＝?combo=bar1。最初の前へ振れで離す（待ちが残る＝落ちるはず。奈落が残っているかの確認）
//   barline ＝?combo=barline。西へ振れる鉄棒 2 本を渡って倉の台へ（フックは使わない。2 本めを離した後は後ろ入力で減速）
// quiet＝追手なし・無敵。live＝ふつうの夜（ノーマル）。橋の西に 1 回置いた後は、置き直し・無敵・フックの待ちの短縮なし。走者は撃たない・かわさない。
// CHASE=3：live のとき、始めに追手 3 体を橋の上（人のすぐ後ろ）へ置く。
// LAPS=1：live のとき、橋に戻ったら橋の西（x 20.5）へ走って折り返し、2 分まで回り続ける（フックの待ちが残っていたら押す位置で待つ）。周の数・噛まれ・持った秒を出す。
// LATE=コマ数：決めの入力（今の地図＝空中フック／bar1h＝鉄棒からのフック／bar1r＝離した後のフック／barline＝離す）を、押せるようになってから何コマ遅らせても通るか（人が押す余地の幅）。
// HANGTICK=1：取っ手にぶら下がる間もフックの待ちが進んだら、の見積もり（走者が待ちを手で減らす。ゲームは変えない）。
// フックの的は指定しない（向きを合わせて押すだけ。ゲームが的を選ぶ）。入り方は回ごとに横ずれ ±0.3 m・向き ±5°。
const fs = require('node:fs'); const { open } = require('../temple/harness.cjs');
const [arm, mode, runs, port] = [process.argv[2] || 'wait', process.argv[3] || 'quiet', +process.argv[4] || 6, +process.argv[5] || 9380];
const query = (arm.startsWith('bar1') ? '&combo=bar1' : arm === 'barline' ? '&combo=barline' : '') + '&manualFire=1' + (process.env.CHASE ? '&chaseN=' + process.env.CHASE : '') + (process.env.QUERY || '');
(async () => {
  const res = [];
  for (let n = 0; n < runs; n++) {   // 1 回ごとに開き直す
    const { page, close, errors } = await open({ page: 'index.html', difficulty: 'normal', query, port, viewport: { width: 844, height: 390 } });
    try {
      await page.addScriptTag({ path: __dirname + '/../flow/lib.js' });
      const r = await page.evaluate(({ n, arm, mode, trace, tail, laps, LATE, HT }) => {
        const { g, c, K, yawTo, jump } = F, I = __skyInternals; const rr = g.debug.renderer; rr.render = rr.clear = () => {};
        const live = mode === 'live', chase = +(new URLSearchParams(location.search).get('chaseN') || 0), BRAKE = +(new URLSearchParams(location.search).get('brake') || 42);
        const key = t => { for (const w of [window, document]) w.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); };
        let v = (4242 + n * 7919) >>> 0; if (live) Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        const offset = n ? .30 * Math.sin(2.4 * n) : 0, angle = n ? 5 * Math.sin(4.1 * n) : 0, yaw0 = -Math.PI / 2 + angle * Math.PI / 180;
        if (live) { g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60); }
        else { g.setMode('play'); g.S.sendLog = false; }
        const zone = p => p.y > 13.5 && p.x > 39 && p.x < 47 ? '塔の上' : p.y > 11 && p.x > 16 && p.x < 36.5 ? '橋' : p.x > 46 && p.z < -11.5 && p.z > -14.3 && p.y > 3.5 ? '北の階段' : p.x > 51 && p.y > 1.5 && p.y < 4.5 ? '外周' : p.x > 30 && p.x < 39 && p.z < -12 && p.y > 3 ? '北東の家・倉' : p.x < 15 ? '中央より西' : p.y < 1 ? '東の地面' : 'ほか';
        let Zset = null, Zfix = null; const zinfo = () => { const live1 = g.zombies.filter(z => !z.dead && !z.remove); const near = live1.map(z => Math.hypot(z.pos.x - c.pos.x, z.pos.y - c.pos.y, z.pos.z - c.pos.z)); const cnt = {}; for (const z of (Zset || live1)) { const k = z.dead || z.remove ? '消えた' : zone(z.pos); cnt[k] = (cnt[k] || 0) + 1; } return { near: near.length ? +Math.min(...near).toFixed(1) : null, n: live1.length, same: cnt, at: (Zset || []).map(z => z.dead || z.remove ? null : [Math.round(z.pos.x), Math.round(z.pos.y), Math.round(z.pos.z), +Math.hypot(z.pos.x - c.pos.x, z.pos.y - c.pos.y, z.pos.z - c.pos.z).toFixed(0)]) }; };
        g.placeAt({ x: 19, y: 12.02, z: -3.6 + offset, yaw: yaw0 }); c.vel.set(0, 0, 0); c.hookCD = 0;
        // CHASE=n：始めに、追手 n 体を橋の上（人の 1.6〜6 m 後ろ）へ置く（最初の 1 回だけ。あとは動かさない）。同じ追手がどこへ向かったかを見るため
        if (live && chase) { const spots = [[17.4, 12, -2.6], [17.4, 12, -4.6], [13, 11.4, -3.1], [12, 11.4, -3.6]]; const zs = g.zombies.filter(z => !z.dead && !z.remove).slice(0, chase); zs.forEach((z, k) => { z.pos.set(...spots[k]); z.vel.set(0, 0, 0); z.onGround = true; z.node = -1; z.path = null; z.fall = null; }); Zfix = zs; }
        const quiet = () => { if (live) return; g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
        const pos = () => [c.pos.x, c.pos.y, c.pos.z].map(x => +x.toFixed(2)), cd = () => +Math.max(0, c.hookCD || 0).toFixed(2);
        const r = { n, arm, mode, ev: {}, trace: [], bars: [], bites: [], stops: {} };
        const mark = name => { r.ev[name] = { f: i, t: +(i / 60).toFixed(2), p: pos(), cd: cd(), v: +Math.hypot(c.vel.x, c.vel.z).toFixed(1), ...(live ? { z: zinfo() } : {}) }; };
        let stage = 'run', i = 0, enter = 0, seen = false, prev = '', life = c.life, tapK = null, swingSeen = 0, fwd = 0, hangT = 0, lastBar = '', minV = 99, stopF = 0, jumped = false;
        const f0 = g.stats.falls || 0; const to = s => { stage = s; enter = i; jumped = false; };
        const steer = (x, z, rate = .09) => { const dx = x - c.pos.x, dz = z - c.pos.z, d = yawTo(dx, dz) - c.yaw, df = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += Math.max(-rate, Math.min(rate, df)); K.KeyW = Math.abs(df) < 1.2; return Math.hypot(dx, dz); };
        const press = () => { g.frameOnce(0); c.hookPressed = true; };
        const tgt = () => { g.frameOnce(0); return g.hookTarget(); };
        r.laps = []; const t0 = g.GAME.t; let hl = 0, readyAt = -1;
        for (; i < 60 * (laps ? 124 : 40); i++) {
          quiet(); K.KeyW = false; K.KeyS = false; const st = c.state, SW = window.skySwing.active, HG = !!window.skyLedgeHang?.active?.();
          if (trace && (i % 10 === 0 || prev !== st)) r.trace.push([i, stage, st, ...pos(), c.onGround ? 1 : 0, cd()]); prev = st;
          if ((g.stats.falls || 0) > f0) { r.fail = 'fall'; r.failStage = stage; mark('fall'); break; }
          if (live && c.life < life) { r.bites.push({ t: +(i / 60).toFixed(1), stage, p: pos() }); } life = c.life;
          if (live && g.GAME.over) { r.fail = 'dead'; r.failStage = stage; break; }
          if (i - enter > 60 * 9) { r.fail = 'timeout'; r.failStage = stage; mark('timeout'); break; }
          if (c.onGround && st === 'normal' && Math.hypot(c.vel.x, c.vel.z) < 1 && stage !== 'run') r.stops[stage] = (r.stops[stage] || 0) + 1;
          if (stage === 'back') { if (steer(20.5, -3.6, .14) < 1.2) to('run'); }
          else if (stage === 'run') { K.KeyW = true; c.yaw = r.laps.length ? yawTo(1, 0) : yaw0; c.pitch = 0; if (c.pos.x >= 27 && c.hookCD > 0) { K.KeyW = false; r.waitBridge = (r.waitBridge || 0) + 1; } else if (c.pos.x >= 27) { if (live) Zset = Zfix || g.zombies.filter(z => !z.dead && !z.remove && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 18); mark('press'); press(); to('fly'); } }
          else if (stage === 'fly') { if (st === 'hook') seen = true; if (!seen && i - enter > 6) { r.fail = 'no-hook'; break; } if (seen && st !== 'hook' && !c.onGround) steer(60.6, -13);
            if (seen && st !== 'hook' && c.onGround) { mark('outer'); if (!(c.pos.x > 55 && c.pos.y < 3.9)) { r.fail = 'not-outer'; break; } to('north'); } }
          else if (stage === 'north') { if (c.pos.y < 2.6 && i - enter >= 2 && !jumped && c.onGround) { jump(); jumped = true; }
            const CX = arm === 'wait' ? 60.8 : 60.45, CZ = arm === 'wait' ? -13.68 : -12.9, dC = Math.hypot(CX - c.pos.x, CZ - c.pos.z);   // 止まらない型は、角の手前の内側の点から北西へ切り込む（角の点まで行ってから曲がると、階段の縁の物に引っかかる回があった＝走者の舵）
            if (arm === 'detour' && !r.turned && (c.hookCD || 0) - (dC + 3) / 6 > .25 && c.pos.z < 3.2) { steer(60.75, 3.6, .12); r.south = +c.pos.z.toFixed(1); }
            else { if (arm === 'detour' && !r.turned && r.south != null) r.turned = pos(); if (steer(CX, CZ, .12) < .48) { mark('corner'); to(arm === 'wait' ? 'turn' : 'edge'); } } }
          else if (stage === 'turn') { steer(52, -22.5); K.KeyW = false; if (i - enter >= 18 && (c.hookCD || 0) <= .65) to('edge'); }
          else if (stage === 'edge') { if (arm === 'wait') { const d = .78 - c.yaw; c.yaw += Math.max(-.14, Math.min(.14, Math.atan2(Math.sin(d), Math.cos(d)))); K.KeyW = true; } else steer(59.6, -14.75, .16);   // 角で止まらない型は、踏み切る点へ向けて曲がる
            c.pitch = 0; if (c.pos.x <= 60.25 && c.onGround) { jump(); mark('takeoff'); to('jump'); } }
          else if (stage === 'jump' || stage === 'air') { c.pitch = 0; K.KeyW = true;
            if (arm.startsWith('bar1') && stage === 'jump') c.yaw = yawTo(56.3 - c.pos.x, -17.4 - c.pos.z); else if (arm === 'barline' && stage === 'jump') c.yaw = yawTo(56.6 - c.pos.x, -15.3 - c.pos.z); else c.yaw = c.pos.z < -15.22 || stage === 'air' ? Math.PI / 2 : .78;
            if (arm === 'barline' && stage === 'air' && r.bars.length >= 2) { K.KeyW = false; K.KeyS = c.pos.x < BRAKE; }
            if (SW) { if (SW.bar.id !== lastBar) { lastBar = SW.bar.id; r.bars.push([SW.bar.id, i, cd()]); if (!r.ev.grab) mark('grab'); } to('bar'); fwd = 0; }
            else if (c.pos.x < 58.2 && !c.onGround && !(c.hookCD > 0) && arm !== 'barline') { const a = tgt(); if (a?.[0] === 36.2 && ++hl > LATE) { c.hookPressed = true; mark('hook2'); to('hook2'); } }
            if (stage !== 'bar' && c.onGround && c.pos.y > 3 && c.pos.x < 39) { mark('platform'); to('plat'); } }
          else if (stage === 'bar') { c.yaw = Math.PI / 2; c.pitch = 0; K.KeyW = true;
            if (!SW) { to('air'); readyAt = -1; }
            else { const ready = SW.angle >= .7 && SW.omega > 1.1, fwdNow = SW.omega > 0 && SW.angle > .15; if (ready && !SW._c) { SW._c = 1; fwd++; } if (!ready) SW._c = 0;
              if (arm === 'bar1h') { if (!(c.hookCD > 0)) { const a = tgt(); if (a?.[0] === 36.2 && ++hl > LATE) { c.hookPressed = true; mark('hook2'); r.hookFrom = 'bar'; to('hook2'); } } }
              else if (arm === 'bar1r') { if (ready && (c.hookCD || 0) <= .3 && tapK == null) { key('keydown'); tapK = 2; mark('release'); } }
              else { if (ready && readyAt < 0) readyAt = i; if (readyAt >= 0 && i - readyAt >= LATE && tapK == null) { key('keydown'); tapK = 2; readyAt = -1; r.relAng = (r.relAng || []).concat(+SW.angle.toFixed(2)); if (!r.ev.release) mark('release'); } } } }
          else if (stage === 'hook2') { if (st === 'hook') r.second = c.hook.slice(0, 3); if (r.second && st !== 'hook' && c.onGround) { mark('platform'); to('plat'); } }
          else if (stage === 'plat') { if (!tail) { r.done = Math.abs(c.pos.y - 3.4) < .2; break; }
            if (HG) { mark('hang'); to('hang'); hangT = 0; }
            else { const d = steer(34.75, -16.55, .2); if (jumped || (d < .4 && i - enter >= 8) || (c.onGround && c.pos.x < 34.75 && c.pos.z < -16.3)) { c.yaw = yawTo(33.3 - c.pos.x, -18.5 - c.pos.z); K.KeyW = true; if (c.onGround && !jumped && Math.abs(Math.atan2(c.vel.x, c.vel.z) - Math.atan2(33.3 - c.pos.x, -18.5 - c.pos.z)) < .5) { jump(); jumped = true; r.hangJump = pos(); } } } }   // 台に着いたら、西向きの勢いを取っ手の向きへ曲げてから跳ぶ（止まらない）
          else if (stage === 'hang') { K.KeyW = true; if (HG && HT && c.hookCD > 0) c.hookCD = Math.max(0, c.hookCD - 1 / 60); if (HG) { if (++hangT % 18 === 0 && tapK == null) { key('keydown'); tapK = 2; } } else if (c.onGround && c.pos.y > 11.2) { mark('roof'); to('roof'); } else if (c.onGround && c.pos.y < 4) { r.fail = 'hang-drop'; r.failStage = stage; break; } }
          else if (stage === 'roof') { const hx = 29 - c.pos.x, hz = -10 - c.pos.z; c.yaw = yawTo(hx, hz); c.pitch = Math.atan2(13 - c.pos.y - c.eye, Math.hypot(hx, hz)); steer(31.2, -20.2, 0); K.KeyW = Math.hypot(31.2 - c.pos.x, -20.2 - c.pos.z) > 1.2 && false;
            if (!(c.hookCD > 0)) { const a = tgt(); if (a?.[0] === 29) { c.hookPressed = true; mark('hook3'); to('hook3'); } } }
          else if (stage === 'hook3') { if (st === 'hook') r.third = c.hook.slice(0, 3); if (!r.third && i - enter > 12) { r.rehook = (r.rehook || 0) + 1; delete r.ev.hook3; to('roof'); }   // 噛まれて掛からなかった → 押し直す
            if (r.third && st !== 'hook' && c.onGround) { mark('bridge'); r.done = c.pos.y > 11.5 && c.pos.y < 12.6; if (!laps || !r.done) break; r.laps.push(+(i / 60).toFixed(1)); seen = false; lastBar = ''; r.bars = []; r.second = r.third = null; r.turned = null; r.south = null; for (const k of ['outer', 'corner', 'takeoff', 'grab', 'release', 'hook2', 'platform', 'hang', 'roof', 'hook3']) delete r.ev[k]; to('back'); } }
          if (tapK != null && --tapK <= 0) { key('keyup'); tapK = null; }
          if (stage !== 'run' && stage !== 'fly' && stage !== 'north' && !r.ev.platform) minV = Math.min(minV, Math.hypot(c.vel.x, c.vel.y, c.vel.z));
          if (c.hookPressed) g.frameOnce(1 / 60); else if (live) g.frameOnce(1 / 60); else g.advance(1 / 60);
        }
        for (const k of Object.keys(K)) K[k] = false; key('keyup');
        r.survived = +(g.GAME.t - t0).toFixed(1); r.over = !!g.GAME.over; r.rush = (() => { const q = window.skyCampRush?.stats || {}; return { returns: q.returns, returnDrops: q.returnDrops, loops: q.loops, loopDrops: q.loopDrops, camp: q.waves }; })();
        r.end = pos(); r.stage = stage; r.sec = +(i / 60).toFixed(2); r.life = c.life; r.minV = +minV.toFixed(1); r.falls = (g.stats.falls || 0) - f0;
        for (const k of Object.keys(r.stops)) r.stops[k] = +(r.stops[k] / 60).toFixed(2);
        return r;
      }, { n, arm, mode, trace: !!process.env.TRACE, tail: process.env.TAIL !== '0', laps: process.env.LAPS === '1', LATE: +(process.env.LATE || 0), HT: process.env.HANGTICK === '1' });
      res.push(r); const e = r.ev, T = k => e[k] ? e[k].t : '-';
      if (process.env.LAPS === '1') console.log(arm, n, '持った', r.survived, r.over ? '(終了)' : '', 'ライフ', r.life, '周', r.laps.length, r.laps.join('/'), '噛', r.bites.map(b => b.t + b.stage).join(' '), '失敗', r.fail || '-', r.failStage || '', '橋で待ち', +((r.waitBridge || 0) / 60).toFixed(1), JSON.stringify(r.rush));
      else console.log(arm, n, r.done ? 'OK' : 'NG:' + (r.fail || r.stage) + '@' + (r.failStage || ''), '外周', T('outer'), '角', T('corner'), '踏切', T('takeoff'), '(待ち', e.takeoff?.cd, ') 鉄棒', r.bars.map(b => b[0].slice(-1)).join(''), '離す', T('release'), 'フック', T('hook2'), '台', T('platform'), '(待ち', e.platform?.cd, ') 屋根', T('roof'), '(待ち', e.roof?.cd, ') 橋', T('bridge'), '止まり', JSON.stringify(r.stops), '最低速', r.minV, '噛', r.bites.length, 'end', r.end.join(','));
      if (errors.length) console.log('errors', errors.slice(0, 2));
    } finally { await close(); }
    fs.writeFileSync(process.env.OUT || `/tmp/east-return-${arm}-${mode}.json`, JSON.stringify(res));
  }
})().catch(e => { console.error(e); process.exit(1); });
