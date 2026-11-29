// 西の復帰ロープ（rope-stations.js。11/29 の見直しで #6・#7 の2本。?ropes=old の7本は QUERY='&ropes=old'）を、実ゲームの物理で確認する。
//   node bench/rope-stations-browser.cjs
// 各ロープで、助走 → 跳ぶ → つかむ → 漕ぐ（移動入力を押し続ける）→ 緑になったら離す → 着地する台に降りる、までを実行する。
const path = require('node:path'), { spawn } = require('node:child_process');
const { revealHomeControl } = require('./home-controls.cjs');
const root = path.resolve(__dirname, '..'), PORT = Number(process.env.PORT || 8799);
(async () => {
  const { chromium } = require('playwright');
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let failed = 0;
  try {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = [];  page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(600000);
    await page.goto(`http://127.0.0.1:${PORT}/index.html?challengeDebug=1${process.env.QUERY || ''}`);
    await page.waitForFunction(() => window.__game && window.skyRopeStations?.step && window.skyRopeSwing?.step);
    const level = page.locator('[data-difficulty=normal]').first(); await revealHomeControl(page, level); await level.click(); await page.locator('#bStart').click();
    const only = process.env.STATION ? Number(process.env.STATION) : 0, lo = Number(process.env.FROM || 0), hi = Number(process.env.TO || 1e9);
    const OLDJ0 = process.env.OLDJ === '1'; const out = await page.evaluate(async ([only, lo, hi, OLDJ]) => {
      if (OLDJ) window.SKY_ROPE_STATIONS.jumpLike = false;
      const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, RS = window.SKY_ROPE_STATIONS, api = window.skyRopeStations, rope = window.skyRopeSwing, res = {};
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      for (const z of s.Jt) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } s.Jt.length = 0;
      g.SCR.off = g.PACE.off = g.MARK.off = true;
      Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
      const debug = !!only; const run = (st, back, jumpAlong, mode, seconds, lat = 0, rev = false) => {
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
        window.skySwing.reset(); window.skyDash?.reset?.(false); rope.cancel();
        g.GAME.over = false; g.GAME.t = 0; c.life = 3; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play');
        const sg = rev ? -1 : 1, from = [st.px - st.dx * back * sg + st.nx * lat, st.fs, st.pz - st.dz * back * sg + st.nz * lat], yaw = Math.atan2(-st.dx * sg, -st.dz * sg);
        g.placeAt({ x: from[0], y: from[1], z: from[2], yaw });
        Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
        for (let i = 0; i < 12; i++) g.advance(dt);
        key('KeyW', 'keydown');
        const trace = []; let grabV = null, rideId = null, jumped = false, hold = 0, rode = 0, blocked = 0, releasedAt = null, landed = null, t = 0, pressedAt = null, maxAngle = 0, minY = 99, cueSeen = false, wasRiding = false, firstCue = null, maxSpeed = 0, gripMin = 1;
        const rides0 = g.stats.ropeSwings || 0;
        for (let i = 0; i < 120 * seconds; i++) {
          g.advance(dt); t += dt; if (!api.active()) c.yaw = yaw;
          const along = ((c.pos.x - from[0]) * st.dx + (c.pos.z - from[2]) * st.dz) * sg;
          if (!jumped && along >= jumpAlong && c.onGround) { key('Space', 'keydown'); hold = 4; jumped = true; }
          else if (hold > 0 && --hold === 0) key('Space', 'keyup');
          if (api.active()) {
            wasRiding = true; rode += dt; const cur = api.current(); if (rideId === null) { rideId = cur.id; grabV = +((c.pos.x - st.px) * st.nx + (c.pos.z - st.pz) * st.nz).toFixed(2); } maxAngle = Math.max(maxAngle, Math.abs(cur.th)); minY = Math.min(minY, c.pos.y); maxSpeed = Math.max(maxSpeed, Math.abs(cur.w) * RS.L); gripMin = Math.min(gripMin, api.grip());
            if (rode > .25 && !s.oe(c.pos.x, c.pos.y + .012, c.pos.z, c.r, c.h)) { blocked++; if (debug) trace.push(["blk", +(rode).toFixed(2), +c.pos.x.toFixed(2), +c.pos.y.toFixed(2), +c.pos.z.toFixed(2)]); }
            const cue = api.landing(st, cur.th, cur.w, s.U.gravity, cur.e); if (debug && i % 15 === 0) trace.push([+rode.toFixed(2), +(cur.th * 57.3).toFixed(0), +(cur.e.x * st.dx + cur.e.z * st.dz).toFixed(3), +(cur.w * RS.L).toFixed(1), +c.pos.y.toFixed(1), cue.why, cue.u === undefined ? null : +cue.u.toFixed(1), cue.y === undefined ? null : +cue.y.toFixed(2), s.oe(c.pos.x, c.pos.y + .012, c.pos.z, c.r, c.h) ? 0 : 1]);
            if (cue.ok) { cueSeen = true; if (firstCue === null) firstCue = +rode.toFixed(2); }
            const press = mode === 'cue' ? cue.ok && rode > .3 : String(mode).startsWith('early') ? rode > Number(String(mode).split(':')[1] || .45) : false;
            if (press && pressedAt === null) { pressedAt = +rode.toFixed(2); key('Space', 'keydown'); hold = 4; }
          } else if (wasRiding && releasedAt === null) { releasedAt = t; }
          if (debug && releasedAt !== null && landed === null && i % 6 === 0) { const rx = c.pos.x - st.px, rz = c.pos.z - st.pz; trace.push(['air', +(t - releasedAt).toFixed(2), 'u', +(rx * st.dx + rz * st.dz).toFixed(2), 'y', +c.pos.y.toFixed(2), 'vu', +(c.vel.x * st.dx + c.vel.z * st.dz).toFixed(2), 'vy', +c.vel.y.toFixed(2), 'blk', s.oe(c.pos.x, c.pos.y + .012, c.pos.z, c.r, c.h) ? 0 : 1]); }
          if (releasedAt !== null && landed === null && c.onGround) {
            const rx = c.pos.x - st.px, rz = c.pos.z - st.pz;
            landed = { t: +t.toFixed(2), x: +c.pos.x.toFixed(2), y: +c.pos.y.toFixed(2), z: +c.pos.z.toFixed(2), u: +(rx * st.dx + rz * st.dz).toFixed(2), v: +(rx * st.nx + rz * st.nz).toFixed(2) };
            break;
          }
        }
        key('KeyW', 'keyup'); key('Space', 'keyup');
        return { grabV, startV: +((from[0] - st.px) * st.nx + (from[2] - st.pz) * st.nz).toFixed(2), rideId, rides: (g.stats.ropeSwings || 0) - rides0, rode: +rode.toFixed(2), firstCue, pressedAt, maxAngle: +(maxAngle * 57.3).toFixed(0), maxSpeed: +maxSpeed.toFixed(1), minY: +minY.toFixed(2), blocked, cueSeen, gripMin: +gripMin.toFixed(2), landed, trace };
      };
      const onTarget = (st, r) => !!r.landed && Math.abs(r.landed.y - st.land.f) < .06 && r.landed.u > st.land.edge && r.landed.u < st.land.end + .6 && Math.abs(r.landed.v) < 2;
      for (const st of RS.STATIONS) {
        if (only && st.id !== only) continue; if (st.id < lo || st.id > hi) continue;
        const tries = [];
        for (const ja of [2.4, 2.8, 3.2, 3.6]) { const r = run(st, 3.8, ja, 'cue', 14); tries.push({ ja, ...r, ok: r.rides === 1 && r.blocked === 0 && onTarget(st, r) }); }
        const wide = [[3.0, 1.2], [3.0, -1.2], [1.8, 0], [4.2, 0]].map(([ja, lat]) => { const r = run(st, 3.8, ja, 'cue', 14, lat); return r.rides === 1 && r.blocked === 0 && onTarget(st, r) ? 1 : 0; }).join('');
        const walk = run(st, 3.8, 99, 'cue', 3).rides === 0;
        const cl = run(st, 3.8, 2.8, 'never', 14), climb = !!cl.landed && Math.abs(cl.landed.y - st.land.f) < .06 && cl.landed.u > st.land.edge - 1.5, em = run(st, 3.8, 2.8, 'early', 14), early = !!em.landed && em.landed.y >= st.land.f - .06, sweep = [.35, .5, .65, .8, .95, 1.1].map(t0 => { const q = run(st, 3.8, 2.8, 'early:' + t0, 14); return q.landed && q.landed.y >= st.land.f - .06 && q.landed.u > st.land.edge - 2 ? 1 : 0; }).join('');
        // 手の高さの空中へ、前・後ろ・左・右の4か所から入る。向かう先が「つかんだ位置から支点の真下を通る向き」（その向きの前がふさがっていればロープ本来の向き。11/29）になっているか、緑で離したとき予測どおりの所へ着くか。
        const A = api.anchor(st);
        const air = (lat, fwd) => { run(st, 3.8, 99, 'never', .1); api.cancel(); rope.cancel(); const n0 = g.stats.ropeSwings || 0; let releasedAt = null, landed = null, press = false, blocked = 0, dot = null, home = null, pred = null, green = false;
          const x0 = st.px + st.nx * lat + st.dx * fwd, z0 = st.pz + st.nz * lat + st.dz * fwd, ex = A.x - x0, ez = A.z - z0, el = Math.hypot(ex, ez);
          g.placeAt({ x: x0, y: st.parkY, z: z0, yaw: Math.atan2(-ex, -ez) });
          c.onGround = false; c.vel.set(ex / el * 5, 1, ez / el * 5); c.state = 'normal'; c.coyote = 0; key('KeyW', 'keydown');
          for (let i = 0, rode = 0; i < 120 * 14; i++) { g.advance(dt); if (api.active()) { rode += dt; const cur = api.current(); if (dot === null) { dot = +(cur.e.x * ex / el + cur.e.z * ez / el).toFixed(3); home = +(cur.e.x * st.dx + cur.e.z * st.dz).toFixed(3); } if (!s.oe(c.pos.x, c.pos.y + .012, c.pos.z, c.r, c.h) && rode > .3) blocked++; const cue = api.landing(st, cur.th, cur.w, s.U.gravity, cur.e); if (cue.ok && rode > .3 && !press) { press = true; green = true; pred = cue; key('Space', 'keydown'); } } else { if (press) { key('Space', 'keyup'); press = false; } if (rode > 0 && releasedAt === null) releasedAt = i; }
            if (releasedAt !== null && c.onGround) { landed = { x: c.pos.x, z: c.pos.z, y: +c.pos.y.toFixed(2) }; break; } }
          const rides = (g.stats.ropeSwings || 0) - n0; key('KeyW', 'keyup'); api.cancel(); rope.cancel();
          const err = green && landed ? +Math.hypot(landed.x - pred.x, landed.z - pred.z).toFixed(2) : null;
          return { rides, blocked, dot, home, green, err, landedY: landed && landed.y, ok: rides === 0 || rides >= 1 && (dot > .6 || home > .99) && blocked <= 2 && (!green || (landed && err < 1.2 && Math.abs(landed.y - pred.y) < .15)) }; };
        const rv = air(0, -2.2), rv2 = air(2.4, 0), rv3 = air(-2.4, 0), rv4 = air(0, 2.2); const back = rv.ok && rv2.ok && rv3.ok && rv4.ok && [rv, rv2, rv3, rv4].filter(x => x.rides >= 1).length >= 2; // どの向きも通り道がふさがる場所では掴まない（めり込まない）
        // 手の高さの空中に、横へずらして入る（前向きの速さ 5 m/s）。ずれ 2.6 m ではつかまず、1.2 m ではつかむ。
        const probe = (lat, ang = 0) => { run(st, 3.8, 99, 'never', .1); api.cancel(); rope.cancel(); const n0 = g.stats.ropeSwings || 0;
          g.placeAt({ x: st.px + st.nx * lat - st.dx * 1.5, y: st.parkY, z: st.pz + st.nz * lat - st.dz * 1.5, yaw: Math.atan2(-st.dx, -st.dz) });
          c.onGround = false; c.vel.set((st.dx * Math.cos(ang) + st.nx * Math.sin(ang)) * 5, 1, (st.dz * Math.cos(ang) + st.nz * Math.sin(ang)) * 5); c.state = 'normal'; c.coyote = 0;
          for (let i = 0; i < 36; i++) { g.advance(dt); if (api.active()) break; } const ride = (g.stats.ropeSwings || 0) - n0; api.cancel(); rope.cancel(); return ride; };
        const side = probe(2.6) === 1 && probe(-2.6) === 1 && probe(1.2) === 1 && probe(2.6, Math.PI) === 1 && probe(0, Math.PI / 2) === 1 && probe(4.4) === 0;
        // 斜め・横ずれで入って、離さずに振り続ける（2026-11-29）。振れの途中で物に当たって手が離れる（＝途中で落ちる）ことが無いか。
        // 体が地形に重なった時間が0、手が離れるのは握力切れ（またはよじ登り）だけ、を確かめる。
        const fan = (deg, lat) => { run(st, 3.8, 99, 'never', .1); api.cancel(); rope.cancel(); const n0 = g.stats.ropeSwings || 0;
          const a = deg * Math.PI / 180, ex = st.dx * Math.cos(a) - st.dz * Math.sin(a), ez = st.dx * Math.sin(a) + st.dz * Math.cos(a);
          const ax = st.px + st.nx * lat, az = st.pz + st.nz * lat, sx = ax - ex * 3.8, sz = az - ez * 3.8, yaw = Math.atan2(-ex, -ez);
          for (const k of Object.keys(g.keys)) g.keys[k] = false; g.placeAt({ x: sx, y: st.fs, z: sz, yaw }); for (let i = 0; i < 12; i++) g.advance(dt);
          if (!c.onGround || Math.abs(c.pos.y - st.fs) > .15) return null; // 助走の位置が屋根の外
          key('KeyW', 'keydown'); let jumped = false, hold = 0, rode = 0, overlap = 0, endGrip = null, why = null;
          for (let i = 0; i < 120 * 11; i++) { g.advance(dt); if (!api.active()) c.yaw = yaw;
            if (!jumped && (c.pos.x - sx) * ex + (c.pos.z - sz) * ez >= 2.9 && c.onGround) { key('Space', 'keydown'); hold = 4; jumped = true; } else if (hold > 0 && --hold === 0) key('Space', 'keyup');
            if (api.active()) { rode += dt; if (rode > .25 && !s.oe(c.pos.x, c.pos.y + .012, c.pos.z, c.r, c.h)) overlap++; }
            else if (rode > 0 && endGrip === null) { endGrip = api.grip(); why = api.lastRelease()?.why; break; } }
          key('KeyW', 'keyup'); key('Space', 'keyup'); const rides = (g.stats.ropeSwings || 0) - n0; api.cancel(); rope.cancel();
          return { deg, lat, rides, rode: +rode.toFixed(2), overlap, why, endGrip: endGrip === null ? null : +endGrip.toFixed(2), ok: rides === 0 || (overlap === 0 && (why === 'grip' || why === 'climb')) }; };
        const fanRuns = []; for (const deg of [-40, -20, 0, 20, 40]) for (const lat of [-1.5, 0, 1.5]) { const r = fan(deg, lat); if (r) fanRuns.push(r); }
        const hold = { tried: fanRuns.length, grabbed: fanRuns.filter(r => r.rides).length, ok: fanRuns.every(r => r.ok) && fanRuns.filter(r => r.rides).length >= 3, bad: fanRuns.filter(r => !r.ok) };
        res[st.id] = { hold, wide, walk, side, back, climb, early, sweep, climbLanded: cl.landed && [cl.landed.u, cl.landed.y, cl.rode], earlyLanded: em.landed && [em.landed.u, em.landed.y, em.rode], rvDebug: only ? [rv, rv2, rv3, rv4] : undefined, backLanded: [rv, rv2, rv3, rv4].map(x => [x.dot, x.green, x.err, x.landedY]), fs: st.fs, f: st.land.f, okCount: tries.filter(t => t.ok).length, rode: tries.map(t => t.rode), firstCue: tries.map(t => t.firstCue), landed: tries.map(t => t.landed && [t.landed.u, t.landed.y]), rides: tries.map(t => t.rides), blocked: tries.map(t => t.blocked), tries: tries.map(t => t.ok ? 1 : 0).join(''), trace: only ? tries[1].trace : undefined, ci: only ? { r: c.r, h: c.h } : undefined };
      }
      return res;
    }, [only, lo, hi, OLDJ0]);
    for (const [id, r] of Object.entries(out)) {
      if (r.trace) console.log(JSON.stringify(r.ci), '\n' + r.trace.map(x => x.join(' ')).join('\n')); if (r.rvDebug) console.log('REV', JSON.stringify(r.rvDebug));
      const ok = r.okCount >= 2 && r.walk && r.side && r.back && r.hold.ok; if (!ok) failed++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} #${id} 床${r.fs}→${r.f}m 斜め・横ずれで入って離さない→途中で落ちない=${r.hold.ok}(${r.hold.grabbed}/${r.hold.tried}つかんだ${r.hold.bad.length ? ' ' + JSON.stringify(r.hold.bad) : ''}) 成功(跳ぶ位置4通り) ${r.tries} 前後左右どこから掴んでも向きが変わり予測どおり着地=${r.back} 離さず前へ押す→縁へよじ登る=${r.climb}${JSON.stringify(r.climbLanded)} 早く離す→縁へ届く=${r.early} 離す時刻を変えて台へ着く(.35〜1.1秒)=${r.sweep}${JSON.stringify(r.earlyLanded)} 広げた判定(横±1.2m・早め・遅め) ${r.wide} 歩いて通るだけで不つかみ=${r.walk} どの位置・向きからでも掴む（横2.6m・後ろ向き・真横）／4.4mは掴まない=${r.side} つかんだ回数${JSON.stringify(r.rides)} 乗っていた秒${JSON.stringify(r.rode)} 緑までの秒${JSON.stringify(r.firstCue)} 着地(u,y)${JSON.stringify(r.landed)} 体が重なった${JSON.stringify(r.blocked)}`);
    }
    if (errors.length) { failed++; console.log('FAIL ページのエラー', errors.slice(0, 3)); }
  } finally { await browser.close(); server.kill(); }
  if (failed) { console.error(`${failed} 件の確認に失敗`); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
