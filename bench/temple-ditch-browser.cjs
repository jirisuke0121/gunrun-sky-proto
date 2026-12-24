// 寺の反り橋の北の脇の溝（x −24〜−20・z −2〜−1.3・底 −1.8 m）から追手が出られるか（zombie-footing.js の wayBack、docs/ZOMBIE_FOOTING_2026-12-21.md）。
//   node bench/temple-ditch-browser.cjs   同じ置き方を、wayBack を外した「前」と「今」で比べる（同じページ・同じ乱数の種）。
//   人：橋の上・橋の東・北の岸・遠く東で止まる／橋の上を往復／橋と池を往復。追手：溝の東端・中ほど・西寄りに 1 体、重装の体（半径 0.34）、6 体同時。
const { steady } = require('../tools/loop-bot/steady.cjs');
const LIMIT = 4, SEE = 12, PORT = +process.env.PORT || 18931;
const RUN = ({ old, SEE }) => { const g = __game, rr = g.debug.renderer, F = window.skyZombieFooting; rr.render = () => {}; rr.clear = () => {}; if (!window.__on) { __vclock.on(); window.__on = 1; window.__way = F.wayBack; } F.wayBack = old ? () => null : window.__way;
  Object.assign(g.S, { sendLog: false, autoFire: false, gunOn: false }); g.GAME.spawnT = g.GAME.surgeT = 1e9; g.PACE.off = g.SCR.off = true;
  const c = g.P, step = () => { __vclock.step(1000 / 60); g.advance(1 / 60); }, inside = z => z.pos.y < -1.2 && z.pos.x > -24.1 && z.pos.x < -19.6 && z.pos.z > -2.05 && z.pos.z < -1.25;
  const deck = x => x < -25.65 ? -1.8 : Math.max(-1.8, -1.16 + (x + 25.5) * .85), men = { '橋の上': () => [-22, 1.9, 0], '橋の東': () => [-14, .01, 0], '北の岸': () => [-21, .01, -12], '遠く東': () => [21, .01, 0],
    '橋の上を往復': t => { const x = -22.3 + Math.sin(t * 1.4) * 1.3; return [x, deck(x) + .05, 0]; }, '橋と池を往復': t => { const x = -24 + Math.sin(t * .8) * 3; return [x, deck(x) + .05, 0]; } };
  const cases = [['東端', [-20.4]], ['中ほど', [-22]], ['西寄り', [-23.5]], ['重装', [-22], .34], ['6 体', [-23.7, -23.04, -22.38, -21.72, -21.06, -20.4]]], out = [];
  for (const [who, at] of Object.entries(men)) for (const [name, xs, r] of cases) { let sd = 11; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0; return sd / 4294967296; };
    g.GAME.t = 5; for (const e of g.NAV.E) if (e.jamT) e.jamT = 0; const mine = [], clear = () => { for (const q of g.zombies) if (!mine.includes(q)) q.dead = q.remove = true; };
    const put = t => { c.pos.set(...at(t)); c.vel.set(0, 0, 0); c.invuln = 1e9; c.life = 9; c.state = 'normal'; c.onGround = true; g.GAME.over = false; };
    for (let i = 0; i < 15; i++) { clear(); put(0); step(); }
    for (const x of xs) { const z = new g.Zombie(x, -1.79, -1.65); z.spawnT = 0; z.flank = z.dropper = false; z.kind = 'walker'; if (r) z.r = r; g.zombies.push(z); mine.push(z); }
    const left = mine.map(() => null); for (let i = 0; i < 60 * SEE && left.includes(null); i++) { clear(); put(i / 60); step(); mine.forEach((z, k) => { if (left[k] === null && !inside(z)) left[k] = i / 60; }); }
    out.push({ who, name, left }); }
  F.wayBack = window.__way; return out; };
(async () => { const s = await steady({ page: 'temple.html', difficulty: 'normal', port: PORT, query: '&campRush=0&returnRush=0&loopRush=0' }); let a, b;
  try { await s.fresh(); a = await s.page.evaluate(RUN, { old: true, SEE }); b = await s.page.evaluate(RUN, { old: false, SEE }); } finally { await s.close(); }
  let ok = true; const check = (v, text) => { console.log(v ? 'ok  ' : 'NG  ', text); ok &&= v; }, show = l => l.map(v => v === null ? '出ない' : v.toFixed(1)).join('/'), stuck = o => o.flatMap(r => r.left).filter(v => v === null).length, worst = o => Math.max(...o.flatMap(r => r.left).map(v => v ?? SEE)), all = o => o.flatMap(r => r.left).length;
  a.forEach((r, i) => console.log(`${r.who}・${r.name}：前 ${show(r.left)} → 今 ${show(b[i].left)} 秒`));
  console.log(`${SEE} 秒で出られない追手：前 ${stuck(a)}/${all(a)} → 今 ${stuck(b)}/${all(b)}　一番遅い：今 ${worst(b).toFixed(1)} 秒`);
  check(stuck(a) > 0, '前は出られない追手がいる（検査の前提）'); check(stuck(b) === 0 && worst(b) <= LIMIT, `今は全部が ${LIMIT} 秒以内に溝から出る`); check(!s.errors.length, 'エラーなし ' + s.errors.slice(0, 2));
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
