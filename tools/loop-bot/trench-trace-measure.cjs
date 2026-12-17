// 溝の輪を、本人の線をなぞる走者／四角い走者で測り、先回りの「検出 → 引き上げ → 到着 → 噛む」のどこで切れるかを出す。
// square＝走る（6.0 m/s）／walk＝12/16 までの走者と同じ歩き（4.6 m/s）
//   node tools/loop-bot/trench-trace-measure.cjs trace|square|walk 16 extreme [port]     QUIET=1 追手なし  PRESS=react|redAim  QUERY='&loopLead=1'  SEED0=0  OUT=file.jsonl
// 再現：steady.cjs（仮想時計・絵の乱数は別の列・試行ごとに開き直し）。同じ試行番号なら同じ結果。
// 乱数：出現・追手はゲームの Math.random（試行番号で固定）。押す人の遅れは別の列。開始の点も試行番号で決める（版を変えても同じ）。
const fs = require('node:fs'); const { steady } = require('./steady.cjs');
const [bot, seeds, diff, port] = [process.argv[2] || 'trace', +process.argv[3] || 1, process.argv[4] || 'extreme', +process.argv[5] || 8900];
(async () => {
  const { page, close, fresh } = await steady({ port, difficulty: diff, query: '&manualFire=1' + (process.env.QUERY || '') });
  const SEED0 = +process.env.SEED0 || 0;
  for (let k = SEED0; k < SEED0 + seeds; k++) {
  await fresh();
  if (bot === 'trace') { await page.evaluate(l => { window.__LINE = l; }, require('./trench-line.json')); await page.addScriptTag({ path: __dirname + '/trench-trace.js' }); }
  else { await page.evaluate(w => { window.__R = 4.5; window.__RUN = !w; }, bot === 'walk'); await page.addScriptTag({ path: __dirname + '/old-town-trench.js' }); }
    const r = await page.evaluate(({ bot, k, model, quiet }) => {
      const g = __game, c = g.P, rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {}; window.__vclock.on(); const frame = () => { __vclock.step(1000 / 60); g.frameOnce(1 / 60); };
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
      const hush = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) frame();
      if (bot === 'trace') { const st = LOOP.starts(), i0 = st[(k * 37) % st.length]; LOOP.start(i0); g.placeAt(LOOP.startPoint(i0)); } else { g.placeAt({ x: -4.5, y: 8.05, z: -1.5, yaw: 0 }); LOOP.start(); }
      c.vel.set(0, 0, 0);
      // 押す人（trench-measure.cjs と同じ）
      const P = window.skyParry; P?.reset?.(); const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      let rv = (77 + k * 104729) >>> 0; const rnd = () => ((rv = (Math.imul(rv, 1664525) + 1013904223) >>> 0) / 4294967296);
      const delay = () => Math.max(.18, Math.min(.55, .3 + .06 * Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd())));
      let upAt = -1, lastPress = -9, lastSeq = P?.cueSeq ?? 0, reactAt = -1, redSeq = -1, presses = 0;
      const press = t => { key('Space', 'keydown'); upAt = t + .05; lastPress = t; presses++; };
      window.__keyJump = model === 'none' ? null : () => { if (g.GAME.t - lastPress > .15) press(g.GAME.t); };
      const pressStep = () => { const t = g.GAME.t; if (upAt >= 0 && t >= upAt) { key('Space', 'keyup'); upAt = -1; }
        if (model === 'none' || !P?.on) return;
        if (model === 'redAim') { if (P.tier === 'red' && P.cueSeq !== redSeq && !(P.coolLeft > 0)) { redSeq = P.cueSeq; press(t); } return; }
        if (P.cueSeq !== lastSeq) { lastSeq = P.cueSeq; if (P.cue && reactAt < 0) reactAt = t + delay(); }
        if (reactAt >= 0 && t >= reactAt - 1e-6) { reactAt = -1; if (!(P.coolLeft > 0)) press(t); } };
      // 先回りの 1 回ごと：camp-rush.js が落とす直前の、引き上げられる追手の数・空き（測るだけ。動きは変えない）
      const cost = e => { const n = g.nodeAt(e.pos.x, e.pos.y + .1, e.pos.z), q = n >= 0 ? g.FIELD[n] : Infinity; return q < Infinity ? q : 999; };
      const waves = []; window.__loopDebug = { push(o) {
        const A = g.zombies.filter(e => !e.dead && !e.remove), free = A.filter(e => !e.boss && !e.stalker && !e.act && !e.fall && !e.rise && e.onGround);
        waves.push({ t: o.t, spots: o.spots, alive: A.length, cap: window.skyChallenge.cap(0), want: o.want ?? null, boss: A.filter(e => e.boss).length, busy: A.length - free.length, close: free.filter(e => cost(e) <= 12).length, far: free.filter(e => cost(e) > 12).length, dropped: 0 }); } };
      const post = g.postAt, seen = new Set(), falls = [];
      const led = new Set(), bites = []; let life = c.life, ground = 0, n = 0, ahead = 0, aheadN = 0;
      const S = window.skyCampRush.stats; let ld = S.loopDrops | 0;
      for (let i = 0; i < 60 * (quiet ? 60 : 125) && !g.GAME.over; i++) {
        if (quiet) hush();
        LOOP.step(); pressStep(); frame();
        n++; if (c.onGround) ground++; if (window.skyCampRush.lead?.now) led.add(window.skyCampRush.lead.now.e);
        for (const e of g.zombies) if (e.born === 'camp' && !seen.has(e)) { seen.add(e); falls.push({ e, t: g.GAME.t, at: [e.spawnAnchor.x, e.spawnAnchor.z], act: null, pass: null, min: 99 }); }
        if ((S.loopDrops | 0) > ld) { if (waves.length) waves.at(-1).dropped += S.loopDrops - ld; ld = S.loopDrops; } else if ((S.loopDrops | 0) < ld) ld = S.loopDrops | 0;
        for (const f of falls) { const dt = g.GAME.t - f.t; if (dt > 8) continue;
          if (f.act === null && !f.e.fall && !f.e.rise && f.e.onGround) f.act = +dt.toFixed(2);
          const d = Math.hypot(c.pos.x - f.at[0], c.pos.z - f.at[1]); if (d < 2.5 && f.pass === null) f.pass = +dt.toFixed(2);
          if (!f.e.dead) f.min = Math.min(f.min, Math.hypot(c.pos.x - f.e.pos.x, c.pos.z - f.e.pos.z)); }
        if (c.life < life) { const near = g.zombies.filter(e => !e.dead).sort((a, b) => a.pos.distanceTo(c.pos) - b.pos.distanceTo(c.pos))[0]; bites.push({ t: +g.GAME.t.toFixed(1), by: (led.has(near) ? 'lead' : '') + (near?.born || ''), front: near ? +(((near.pos.x - c.pos.x) * c.vel.x + (near.pos.z - c.pos.z) * c.vel.z) / ((Math.hypot(near.pos.x - c.pos.x, near.pos.z - c.pos.z) * Math.hypot(c.vel.x, c.vel.z)) || 1)).toFixed(1) : null }); } life = c.life;
      }
      key('Space', 'keyup');
      return { bot, k, model, t: +g.GAME.t.toFixed(1), lives: c.life, bites, ground: +(ground / n).toFixed(2), ...LOOP.state, presses, parries: P?.stats?.parries || 0, loops: S.loops, first: S.loopFirst, drops: S.loopDrops, miss: S.loopMiss, waves,
        falls: falls.map(f => ({ t: +f.t.toFixed(1), act: f.act, pass: f.pass, min: +f.min.toFixed(1) })), lead: window.skyCampRush.lead?.stats ? JSON.parse(JSON.stringify(window.skyCampRush.lead.stats)) : null };
    }, { bot, k, model: process.env.PRESS || 'none', quiet: !!process.env.QUIET });
    const line = JSON.stringify(r); if (process.env.OUT) fs.appendFileSync(process.env.OUT, line + '\n'); console.log(process.env.BRIEF ? [r.k, r.t, r.bites.map(b => b.t + b.by).join('/'), 'g' + r.ground, 'lap' + r.laps, 'rs' + r.resync, 'off' + r.off, 'L' + r.loops, 'D' + r.drops].join(' ') : line);
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
