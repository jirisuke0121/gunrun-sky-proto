// 上から見た比較映像のもと：人と追手の位置を 1/30 秒ごとに書き出す。node tools/loop-bot/topview-record.cjs 試行番号 出力.json port   QUERY='&loopTry=lead'
const fs = require('node:fs'); const { steady } = require('./steady.cjs');
(async () => {
  const [k, out, port] = [+process.argv[2], process.argv[3], +process.argv[4] || 8900];
  const { page, close, fresh } = await steady({ port, query: '&manualFire=1' + (process.env.QUERY || '') }); await fresh();
  await page.evaluate(l => { window.__LINE = l; }, require('./trench-line.json')); await page.addScriptTag({ path: __dirname + '/trench-trace.js' });
  const r = await page.evaluate(k => { const g = __game, c = g.P, rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {}; __vclock.on(); const f = () => { __vclock.step(1000 / 60); g.frameOnce(1 / 60); };
    let v = (1000 + k * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.startGame(); Object.assign(g.S, { autoFire: false, sendLog: false }); for (let i = 0; i < 720 && !(c.onGround && g.GAME.t > .5); i++) f();
    const st = LOOP.starts(), i0 = st[(k * 37) % st.length]; LOOP.start(i0); g.placeAt(LOOP.startPoint(i0)); c.vel.set(0, 0, 0);
    const ids = new Map(), F = []; for (let i = 0; i < 125 * 60 && !g.GAME.over; i++) { LOOP.step(); f(); if (i % 2) continue; const L = window.skyCampRush.lead?.now;
      F.push({ t: +g.GAME.t.toFixed(2), p: [c.pos.x, c.pos.y, c.pos.z].map(q => +q.toFixed(2)), life: c.life, n: window.skyCampRush.stats.loops, q: L ? [+L.q.x.toFixed(1), +L.q.z.toFixed(1)] : null,
        z: g.zombies.filter(e => !e.dead && !e.remove).map(e => { if (!ids.has(e)) ids.set(e, ids.size); return [ids.get(e), +e.pos.x.toFixed(2), +e.pos.y.toFixed(2), +e.pos.z.toFixed(2), e.act ? 1 : e.fall || e.rise ? 2 : 0, e.born === 'camp' ? 1 : 0, L && L.e === e ? 1 : 0]; }) }); }
    return F; }, k);
  fs.writeFileSync(out, JSON.stringify(r)); console.log(out, r.length, r.at(-1).t); await close();
})();
