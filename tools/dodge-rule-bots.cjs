// 何をしたら「かわした」ことになるか（docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 21 章）。
// 同じ走り方の模型に、ジャンプの押し方だけを変えて 2 分走らせ、噛まれた回数を比べる。実ページ・本物の追手の AI・乱数は固定。
//   node tools/dodge-rule-bots.cjs --level=normal --seeds=16 --port=8871 [--models=none,mash,…] [--query=&parry=1] [--out=file.json] [--page=index.html]
// 押し方の模型：
//   none    何もしない（ジャンプを押さない。12/08 から既定の判定では噛まれるだけ、?parry=0 では自動のかわしに任せる）
//   mash    近くに追手が来たら連打（3.5 m 以内に追手がいる間、1 秒に 5 回）
//   mash3   mash と同じで 1 秒に 3 回（ゆっくりの連打）
//   mashAll ずっと連打（1 秒に 5 回）
//   rhythm  近くに追手が来たら、着地のたびに押す（0.85 秒おき。連打よけに掛からない速さの当てずっぽう）
//   stand   止まったまま（居座り）、react と同じく合図を見てから押す。standNone は止まったまま押さない
//   guessNN rhythm と同じ当てずっぽうで、NN/10 秒おき（guess13＝1.3 秒おき：空振りの待ち 1.2 秒に掛からない速さ。guess20・guess30 など）
//   time10  合わせて押す（追手の噛みつきの構えを見て 0.10 秒後に 1 回）
//   time20  合わせて押す（同 0.20 秒後）
//   react   人の反応：合図（判定 ?parry=1 では skyParry の合図、今の作りでは構えの始まり）を見てから、平均 0.30 秒・ばらつき 0.06 秒後に 1 回
//           （目で見てから押すまで 0.2〜0.25 s ＋スマホのタッチの遅れ。--react=0.35 で平均を変える。遅れの乱数はゲームの乱数と別）
//   redAim  2 段の合図（12/10、設計書 27 章）の赤を狙う人：合図が赤になった最初のコマで 1 回押す（オレンジで備えて赤で押す、の上手い人＝上限）
//   standRed 止まったまま（居座り）、redAim と同じに赤で押す
//   redHuman 赤を狙う人（上限ではなく、ずれのある人）：合図ごとに「噛みつきの 0.075 秒前（赤の真ん中）」を狙い、ずれ（標準偏差 --jitter=0.05 秒）を足して 1 回押す。
//            早すぎればオレンジ、遅すぎれば噛まれる。standRedHuman は止まったまま同じ押し方
// 走り方（共通）：同じ高さの床を歩いてつながる経路の点だけを使い、4〜14 m 先で追手からいちばん遠い点へ走る（0.35 秒ごとに選び直す。登らない）。
// ライフは減らさずに 2 分走らせ、噛まれた時刻を全部記録する（「その難易度のライフが尽きる時刻」＝生存時間もここから出す）。
// --dogs=1：補充の追手を全部犬にする（12/15、犬の飛びつき dog-pounce.js を測る。docs/DOG_POUNCE_2026-12-15.md）。0.1666 なら今の混ざり方（ノーマル以上の 6 体に 1 体）。
//   犬が縁から落ちた回数（犬の z.fall が始まった回数）dogFalls と、飛びつき pounces も数える。
// --from=74 --seconds=45：ランの時計を途中から始める（ハードの大物は 75 秒から）。被弾の時刻は始めた所から数える。
// --fps=30：1 秒に描くコマの数（12/24。遅い端末で難しさが変わらないかを見る。既定 60。docs/DEVICE_FPS_2026-12-24.md）。
// 1 フレームは g.frameOnce（進行＋カメラ。自動射撃が実機と同じに撃つ）。ブラウザは同時 2 本まで。
const fs = require('node:fs');
const { open } = require('./temple/harness.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const level = arg('level', 'normal'), seeds = +arg('seeds', 16), port = +arg('port', 8871), query = arg('query', ''), out = arg('out', ''), file = arg('page', 'index.html');
const models = arg('models', 'none,mash,mashAll,time10,time20').split(','), seconds = +arg('seconds', 120), reactMean = +arg('react', .3), jitter = +arg('jitter', .05), dogs = arg('dogs', ''), fps = +arg('fps', 60), from = +arg('from', 0);

const run = ({ model, seed, seconds, reactMean, jitter, dogs, fps = 60, from = 0 }) => {
  const g = __game, c = g.P, N = g.NAV, n = N.nodes, A = window.skyAutoDodge, dt = 1 / fps;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  if (!window.__walk) { // 歩いてつながる点（同じ高さ）のつながり
    const adj = n.map(() => []); for (const e of N.E) if (e.kind === 0 && Math.abs(n[e.from].y - n[e.to].y) < .3) adj[e.from].push(e.to);
    const comp = new Int32Array(n.length).fill(-1), sets = [];
    for (let i = 0; i < n.length; i++) { if (comp[i] >= 0) continue; const q = [i], ids = []; comp[i] = sets.length; while (q.length) { const a = q.pop(); ids.push(a); for (const b of adj[a]) if (comp[b] < 0) { comp[b] = sets.length; q.push(b); } } sets.push(ids); }
    window.__walk = { adj, comp, main: sets.sort((a, b) => b.length - a.length)[0] };
  }
  const W = window.__walk;
  let v = (1000 + seed * 7919) >>> 0; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
  let rv = (77 + seed * 104729) >>> 0; const rnd = () => ((rv = (Math.imul(rv, 1664525) + 1013904223) >>> 0) / 4294967296);
  const reactDelay = () => { const u = Math.max(1e-9, rnd()), w = rnd(); return Math.max(.18, Math.min(.55, reactMean + .06 * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w))); };
  if (A && !A.__biter) { A.__biter = true; const own = A.tryDodge; try { A.tryDodge = (z, o) => { if (!o?.manual) window.__lastBiter = z; return own(z, o); }; } catch {} }
  const P = window.skyParry; let lastSeq = P?.cueSeq ?? 0, reactAt = -1;
  for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
  if (dogs !== '') { const pr = window.skyChallenge.profile(); if (pr) pr.dogs = +dogs; }
  const DP = window.skyDogPounce, pounce0 = DP?.stats?.pounces || 0, pfell0 = DP?.stats?.fell || 0, dogFall = new WeakSet();
  g.startGame(); Object.assign(g.S, { autoFire: true, aimAuto: true, gunOn: true, sendLog: false });
  P?.reset?.(); lastSeq = P?.cueSeq ?? 0;   // 12/10：合わせた・赤の数を乱数ごとに数える（前は前の乱数の数に足されていた）
  const s0 = n[W.main[(seed * 977 + 131) % W.main.length]];
  g.placeAt({ x: s0.x, y: s0.y + .02, z: s0.z, yaw: 0 }); window.skyIndoorAccess?.reset?.(c.pos);
  const lives = window.skyChallenge.maxLives(3); c.life = 99;
  const live = () => g.zombies.filter(z => !z.dead && !z.remove && !(z.spawnT > 0) && !z.rise && !z.fall);
  const dz = (z, x, y, zz) => Math.hypot(z.pos.x - x, z.pos.z - zz) + Math.abs(z.pos.y - y) * 1.5;
  // 行き先：歩いて 4〜14 m 先の点で、追手からいちばん遠い点。途中の点に追手が寄っていたら減点。
  let path = [], pickT = 0, stuckT = 0;
  const pick = zs => {
    const from = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); path = []; if (!(from >= 0)) return;
    const dist = new Map([[from, 0]]), par = new Map(), q = [from]; let best = -1, bestS = -1e9;
    for (let h = 0; h < q.length; h++) { const a = q[h], da = dist.get(a); if (da > 14) continue;
      for (const b of W.adj[a]) if (!dist.has(b)) { dist.set(b, da + Math.hypot(n[b].x - n[a].x, n[b].z - n[a].z)); par.set(b, a); q.push(b); } }
    for (const [b, d] of dist) { if (d < 4) continue; let s = 40; for (const z of zs) s = Math.min(s, dz(z, n[b].x, n[b].y, n[b].z));
      let k = b, pen = 0; while (par.has(k)) { for (const z of zs) if (dz(z, n[k].x, n[k].y, n[k].z) < 1.8) pen = 6; k = par.get(k); }
      s -= pen; if (s > bestS) { bestS = s; best = b; } }
    for (let k = best; k >= 0 && k !== from; k = par.get(k)) path.unshift(k);
  };
  const res = { model, seed, lives, dogFalls: 0, dogBites: 0, bossBites: 0, bossBiteT: [], bites: [], air: 0, airReady: 0, windups: 0, dodged: 0, stompCancel: 0, missHigh: 0, missAway: 0, missOther: 0, cancelled: 0, presses: 0, inWindup: 0, fell: 0, why: [] };
  let jumpAt = -1, upAt = -1, lastPress = -9; const seen = new WeakMap(); let falls0 = g.stats.falls || 0;
  const press = t => { key('Space', 'keydown'); upAt = t + .05; res.presses++; lastPress = t; if (live().some(z => z.atkT > 0 && !z.biteHold && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.6)) res.inWindup++; };
  const still = model === 'stand' || model === 'standNone' || model === 'standRed' || model === 'standRedHuman';
  let redSeq = -1, aimLeft = null;
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  if (!still) { g.keys.KeyW = true; key('KeyW', 'keydown'); }
  // --from=74：ランの時計をその秒から始める（大物が出る 75 秒からだけを測る。12/25）
  if (from > 0) { g.GAME.t = from; const k = g.SCRIPT.findIndex(e => (e.at ?? e.t) >= from); g.SCR.i = k < 0 ? g.SCRIPT.length : k; }
  let t = 0;
  for (let i = 0; i < fps * seconds && !g.GAME.over; i++, t += dt) {
    if (i % Math.round(fps / 4) === 0) window.skyBossZombie?.upkeep?.();   // 12/25 大物は実時間のタイマーで出る。ここは止めずに進めるので、同じ 0.25 秒ごとに呼ぶ（前は 1 体も出ていなかった）
    const zs = live(); let near = 99; for (const z of zs) near = Math.min(near, Math.abs(z.pos.y - c.pos.y) < 1.5 ? Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) : 99);
    // 走る（stand・standNone は止まったまま＝居座り）
    if (!still && !A?.flying && c.state !== 'ledge' && c.state !== 'ladder') {
      if (t >= pickT || !path.length) { pick(zs); pickT = t + .35; }
      while (path.length && Math.hypot(n[path[0]].x - c.pos.x, n[path[0]].z - c.pos.z) < .7) path.shift();
      if (path.length) c.yaw = Math.atan2(-(n[path[0]].x - c.pos.x), -(n[path[0]].z - c.pos.z));
      else if (zs.length) { let b = zs[0]; for (const z of zs) if (dz(z, c.pos.x, c.pos.y, c.pos.z) < dz(b, c.pos.x, c.pos.y, c.pos.z)) b = z; c.yaw = Math.atan2(-(c.pos.x - b.pos.x), -(c.pos.z - b.pos.z)); }
      stuckT = Math.hypot(c.vel.x, c.vel.z) < 1 ? stuckT + dt : 0; if (stuckT > .6) { pickT = 0; stuckT = 0; c.yaw += 1.2; }
    }
    // 押す
    if (upAt >= 0 && t >= upAt) { key('Space', 'keyup'); upAt = -1; }
    if (model === 'mashAll' || (model === 'mash' && near < 3.5)) { if (t - lastPress >= .2 - 1e-6) press(t); }
    else if (model === 'mash3' && near < 3.5) { if (t - lastPress >= .33 - 1e-6) press(t); }
    else if (model === 'rhythm' && near < 3.5) { if (t - lastPress >= .85 - 1e-6 && c.onGround) press(t); }
    else if (/^guess\d+$/.test(model) && near < 3.5) { if (t - lastPress >= +model.slice(5) / 10 - 1e-6 && c.onGround) press(t); }
    else if (model === 'time10' || model === 'time20') {
      const delay = model === 'time10' ? .1 : .2;
      for (const z of zs) { if (!(z.atkT > 0) || z.biteHold) { seen.delete(z); continue; } if (!seen.has(z)) seen.set(z, { t, done: false }); const m = seen.get(z);
        if (!m.done && t - m.t >= delay - 1e-6 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.9) { m.done = true; if (t - lastPress > .15) press(t); } }
    }
    else if (model === 'redAim' || model === 'standRed') {
      if (P?.on && P.tier === 'red' && P.cueSeq !== redSeq && !(P.coolLeft > 0)) { redSeq = P.cueSeq; press(t); }
    }
    else if (model === 'redHuman' || model === 'standRedHuman') {
      if (P?.on) {
        if (P.cueSeq !== redSeq) { redSeq = P.cueSeq; aimLeft = P.cue ? .075 + jitter * gauss() : null; }
        const w = P.wind;
        if (aimLeft !== null && w && w.left <= aimLeft + 1e-6) { aimLeft = null; if (!(P.coolLeft > 0)) press(t); }
      }
    }
    else if (model === 'react' || model === 'stand') {
      if (P?.on) { if (P.cueSeq !== lastSeq) { lastSeq = P.cueSeq; if (P.cue && reactAt < 0) reactAt = t + reactDelay(); } }
      else for (const z of zs) { if (!(z.atkT > 0) || z.biteHold) { seen.delete(z); continue; } if (!seen.has(z)) { seen.set(z, 1); if (reactAt < 0 && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.9) reactAt = t + reactDelay(); } }
      // 合わせたかわしの待ち（合図が暗い間）は押さない（人も暗い合図には押さないとみなす）。
      if (reactAt >= 0 && t >= reactAt - 1e-6) { reactAt = -1; if (!(P?.on && P.coolLeft > 0)) press(t); }
    }
    // 1 フレーム進めて、噛みつきの結果を数える
    const before = zs.map(z => [z, z.biteHold ? 9 : z.atkT]), state0 = c.state, y0 = c.pos.y, vy0 = c.vel.y, cnt0 = { ...(A?.counts || {}) }, life0 = c.life, dodge0 = A?.counts?.dodges || 0, stomp0 = g.stats.stomps || 0, ground0 = c.onGround, ready0 = !!A?.ready?.();
    g.frameOnce(dt);
    const bitten = c.life < life0 && (g.stats.falls || 0) === falls0; if ((g.stats.falls || 0) !== falls0) { res.fell += (g.stats.falls || 0) - falls0; falls0 = g.stats.falls || 0; c.life = 99; }
    for (const z of g.zombies) if (z.dog && !z.dead) { if (z.fall && !dogFall.has(z)) { dogFall.add(z); res.dogFalls++; } else if (!z.fall) dogFall.delete(z); }
    if (bitten && window.__lastBiter?.boss) { res.bossBites++; res.bossBiteT.push(+g.GAME.t.toFixed(1)); }   // 12/25 大物から（殴り飛ばしも。big-attack.js）
    if (bitten && zs.some(z => z.dog && Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z) < 1.5)) res.dogBites++;
    if (bitten) { res.bites.push(Math.round((t + dt) * 100) / 100); if (!ground0) { res.air++; if (ready0) res.airReady++; } c.life = 99;
      const k0 = A?.counts || {}; res.why.push([ground0 ? 'ground' : 'air', state0, ready0 ? 'ready' : 'cooling', `skip${k0.skipped - cnt0.skipped} cool${k0.cooling - cnt0.cooling} block${k0.blocked - cnt0.blocked}`, Math.round(y0 * 100) / 100, Math.round(vy0 * 10) / 10].join(' ')); }
    const dodged = (A?.counts?.dodges || 0) > dodge0, stomped = (g.stats.stomps || 0) > stomp0; if (dodged) res.dodged++;
    for (const [z, a0] of before) { if (!(a0 > 0) || a0 > .65 || z.biteHold) continue; if (z.atkT > 0) continue; res.windups++;
      if (z.atkCD > .8) { if (bitten || dodged) continue; const hd = Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z), dy = Math.abs(z.pos.y - c.pos.y);
        if (hd >= 1.3) res.missAway++; else if (dy >= 1.25) res.missHigh++; else res.missOther++; }
      else if (stomped) res.stompCancel++; else res.cancelled++; }
  }
  key('Space', 'keyup'); key('KeyW', 'keyup'); g.keys.KeyW = false;
  res.t = Math.round(g.GAME.t * 10) / 10; res.stomps = g.stats.stomps || 0; res.kicks = g.stats.kicks || 0; res.jumps = g.stats.jumps || 0; res.kills = g.stats.kills || 0;
  res.red = P?.stats?.red || 0; res.redUp = P?.stats?.redUp || 0;
  res.parries = P?.stats?.parries || 0; res.airKicks = P?.stats?.airKicks || 0; res.early = P?.stats?.early || 0; res.cues = P?.stats?.cues || 0;
  res.blocked = A?.counts?.blocked || 0; res.cooling = A?.counts?.cooling || 0; res.skipped = A?.counts?.skipped || 0;
  // 12/15 から dog-pounce.js は新しいランで数え直す（前の作りのページでは差で数える）
  const pd = (DP?.stats?.pounces || 0) - pounce0; res.pounces = pd >= 0 && pounce0 <= (DP?.stats?.pounces || 0) && pounce0 > 0 ? pd : DP?.stats?.pounces || 0; res.pounceFell = Math.max(0, (DP?.stats?.fell || 0) - (pd >= 0 && pounce0 > 0 ? pfell0 : 0));
  res.survive = res.bites.length >= lives ? res.bites[lives - 1] : seconds;
  res.big = window.skyBigAttack?.stats ? { ...window.skyBigAttack.stats } : null; return res;
};

(async () => {
  const { page, errors, close } = await open({ page: file, query, port, difficulty: level });
  await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
  const rows = [], med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; }, sum = (a, k) => a.reduce((s, r) => s + r[k], 0);
  for (const model of models) {
    const mine = [];
    for (let seed = 0; seed < seeds; seed++) { const r = await page.evaluate(run, { model, seed, seconds, reactMean, jitter, dogs, fps, from }); mine.push(r); rows.push(r); if (out) fs.writeFileSync(out, JSON.stringify({ level, file, query, seeds, seconds, from, rows }, null, 1)); }
    const b = mine.map(r => r.bites.length), w = sum(mine, 'windups') || 1;
    console.log([level, model, `噛まれた 中央 ${med(b)}・平均 ${(sum(mine.map(r => ({ n: r.bites.length })), 'n') / mine.length).toFixed(1)}`, `生存 中央 ${med(mine.map(r => r.survive)).toFixed(0)} 秒（2 分持った ${mine.filter(r => r.survive >= seconds).length}/${mine.length}）`,
      `構え ${sum(mine, 'windups')}：噛まれた ${sum(mine.map(r => ({ n: r.bites.length })), 'n')}（うち空中 ${sum(mine, 'air')}・かわしが出せたのに空中 ${sum(mine, 'airReady')}）／自動のかわし ${sum(mine, 'dodged')}／踏み台で取り消し ${sum(mine, 'stompCancel')}／高く浮いて外れ ${sum(mine, 'missHigh')}／離れて外れ ${sum(mine, 'missAway')}／ほか ${sum(mine, 'missOther') + sum(mine, 'cancelled')}`,
      `押した ${sum(mine, 'presses')}（構えの間 ${sum(mine, 'inWindup')}）・踏み台 ${sum(mine, 'stomps')}・空中キック ${sum(mine, 'kicks')}（ゲージ払い ${sum(mine, 'airKicks')}）・落下 ${sum(mine, 'fell')}・犬に噛まれた ${sum(mine, 'dogBites')}・犬の飛びつき ${sum(mine, 'pounces')}・犬が落ちた ${sum(mine, 'dogFalls')}（飛びつきの最中・直後 ${sum(mine, 'pounceFell')}）・合わせた ${sum(mine, 'parries')}（予告の間 ${sum(mine, 'early')}・赤 ${sum(mine, 'red')}・物の上 ${sum(mine, 'redUp')}）／合図 ${sum(mine, 'cues')}`].join('\t'));
  }
  if (out) fs.writeFileSync(out, JSON.stringify({ level, file, query, seeds, seconds, rows }, null, 1));
  if (errors.length) console.log('errors', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
