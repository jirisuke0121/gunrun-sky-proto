// 素手の一撃を、走る模型で測る（docs/STRIKE_2026-12-25.md 5 章）。旧市街と寺を同じ走り方で走らせ、技の回数・たまった数・飛ばした数・落とした数・噛まれた数・生き残った秒を出す。
//   node tools/strike/bots.cjs --map=town|temple --level=normal --mode=none|knife|strike --seeds=24 [--from=0] [--port=23131] [--out=runs.jsonl] [--set=trick:.6,parry:.4]
// mode：none＝押さない／knife＝今の版（?strike なし。前に届いたらナイフを押す）／strike＝?strike=1（前 3 m に届いたら押す。残りが無ければナイフ）
// 時間は仮想時計（tools/loop-bot/virtual-clock.js）。同じ番号なら同じ結果。人と同じ画面（手動の射撃）。銃は拾っても使わない（素手のまま遊ぶ人）。
// --set=stand:1,parry:.8 で「止まったまま」（居座り）。
// 走者は人ではない：逃げ切り率の絶対値は実プレイと比べず、同じ番号どうしの差と、マップの差だけを見る。
const fs = require('node:fs'), path = require('node:path'), { root, serve, launch, quiet } = require('../entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const BOT = { stand: .12, move: 3, think: .35, noise: 1, parry: .45, trick: .75, hit: .85, see: .22 };
const LOOKS = /\/(wind-fx|three-core|three-loader|voice-sfx|unity-explosion-fx|flow-feel|gun-recoil|character-look|temple-dress|paraglider-opening|dog-model|dodge-show|zombie-vault|bite-shove|[\w-]*(?:sfx|audio|music))\.js$/;

const run = ({ B, seed, mode, seconds }) => {
  const g = __game, c = g.P, I = __skyInternals, N = g.NAV, n = N.nodes, dt = 1 / 60, K = window.__vclock, S = window.skyStrike;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  // 射撃はスマホのボタンで押す（作り物の E キーは、スライディングと射撃が同時に出る＝本物の E はスライディングだけ。12/25 の 1 回めの表はこれが混ざっていた）
  const fire = () => { const b = document.getElementById('tFire'); for (const k of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' })); };
  const rng = s => { let v = s >>> 0; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
  Math.random = rng(1000 + seed * 7919); const rnd = rng(77 + seed * 104729); for (let i = 0; i < 8; i++) { rnd(); Math.random(); }
  const exp = m => Math.min(m * 3, -Math.log(Math.max(1e-6, rnd())) * m), gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  if (!window.__adj) { window.__adj = n.map(() => []); for (const e of N.E) if ([0, 1, 6, 7].includes(e.kind) && !(e.kind === 1 && e.climb > 2.6) && !(e.kind === 6 && e.len > 3.6) && !(e.kind === 7 && (e.fall || 0) > 7)) window.__adj[e.from].push(e); }
  const adj = window.__adj; for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
  g.startGame(); g.S.sendLog = false; window.skyParry?.reset?.(); g.S.gunOn = false;
  const live = () => g.zombies.filter(z => !z.dead && !z.remove && !(z.spawnT > 0)), dist = (z, p) => Math.hypot(z.pos.x - p.x, z.pos.z - p.z) + Math.abs(z.pos.y - p.y) * 1.5;
  let road = [], pickT = 0, moving = true, phaseT = 1 + rnd(), upAt = -1, reactAt = -1, fireAt = -1, lastSeq = window.skyParry?.cueSeq ?? 0, stuck = 0, lastJump = -9, lit = false, inside = false, nearFrames = 0, frontFrames = 0, frames = 0, metres = 0;
  const standMean = B.move * B.stand / Math.max(.02, 1 - B.stand);
  const pick = zs => {
    const from = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); road = []; if (!(from >= 0)) return; const D = new Map([[from, 0]]), par = new Map(), q = [from];
    for (let h = 0; h < q.length && q.length < 700; h++) { const a = q[h], da = D.get(a); if (da > 15) continue; for (const e of adj[a]) if (!D.has(e.to)) { D.set(e.to, da + e.len + (e.kind ? 1.5 : 0)); par.set(e.to, e); q.push(e.to); } }
    let best = -1, bestS = -1e9; const ids = [...D.keys()];
    for (let i = 0; i < 40; i++) { const b = ids[rnd() * ids.length | 0]; if (D.get(b) < 4) continue; let s = 30; for (const z of zs) s = Math.min(s, dist(z, n[b])); let k = b, near = 30; while (par.has(k)) { for (const z of zs) near = Math.min(near, dist(z, n[k])); k = par.get(k).from; } s += Math.min(near, 4) * 1.5 + gauss() * B.noise; if (s > bestS) { bestS = s; best = b; } }
    for (let k = best; k >= 0 && par.has(k); k = par.get(k).from) road.unshift(par.get(k));
  };
  const knifeReach = () => { const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); return live().some(z => { const dx = z.pos.x - c.pos.x, dz = z.pos.z - c.pos.z, d = Math.hypot(dx, dz); return d < 2.4 && Math.abs(z.pos.y - c.pos.y) < 1.4 && (d < .4 || (dx * fx + dz * fz) / d > .64); }); };
  // 空振りの理由（--why=1）：当たるはずの瞬間に、直前 0.6 秒に届いていた追手がどこにいたか（距離・前から何度・高さの差）
  const why = [], recent = new Map(); let whiffs = 0, emptyFrames = 0;
  const whyNow = () => { const w = window.skyFollowCamera?.wish, v = Math.hypot(c.vel.x, c.vel.z), f = w || (v > 1.5 ? { x: c.vel.x / v, z: c.vel.z / v } : { x: -Math.sin(c.yaw), z: -Math.cos(c.yaw) }); let best = null; for (const [z, at] of recent) { if (t - at > .6) continue; const dx = z.pos.x - c.pos.x, dz = z.pos.z - c.pos.z, d = Math.hypot(dx, dz), a = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / (d || 1)))) * 180 / Math.PI; if (!best || d < best[0]) best = [+d.toFixed(2), Math.round(a), +(z.pos.y - c.pos.y).toFixed(1), z.dead ? 'dead' : z.act ? 'act' : '', +(t - at).toFixed(2)]; } return best || ['none']; };
  const frnd = rng(9001 + seed * 31337); let fed = 0; const lives = c.life, hits = []; let life = c.life, fell = g.stats.falls || 0, falls = 0, t = 0, used = [];
  const press = () => { key('Space', 'keydown'); upAt = t + .06; lastJump = t; }; g.keys.KeyW = true; key('KeyW', 'keydown'); let px = c.pos.x, pz = c.pos.z;
  for (let i = 0; i < 60 * seconds; i++, t += dt) {
    if (g.GAME.over || g.mode !== 'play') break; g.S.gunOn = false;
    const zs = live(); let near = 99; for (const z of zs) near = Math.min(near, dist(z, c.pos));
    if (t >= phaseT) { moving = !moving; phaseT = t + (moving ? .3 + exp(B.move) : .2 + exp(standMean)); } if (upAt >= 0 && t >= upAt) { key('Space', 'keyup'); upAt = -1; }
    const air = !c.onGround && c.state === 'normal', busy = c.state !== 'normal' && c.state !== 'slide', camp = B.stand >= 1, go = !camp && (moving || air || busy); g.keys.KeyW = go;
    // stand:1 ＝ 居座り：開始の所から動かず、いちばん近い追手の方へ向き直りながら、合図でかわし・届いたら押す
    if (camp && zs.length) { let b = zs[0]; for (const z of zs) if (dist(z, c.pos) < dist(b, c.pos)) b = z; const to = Math.atan2(-(b.pos.x - c.pos.x), -(b.pos.z - c.pos.z)), d = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)); c.yaw += Math.max(-7 * dt, Math.min(7 * dt, d)); }
    if (go && !busy && !air) {
      if (t >= pickT || !road.length) { pick(zs); pickT = t + B.think; }
      while (road.length && Math.hypot(n[road[0].to].x - c.pos.x, n[road[0].to].z - c.pos.z) < .6 && Math.abs(n[road[0].to].y - c.pos.y) < .8) road.shift();
      const e = road[0]; if (e) { const a = n[e.to]; c.yaw = Math.atan2(-(a.x - c.pos.x), -(a.z - c.pos.z)); if (e.kind && t - lastJump > .5 && Math.hypot(n[e.from].x - c.pos.x, n[e.from].z - c.pos.z) < .7) press(); }
      stuck = Math.hypot(c.vel.x, c.vel.z) < 1 ? stuck + dt : 0; if (stuck > .5) { if (rnd() < .5 && t - lastJump > .5) press(); pickT = 0; stuck = 0; c.yaw += (rnd() - .5) * 2; }
      // 決め技・乗り越えの技：今押せば出る合図が点いたら、trick の割合で押す
      const ready = !!window.skyFlowVault?.ready; if (ready && !lit && t - lastJump > .3 && rnd() < B.trick) press(); lit = ready;
      if (t - lastJump > .5 && !ready) { const p = window.skyFlowVault?.look?.(); if (p && !p.why && rnd() < B.trick * .5) press(); }
    }
    const P = window.skyParry; if (P?.on && P.cueSeq !== lastSeq) { lastSeq = P.cueSeq; if (P.cue && reactAt < 0 && rnd() < B.parry) reactAt = t + Math.max(.18, .3 + .06 * gauss()); }
    if (reactAt >= 0 && t >= reactAt) { reactAt = -1; press(); }
    // 前に届く相手がいる：見てから see 秒で、hit の割合で押す
    const inR = mode === 'strike' ? (S.charges > 0 ? S.inRange : knifeReach()) : mode === 'knife' ? knifeReach() : false;
    if (inR && !inside && fireAt < 0 && rnd() < B.hit) fireAt = t + Math.max(.1, B.see + .05 * gauss()); inside = inR;
    if (fireAt >= 0 && t >= fireAt) { fireAt = -1; fire(); }
    if (B.feed && frnd() < B.feed * dt / 60) { g.stats.gapTricks = (g.stats.gapTricks || 0) + 1; fed++; }
    if (i % 3) g.advance(dt); else g.frameOnce(dt); K.step(1000 / 60); frames++; const step = Math.hypot(c.pos.x - px, c.pos.z - pz); if (step < 1) metres += step; px = c.pos.x; pz = c.pos.z;
    if (near < 3) nearFrames++; if (inR) frontFrames++;
    if (S) { if (!(S.charges > 0)) emptyFrames++; if (S.charges > 0 && S.inRange) for (const q of S.targets()) recent.set(q.z, t); if (S.counts.whiff > whiffs) { whiffs = S.counts.whiff; why.push(whyNow()); } }
    if ((g.stats.falls || 0) > fell) { falls++; fell = g.stats.falls; } else if (c.life < life) hits.push(+g.GAME.t.toFixed(1)); life = c.life;
  }
  key('Space', 'keyup'); key('KeyW', 'keyup'); g.keys.KeyW = false; const T = +g.GAME.t.toFixed(1), s = g.stats, q = window.skyParry?.stats || {};
  return { seed, t: Math.min(120, T), clear: T >= 119.5 && c.life > 0, lives, bites: hits.length, falls, fed, gap: (s.gapTricks || 0) - fed, leap: s.leaps || 0, parry: (q.parries || 0) + (q.airKicks || 0), kills: s.kills || 0, drops: s.drops || 0, knife: s.knifeHits || 0, metres: Math.round(metres),
    near3: +(nearFrames / frames).toFixed(3), front: +(frontFrames / frames).toFixed(3), ...(S ? { rule: [S.rule.start, S.rule.max, S.rule.need], empty: +(emptyFrames / frames).toFixed(3), why, after: S.counts.log.filter(r => r.length >= 8).map(r => r.slice(5, 8)), strike: { ...S.counts, log: S.counts.log.length } } : null) };
};
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function summary(rows) {
  const min = rows.reduce((s, r) => s + r.t, 0) / 60, per = f => +(rows.reduce((s, r) => s + f(r), 0) / min).toFixed(2), sum = f => rows.reduce((s, r) => s + f(r), 0), o = { n: rows.length, 分: +min.toFixed(1), 秒中央: med(rows.map(r => r.t)), 秒平均: +mean(rows.map(r => r.t)).toFixed(1), 逃切: rows.filter(r => r.clear).length, '噛/分': per(r => r.bites), '落/分': per(r => r.falls), '技/分': per(r => r.gap + r.leap + r.parry), 決め: per(r => r.gap), 乗越: per(r => r.leap), かわし: per(r => r.parry), '倒/分': per(r => r.kills) };
  if (rows[0]?.strike) Object.assign(o, { '使/分': per(r => r.strike.used), '貯/分': per(r => r.strike.gained), 無駄技: sum(r => r.strike.wasted), 使: sum(r => r.strike.used), 当: sum(r => r.strike.hits), 二体: sum(r => r.strike.two), 縁: sum(r => r.strike.lips), 倒: sum(r => r.strike.kills), 落: sum(r => r.strike.drops), 空振: sum(r => r.strike.whiff), '残0の割合': +mean(rows.map(r => r.empty ?? NaN)).toFixed(2), '前に届く割合': +mean(rows.map(r => r.front)).toFixed(3), 蹴れる: +(rows.reduce((s, r) => s + (1 - (r.empty ?? 1)) * r.t, 0) / rows.reduce((s, r) => s + r.t, 0)).toFixed(2), 決まり: (rows[0].rule || []).join('-') }), (A => A.length && Object.assign(o, { 押: sum(r => r.strike.pressed), 当率: +(sum(r => r.strike.used) / Math.max(1, sum(r => r.strike.used + r.strike.whiff))).toFixed(2), 巻込: sum(r => r.strike.bowled || 0), 余裕中央: med(A.map(a => a[0])), '1.5秒内に噛': +(A.filter(a => a[1] < 1.5).length / A.length).toFixed(2), '3秒内に噛': +(A.filter(a => a[1] < 3).length / A.length).toFixed(2) }))(rows.flatMap(r => r.after || []));
  const fedSum = sum(r => r.fed || 0); if (fedSum) o['足した技/分'] = +(fedSum / min).toFixed(2);
  return o;
}
module.exports = { summary };
if (require.main === module) (async () => {
  const map = arg('map', 'town'), level = arg('level', 'normal'), modes = arg('mode', 'strike').split(','), seeds = +arg('seeds', 12), from = +arg('from', 0), out = arg('out', ''), seconds = +arg('seconds', 124), extra = arg('query', '');
  const B = { ...BOT, ...Object.fromEntries(arg('set', '').split(',').filter(Boolean).map(s => { const [k, v] = s.split(':'); return [k, +v]; })) }, file = map === 'temple' ? 'temple.html' : 'index.html';
  const server = await serve(+arg('port', 23131)), browser = await launch(), wall = Date.now();
  try {
    for (const mode of modes) {
      const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 640, height: 360 } });
      await context.addInitScript(() => { window.__hold = true; Object.defineProperty(navigator, 'webdriver', { get: () => false }); let v = 12345; window.__vrand = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
        try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'BOT'); localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-first-run-guide-v1', '{"mission":1,"bonus":1}'); } catch {} });
      await context.addInitScript({ path: root + '/tools/loop-bot/virtual-clock.js' }); await quiet(context);
      await context.route(u => LOOKS.test(u.pathname), r => { const name = new URL(r.request().url()).pathname; r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(root, name), 'utf8').replace(/\bMath\.random\b/g, 'window.__vrand') }); });
      const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
      await page.goto(server.url + `${file}?challengeDebug=1&paraglider=0&random_start=1&skills=0&manualFire=1${mode === 'strike' ? '&strike=1' : ''}${extra}`);
      await page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyParry && window.skyStartReadiness?.ready); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
      await page.evaluate(d => { for (const el of document.querySelectorAll('details')) el.open = true; const s = document.getElementById('challengeDifficulty'); if (s) { s.value = d; s.dispatchEvent(new Event('change', { bubbles: true })); } if (skyChallenge.id !== d) document.querySelector(`[data-difficulty=${d}]`)?.click(); }, level);
      const id = await page.evaluate(() => { document.getElementById('bStart').click(); return skyChallenge.id; }); if (id !== level) throw Error('level is ' + id);
      await page.waitForFunction(() => __game.mode === 'play'); await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; __vclock.on(); });
      const rows = [];
      for (let s = from; s < from + seeds; s++) { const r = { map, level, mode, ...await page.evaluate(run, { B, seed: s, mode, seconds }) }; rows.push(r); if (out) fs.appendFileSync(out, JSON.stringify(r) + '\n'); }
      console.log(`${map} ${level} ${mode}\t${JSON.stringify(summary(rows))}`); if (errors.length) console.log('errors', [...new Set(errors)].slice(0, 4)); await context.close();
    }
    console.log(`wall ${((Date.now() - wall) / 1000).toFixed(0)}s`);
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
