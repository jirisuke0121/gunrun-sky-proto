// 後ろから来る群れ（chase-pack.js、docs/CHASE_PACK_2026-12-27.md）：五重塔 → 山門の楼の通しを、無敵なし・ふつうの補充ありで走らせる。
//   node bench/chase-pack-browser.cjs   （N=3 で回数・PORT=）
// (1) 後ろ 10 m 以内に追手がいる時間が 6 割以上  (2) 追手の数は難易度の上限を超えない  (3) 技をつないだ走者はほとんど噛まれない
// (4) 立ち止まっている人の所へは出さない  (5) カメラは追手が後ろにいる間だけ引く  (6) ?pack=0 では何も起きない
// (7) 旧市街のつながる道でも同じ・?line=0 では動かない
const path = require('node:path'), { open } = require('../tools/temple/harness.cjs'), N = +process.env.N || 3, port = +process.env.PORT || 18981;
let ok = true; const check = (v, t) => { console.log((v ? 'ok  ' : 'NG  ') + t); if (!v) ok = false; };
const RUN = N => { const g = __game, s = __skyInternals, c = g.P, R = g.debug.renderer, f = v => +v.toFixed(2); R.render = () => {}; R.clear = () => {}; window.__foes = 1;
  // 台本は毎コマ「無敵 99・補充なし」を書くので、その 2 つだけ受け付けない
  const lock = (o, k, bad) => { let v = o[k] === bad ? 0 : o[k]; Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { return v; }, set(n) { if (n !== bad) v = n; } }); }; lock(c, 'invuln', 99); lock(g.GAME, 'spawnT', 1e9); lock(g.GAME, 'surgeT', 1e9);
  const out = [];
  for (let k = 1; k <= N; k++) { let q = k * 7919 + 13; Math.random = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }; if (k > 1) g.start?.(); for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.over = false; g.GAME.t = 12 + k * .01; g.GAME.spawnT = 1; for (let i = 0; i < 240; i++) g.advance(1 / 60);
    POST_PLAY.start('all-play'); c.life = 9; c.invuln = 0; let last = 9, bites = 0, near = 0, n = 0, most = 0, cam = 0, ux = 0, uz = 1, end = null;
    for (let i = 0; i < 60 * 34; i++) { POST_PLAY.frame(1, { width: 480, height: 270 }); if (c.life < last) bites += last - c.life; last = c.life; if (g.GAME.over) break; const v = Math.hypot(c.vel.x, c.vel.z); if (v > 1) { ux = c.vel.x / v; uz = c.vel.z / v; }
      most = Math.max(most, g.zombies.filter(z => !z.dead && !z.remove).length); cam = Math.max(cam, skyChasePack.k); if (i > 36 && i % 6 === 0) { n++; if (g.zombies.some(z => { if (z.dead || z.remove) return false; const x = z.pos.x - c.pos.x, y = z.pos.y - c.pos.y, w = z.pos.z - c.pos.z; return x * ux + w * uz < 0 && Math.hypot(x, y, w) <= 10; })) near++; }
      if (c.onGround && c.pos.x + 36 > 34 && 32 - c.pos.z < 7) { end = f(i / 60); break; } }
    out.push({ end, bites, near: Math.round(near / n * 100), most, cam: f(cam), came: skyChasePack.stats.came, lunges: skyChasePack.stats.lunges }); }
  // 立っているだけの人（講堂の棟）
  g.start?.(); g.GAME.t = 20; for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; const [x, y, z] = SKY_TEMPLE.at(40, 52.5, 8.82); g.placeAt({ x, y, z, yaw: 0 }); for (const k in g.keys) g.keys[k] = false; for (const code of ['KeyW', 'Space']) dispatchEvent(new KeyboardEvent('keyup', { code })); c.vel.set(0, 0, 0); g.advance(1 / 60); const a0 = skyChasePack.stats.asked; let still = 0; for (let i = 0; i < 180; i++) { g.advance(1 / 60); still = Math.max(still, skyChasePack.stats.asked); }
  return { out, still: still - (skyChasePack.stats.asked < a0 ? 0 : a0), cap: skyChallenge.cap?.(0) }; };
(async () => {
  for (const flag of ['', '&pack=0']) { const { page, errors, close } = await open({ query: '&paraglider=0&manualFire=1&campRush=0&returnRush=0&loopRush=0' + flag, difficulty: 'hard', port, viewport: { width: 480, height: 270 } });
    try { await page.addScriptTag({ path: path.join(__dirname, '../tools/home/post-plays.js') }); const r = await page.evaluate(RUN, flag ? 1 : N), t = JSON.stringify(r);
      if (flag) { check(r.out.every(o => !o.came && !o.lunges && !o.cam), '(6) ?pack=0 では何も起きない ' + t); continue; }
      const avg = k => r.out.reduce((a, o) => a + o[k], 0) / r.out.length; console.log('    ' + t);
      check(r.out.every(o => o.end), '通しが最後まで通る'); check(avg('near') >= 60, '(1) 後ろ 10 m 以内 ' + Math.round(avg('near')) + '%'); check(r.out.every(o => o.most <= 8), '(2) 追手は 8 体まで'); check(avg('bites') <= 1, '(3) 噛まれた回数の平均 ' + avg('bites').toFixed(1)); check(r.out.every(o => o.came >= 16 && o.lunges >= 3), 'よじ登って来る・縁から飛びつく'); check(!r.still, '(4) 立ち止まっている人には出さない ' + r.still); check(r.out.every(o => o.cam > .8), '(5) カメラが引く'); check(!errors.filter(e => !e.startsWith('console:')).length, 'エラーなし ' + errors.slice(0, 2));
    } finally { await close(); } }
  for (const [flag, level] of [['', 'normal'], ['', 'hard'], ['&line=0', 'hard']]) { const { page, errors, close } = await open({ page: 'index.html', query: '&paraglider=0&manualFire=1&campRush=0&returnRush=0&loopRush=0' + flag, difficulty: level, port: port + 1, viewport: { width: 480, height: 270 } });
    try { if (flag) { check(await page.evaluate(() => !skyChasePack.on && !skyChasePack.camera(.016)), '(7) つながる道を外した旧市街（?line=0）では動かない'); continue; }
      for (const f of ['ring.js', 'play.js']) await page.addScriptTag({ path: path.join(__dirname, '../tools/town-line/' + f) });
      const r = await page.evaluate(N => { const g = __game, s = __skyInternals, c = g.P, R = g.debug.renderer, out = []; R.render = () => {}; R.clear = () => {};
        for (let k = 1; k <= N; k++) { let q = k * 7919 + 13; Math.random = () => { q = (q * 1103515245 + 12345) & 0x7fffffff; return q / 0x7fffffff; }; if (k > 1) g.start?.(); for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.GAME.over = false; g.GAME.t = 12 + k * .01; g.GAME.spawnT = 1; for (let i = 0; i < 240; i++) g.advance(1 / 60);
          const P = TOWN_LINE_PLAY({}), [x, y, z, yaw] = P.start(); g.placeAt({ x, y, z, yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; c.life = 9; c.invuln = 0; let last = 9, bites = 0, most = 0, near = 0, n = 0, ux = -1, uz = 0;
          for (let i = 0; i < 1440 && !P.done && !g.GAME.over; i++) { P.tick(); g.frameOnce(1 / 60); if (c.life < last) bites += last - c.life; last = c.life; most = Math.max(most, g.zombies.filter(e => !e.dead && !e.remove).length); const v = Math.hypot(c.vel.x, c.vel.z); if (v > 1) { ux = c.vel.x / v; uz = c.vel.z / v; }
            if (i % 6 === 0) { n++; if (g.zombies.some(e => { if (e.dead || e.remove) return false; const X = e.pos.x - c.pos.x, Y = e.pos.y - c.pos.y, Z = e.pos.z - c.pos.z; return X * ux + Z * uz < 0 && Math.hypot(X, Y, Z) <= 10; })) near++; } }
          out.push({ done: P.done, bites, most, near: Math.round(near / n * 100), came: skyChasePack.stats.came }); } return out; }, N);
      console.log('    ' + JSON.stringify(r)); const avg = k => r.reduce((a, o) => a + o[k], 0) / r.length;
      // 走者は合図を見ずに輪だけ押す。ノーマルは守られて噛まれない・ハードは棟で待つ追手に噛まれる（12/28、docs/TOWN_LINE_2026-12-27.md の 11 章）
      check(avg('near') >= (level === 'hard' ? 50 : 35) && (level === 'hard' ? avg('bites') >= 1 : avg('bites') <= 1) && r.every(o => o.most <= 8 && o.came >= 8), '(7) 旧市街のつながる道 ' + level + '：後ろ 10 m 以内 ' + Math.round(avg('near')) + '%・噛まれ ' + avg('bites').toFixed(1)); check(!errors.filter(e => !e.startsWith('console:')).length, 'エラーなし ' + errors.slice(0, 2));
    } finally { await close(); } }
  console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1); })().catch(e => { console.error(e); process.exit(1); });
