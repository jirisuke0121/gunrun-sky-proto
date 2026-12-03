// 立っている場所ごとに、出現の候補点がどこに出て、門（spawn-reach）を何点通るかを数える。
//   node tools/temple/spawn-probe.cjs --spots=pagoda4,gate --diff=normal --sec=40
const { open } = require('./harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const SPOTS = { gate: [36, 5, 7.0], pagoda3: [20.5, 32, 10.6], pagoda4: [20.5, 32, 13.6], benten: [54, 13.7, 3.5], pagoda2: [20.5, 32, 7.6], hall: [36, 46.5, 8], bell: [62.5, 26.5, 4.6] };
(async () => {
  const { page, errors, close } = await open({ difficulty: arg('diff', 'normal') });
  for (const id of arg('spots', 'pagoda4').split(',')) {
    const out = await page.evaluate(({ at, sec }) => {
      const g = __game, c = g.P, T = window.SKY_TEMPLE, R = window.skySpawnReach, ch = window.skyChallenge;
      let v = 4242; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      T.startAt = at; g.startGame(); T.startAt = null; Object.assign(g.S, { autoFire: false, aimAuto: false, sendLog: false }); c.life = 9999; c.invuln = 1e9;
      const log = [], orig = ch.spawnAllowed.bind(ch);
      ch.spawnAllowed = (point, kind) => { const ok = orig(point, kind); const node = g.nodeAt(point.x, point.y + .1, point.z); const cost = node >= 0 ? g.FIELD[node] : null;
        log.push({ e: +(point.x + 36).toFixed(1), n: +(32 - point.z).toFixed(1), h: +point.y.toFixed(1), kind: kind || '', ok, cost: cost == null || !isFinite(cost) ? null : +cost.toFixed(1), d: +Math.hypot(point.x - c.pos.x, point.z - c.pos.z).toFixed(1) }); return ok; };
      for (let i = 0; i < sec * 60; i++) g.advance(1 / 60);
      ch.spawnAllowed = orig;
      const born = {}; for (const z of g.zombies) { const k = z.born || (z.dropper ? 'dropper' : z.flank ? 'flank' : 'normal'); born[k] = (born[k] || 0) + 1; }
      return { log, born, alive: g.zombies.length };
    }, { at: SPOTS[id], sec: +arg('sec', 40) });
    const L = out.log, by = {};
    for (const p of L) { const k = `${p.kind || 'normal'}/${p.ok ? '通る' : '断る'}`; (by[k] = by[k] || []).push(p); }
    console.log(`\n■ ${id}  候補 ${L.length} 点  生きている追手 ${out.alive}  種類 ${JSON.stringify(out.born)}`);
    for (const [k, ps] of Object.entries(by)) {
      const hs = {}; for (const p of ps) { const b = p.h < 0.6 ? '庭' : p.h < 4 ? '3.5' : p.h < 5 ? '4.6' : p.h < 9 ? '6〜8' : '塔上'; hs[b] = (hs[b] || 0) + 1; }
      const cs = ps.filter(p => p.cost != null).map(p => p.cost).sort((a, b) => a - b), ds = ps.map(p => p.d).sort((a, b) => a - b);
      console.log(`  ${k}: ${ps.length} 点  高さ ${JSON.stringify(hs)}  費用 ${cs[0]}〜${cs[cs.length - 1]} (中 ${cs[cs.length >> 1]})  水平距離 ${ds[0]}〜${ds[ds.length - 1]} (中 ${ds[ds.length >> 1]})`);
      console.log('    例 ' + ps.slice(0, 6).map(p => `E${p.e} N${p.n} H${p.h} 費${p.cost} 距${p.d}`).join(' | '));
    }
  }
  console.log('errors', JSON.stringify(errors)); await close();
})();
