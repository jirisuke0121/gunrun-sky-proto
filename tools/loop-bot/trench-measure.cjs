// 中央屋上の溝の輪を測る。tools/loop-bot/ に置いて：node tools/loop-bot/trench-measure.cjs live 8 extreme   （quiet＝追手なしで道が通るか）
// 出力の avg＝0.25 秒ごとの平均（ahead＝屋上で走者の進む先にいる追手・behind＝後ろ・pit＝溝の中・act＝跳ぶ/登る/落ちるの途中）。ボスは時計が setInterval なので、この測り方では出ない。

const { open } = require('../temple/harness.cjs');
const [mode, seeds, diff, port] = [process.argv[2] || 'quiet', +process.argv[3] || 1, process.argv[4] || 'extreme', +process.argv[5] || 8900];
(async () => {
  const { page, close } = await open({ page: 'index.html', port, difficulty: diff, query: '&manualFire=1' + (process.env.QUERY || '') });
  await page.evaluate(r => { window.__R = r; }, +process.env.R || 4.5);
  await page.addScriptTag({ path: __dirname + '/old-town-trench.js' });
  const SEED0 = +process.env.SEED0 || 0;
  for (let k = SEED0; k < SEED0 + seeds; k++) {
    const r = await page.evaluate(({ mode, k }) => {
      const g = __game, c = g.P; const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false });
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      for (let i = 0; i < 60 * 12 && !(c.onGround && g.GAME.t > 0.5); i++) g.frameOnce(1 / 60);
      g.placeAt({ x: -4.5, y: 8.05, z: -1.5, yaw: 0 }); c.vel.set(0, 0, 0);
      LOOP.start();
      const lifeLog = []; let life = c.life;
      // 0.25 秒ごと：屋上にいる追手のうち、輪の「前」（走者より進行方向 20〜180°先）と「後ろ」、溝の中、動作中
      const S = { n2: 0, ahead2: 0, n: 0, alive: 0, roof: 0, ahead: 0, behind: 0, pit: 0, act: 0, off: 0, near3: 0 };
      const ang = (x, z) => Math.atan2(z - 2.5, x);   // 交点 (0, 2.5) まわり。時計回り（北西→北東→南東→南西）は角度が増える向き
      const inPit = e => e.pos.y < 7.5 && e.pos.y > 5.5 && ((e.pos.x > -11 && e.pos.x < 11 && e.pos.z > 1 && e.pos.z < 4) || (e.pos.x > -2 && e.pos.x < 2 && e.pos.z > -6 && e.pos.z < 11));
      const rs0 = { ...(window.skyZombieRouting?.stats || {}) };
      const bossLog = []; const seenBoss = new Set();
      for (let i = 0; i < 60 * (mode === 'quiet' ? 30 : 125) && !g.GAME.over; i++) {
        if (mode === 'quiet') quiet();
        LOOP.step(); g.frameOnce(1 / 60);
        if (c.life < life) lifeLog.push({ t: +g.GAME.t.toFixed(1), at: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)) }); life = c.life;
        for (const e of g.zombies) if (e.boss) { if (!seenBoss.has(e)) { seenBoss.add(e); bossLog.push({ born: +g.GAME.t.toFixed(1), at: [e.pos.x, e.pos.y, e.pos.z].map(v => +v.toFixed(1)), e }); } }
        for (const b of bossLog) if (b.e && (b.e.dead || b.e.remove) && b.died == null) { b.died = +g.GAME.t.toFixed(1); b.diedAt = [b.e.pos.x, b.e.pos.y, b.e.pos.z].map(v => +v.toFixed(1)); b.hp = b.e.hp; }
        if (i % 15 === 0 && mode !== 'quiet') {
          S.n++; const a0 = ang(c.pos.x, c.pos.z);
          for (const e of g.zombies) { if (e.dead || e.remove) continue; S.alive++;
            const d = Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z);
            if (d < 3 && Math.abs(e.pos.y - c.pos.y) < 1.5) S.near3++;
            if (e.act || e.rise || e.fall) S.act++;
            if (inPit(e)) { S.pit++; continue; }
            if (e.pos.y > 7.5 && e.pos.y < 9.5 && Math.abs(e.pos.x) < 14 && Math.abs(e.pos.z) < 14) { S.roof++;
              const da = Math.atan2(Math.sin(ang(e.pos.x, e.pos.z) - a0), Math.cos(ang(e.pos.x, e.pos.z) - a0));
              if (da > .35) { S.ahead++; if (window.skyCampRush?.stats?.loops > 0) S.ahead2++; } else S.behind++; } else S.off++;
          }
          if (window.skyCampRush?.stats?.loops > 0) S.n2++;
        }
      }
      const cr = window.skyCampRush?.stats || {}, rs = window.skyZombieRouting?.stats || {};
      const avg = k => +(S[k] / Math.max(1, S.n)).toFixed(2);
      return { ...LOOP.state, t: +g.GAME.t.toFixed(1), over: g.GAME.over, lives: c.life, bites: lifeLog.length, biteT: lifeLog.map(l => l.t),
        avg: { alive: avg('alive'), roof: avg('roof'), ahead: avg('ahead'), behind: avg('behind'), pit: avg('pit'), act: avg('act'), off: avg('off'), near3: avg('near3') },
        zJumps: (rs.jumps | 0) - (rs0.jumps | 0), zDrops: (rs.drops | 0) - (rs0.drops | 0),
        camp: { waves: cr.waves, drops: cr.drops, dwellMax: +(cr.dwellMax || 0).toFixed(1), shortcuts: cr.shortcuts, returns: cr.returns },
        loop: { loops: cr.loops, drops: cr.loopDrops, miss: cr.loopMiss, first: cr.loopFirst, log: (cr.loopLog || []).slice(0, 3) }, aheadAfter: S.n2 ? +(S.ahead2 / S.n2).toFixed(2) : null,
        boss: bossLog.map(b => ({ born: b.born, at: b.at, died: b.died, diedAt: b.diedAt })) };
    }, { mode, k });
    console.log(JSON.stringify(r));
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
