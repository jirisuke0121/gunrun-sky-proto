// 周回と本線のどちらが逃げやすいか：追手なしで機械が走った道（trace.cjs の path）を、追手ありの本番で 2 分くり返し再生し、噛まれた回数を数える。
// 人の動きは記録どおりに置く（追手に押されても道からずれない）。撃つのは自動（止まって撃つと同じ）。体力は減らさず回数だけ数える。
// node tools/temple/loop-chase.cjs 道.json 道の名前 [種=1,2,3] [出力.json]
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const [file, id, seedArg = '1,2,3,4,5,6', out = '/home/claude/work/temple-loop-chase.json'] = process.argv.slice(2);
  const t = JSON.parse(fs.readFileSync(file, 'utf8')), R = (t.routes || t)[id]; if (!R) throw new Error('道が無い: ' + id);
  const path = R.path, seeds = seedArg.split(',').map(Number);
  const { page, errors, close } = await open({ difficulty: process.env.DIFF || 'normal', query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(({ path, seeds, NOBELL, DBG }) => {
    const g = __game, c = g.P, T = window.SKY_TEMPLE, M = T.MAP, r1 = v => Math.round(v * 10) / 10;
    const seed = n => { let v = n >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
    const W = p => T.at(p[0], p[1], p[2]), rows = [], lap = path.length / 30;
    for (const sd of seeds) {
      seed(sd); T.startAt = path[0].slice(0, 3); g.startGame(); T.startAt = null;
      Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false }); c.life = 9999;
      let pf = '', bells = 0; const dbg = []; if (window.skyTempleBell) window.skyTempleBell.last = -1e9; const b0 = window.skyTempleBell ? window.skyTempleBell.hits : 0, a0 = window.skyTempleAmbush ? window.skyTempleAmbush.posted : 0;
      let hits = 0, first = null, last = c.life, near = 0, nearSum = 0, samples = 0, k = 0, tt = 0;
      for (let i = 0; i < 120 * 60 && !g.GAME.over; i++) {
        const f = (i / 60) * 30, j = Math.floor(f) % path.length, q = path[j], nx = path[(j + 1) % path.length], [x, y, z] = W(q), [x2, y2, z2] = W(nx);
        c.pos.set(x, y + 0.003, z); c.vel.set((x2 - x) * 30, q[3] === 'g' ? 0 : (y2 - y) * 30, (z2 - z) * 30); c.onGround = q[3] === 'g'; c.state = 'normal'; c.yaw = Math.atan2(-(x2 - x), -(z2 - z)) || c.yaw;
        c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z);
        // v19：記録の上で綱をつかんだ瞬間（印が 'r' に変わる）に鐘を撞く。ページでは requestAnimationFrame で拾うが、ここは一気に進めるので自分で呼ぶ。
        if (q[3] === 'r' && pf !== 'r' && window.skyTempleBell && !NOBELL) { if (DBG) dbg.push([r1(tt), 'strike', g.zombies.filter(e => !e.dead && !e.remove).map(e => [r1(e.pos.x + M.origin.e), r1(M.origin.n - e.pos.z), r1(e.pos.y), e.born || ''])]); bells += window.skyTempleBell.strike() >= 0 ? 1 : 0; }
        // v19b：滑り綱（印 'z'）・撞木の綱（'r'）をつかんだ瞬間に、着く先の待ち伏せ。滑り綱はつかんだ点にいちばん近い始点の綱。
        const A = window.skyTempleAmbush; if (A && q[3] !== pf) { 
          if (q[3] === 'z') { let best = null, bd = 9; for (const Z of M.zips) { const d = Math.hypot(Z.a[0] - q[0], Z.a[1] - q[1]); if (d < bd) { bd = d; best = Z; } } const id = best && A.siteOfZip({ b: T.at(...best.b) }); if (id) A.trigger(id); } }
        pf = q[3];
        g.advance(1 / 60); tt += 1 / 60;
        if (c.life < last) { hits++; if (first === null) first = r1(tt); } last = c.life;
        if (i % 10 === 0) { let d = 99; for (const e of g.zombies) if (!e.dead && !e.remove && e.spawnT <= 0) d = Math.min(d, Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z, (e.pos.y - c.pos.y) * 0.5)); if (d < 3) near++; nearSum += Math.min(d, 30); samples++; }
      }
      rows.push({ seed: sd, hits, first, nearShare: Math.round(near / samples * 100), meanDist: r1(nearSum / samples), kills: g.stats.kills ?? g.stats.kill ?? null, over: !!g.GAME.over, dbg, alog: window.skyTempleAmbush ? window.skyTempleAmbush.log.splice(0) : [], bellHits: window.skyTempleBell ? window.skyTempleBell.hits - b0 : 0, ambush: window.skyTempleAmbush ? window.skyTempleAmbush.posted - a0 : 0 });
    }
    return { lap: r1(lap), rows };
  }, { path, seeds, NOBELL: !!process.env.NOBELL, DBG: !!process.env.DBG });
  fs.writeFileSync(out, JSON.stringify({ id, name: R.name, ...rows }, null, 1));
  const hs = rows.rows.map(r => r.hits).sort((a, b) => a - b);
  console.log(`${R.name}（一周 ${rows.lap} 秒）: 噛まれた回数 ${hs.join(' / ')}  まんなか ${hs[hs.length >> 1]}  最初に噛まれる ${rows.rows.map(r => r.first).join(' / ')} 秒  追手 3 m 以内にいた時間 ${rows.rows.map(r => r.nearShare + '%').join(' / ')}  待ち伏せ ${rows.rows.map(r => r.ambush).join(' / ')}  鐘で落とした ${rows.rows.map(r => r.bellHits).join(' / ')}  倒した ${rows.rows.map(r => r.kills).join(' / ')}`);
  if (process.env.DBG) for (const r of rows.rows) console.log(r.seed, JSON.stringify(r.alog), JSON.stringify(r.dbg).slice(0, 300));
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
