// 追手がすき間・塔の縁で足踏みしないか、実ゲームで見る（zombie-footing.js）。前＝?zombieFooting=0、既定、の順に同じ所から追わせる。
const { steady } = require('../tools/loop-bot/steady.cjs');
const CASES = [ // 名前・追手を置く所・人のいる所・抜けた印
  ['西の階段の上（x -32.8 のすき間）', [-31.6, -.698, -12.8], [-50, .01, 5], z => z.x < -34],
  ['西の階段の途中', [-29, -2.09, -12.8], [-50, .01, 5], z => z.x < -34],
  ['東の外周（x 59.5 のすき間）', [60.6, 3.602, -7], [50, 4.41, 9], z => z.x < 58.5],
  ['西の塔の上（6.4 m 下へ）', [-30, 11.902, .5], [-20, .01, 2], z => z.y < 8],
];
(async () => { const sec = {}, warp = {}, errs = [];
  for (const [tag, query, port] of [['前', '&zombieFooting=0', 8991], ['既定', '', 8992]]) {
    const s = await steady({ difficulty: 'normal', query: '&campRush=0' + query, port }); await s.fresh();
    sec[tag] = []; warp[tag] = [];
    for (const [name, at, pp, done] of CASES) {
      const r = await s.page.evaluate(({ at, pp, done }) => {
        if (!window.__on) { __vclock.on(); window.__on = 1; } const out = eval(done), g = __game, c = g.P; let sd = 7; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
        Object.assign(g.S, { sendLog: false, autoFire: false, gunOn: false }); g.GAME.t = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.PACE.off = g.SCR.off = true;
        for (const e of g.NAV.E) if (e.jamT) e.jamT = 0;
        const put = () => { c.pos.set(...pp); c.vel.set(0, 0, 0); c.invuln = 1e9; c.life = 9; c.state = 'normal'; g.GAME.over = false; }, clear = keep => { for (const q of g.zombies) if (q !== keep) q.dead = q.remove = true; };
        for (let i = 0; i < 30; i++) { clear(); put(); __vclock.step(1000 / 60); g.advance(1 / 60); } clear();
        const z = new g.Zombie(...at); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; g.zombies.push(z); let far = 0, step = 0, last = z.pos.y;
        for (let i = 0; i < 720; i++) { clear(z); put(); __vclock.step(1000 / 60); g.advance(1 / 60);
          if (z.m.cur === 'Attack' && !(z.atkT > 0) && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) > 6) far++; step = Math.max(step, last - z.pos.y); last = z.pos.y;
          if (out(z.pos)) return { t: +(i / 60).toFixed(2), far, step: +step.toFixed(2) }; }
        return { t: 99, far, step: +step.toFixed(2), at: [z.pos.x, z.pos.y, z.pos.z].map(v => +v.toFixed(1)) };
      }, { at, pp, done: done.toString() });
      sec[tag].push(r); console.log(tag, name, JSON.stringify(r));
    }
    errs.push(...s.errors); await s.close();
  }
  let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= v; };
  CASES.forEach(([name], i) => { check(sec['既定'][i].t <= 2.5, `${name}：2.5 秒以内に抜ける（前 ${sec['前'][i].t} → ${sec['既定'][i].t} 秒）`); check(sec['既定'][i].far <= 12, `${name}：離れた所で攻撃の動きをしない（前 ${sec['前'][i].far} → ${sec['既定'][i].far} コマ）`); });
  check(sec['既定'][3].step < .3, `塔から降りる速さは自然な落下（1 コマ ${sec['既定'][3].step} m）`); check(!errs.length, 'エラーなし ' + errs.slice(0, 2));
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
