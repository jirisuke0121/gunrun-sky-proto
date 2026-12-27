// 下手な走者（weak）と普通の走者（mid）を、実ゲーム・実際のライフで走らせ、生存時間と逃げ切り率を出す（docs/ENTRY_STEP_2026-12-23.md）。
//   node tools/entry/step-bot.cjs --level=normal --bots=weak,mid --seeds=48 [--query=&step=slow] [--set=stand:.3,parry:.5] [--port=23112] [--from=0]
//   node tools/entry/step-bot.cjs --plan=plan.txt --out=runs.jsonl   （何案も続けて。下の plan の形）
// 1 ランごとに、ほかの計測が動いていない時だけ走らせ、途中で混んだランは捨てる（gate.cjs）。
// 人と同じ画面（navigator.webdriver を false に見せる）：素手で始まり、銃は自動で撃たない。走者は撃たない・道具を使わない（ナイフは自動）。
// 時間は仮想時計（tools/loop-bot/virtual-clock.js）で進め、絵の乱数を分けるので、機械が混んでいても 1 ランの中身は同じになる。
// 走者（人に似せた所）：走る／立ち止まるを交互に繰り返す（追手が近くても止まる。Y8 の足あと：ノーマルの人は 4 割の時間が 1 m/s 未満）・
//   行き先は R 秒ごとにしか選び直さず、良し悪しの見積もりに noise（m）のずれがある・合図が出ても parry の割合でしか押さない（見てから 0.3 秒）。
//   段差・すき間・飛び降りは、手前でジャンプを押す（踏み外して落ちることもある）。
// 数字の合わせ込み：Y8 12/19〜23 の旧市街（docs の 2 章）。weak＝止まっている割合 0.4 以上の人、mid＝0.4 未満の人。
const fs = require('node:fs'), path = require('node:path'), { root, serve, launch, quiet } = require('./browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const BOTS = {
  weak: { stand: .58, move: 1.6, think: 1.5, noise: 7, parry: .05 },
  mid: { stand: .15, move: 3, think: .35, noise: 1, parry: .3 },
};
const set = Object.fromEntries(arg('set', '').split(',').filter(Boolean).map(s => { const [k, v] = s.split(':'); return [k, +v]; }));
const level = arg('level', 'normal'), bots = arg('bots', 'weak,mid').split(','), seeds = +arg('seeds', 48), from = +arg('from', 0), port = +arg('port', 23112), query = arg('query', ''), out = arg('out', '');
const LOOKS = /\/(wind-fx|three-core|three-loader|voice-sfx|unity-explosion-fx|flow-feel|gun-recoil|character-look|paraglider-opening|dog-model|dodge-show|zombie-vault|bite-shove|[\w-]*(?:sfx|audio|music))\.js$/;

const run = ({ bot, seed }) => {
  const g = __game, c = g.P, N = g.NAV, n = N.nodes, dt = 1 / 60, K = window.__vclock, B = bot;
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const rng = s => { let v = s >>> 0; return () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296); };
  Math.random = rng(1000 + seed * 7919); const rnd = rng(77 + seed * 104729); for (let i = 0; i < 8; i++) { rnd(); Math.random(); }
  const exp = m => Math.min(m * 3, -Math.log(Math.max(1e-6, rnd())) * m), gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, rnd()))) * Math.cos(2 * Math.PI * rnd());
  if (!window.__adj) { window.__adj = n.map(() => []); for (const e of N.E) if ([0, 1, 6, 7].includes(e.kind) && !(e.kind === 1 && e.climb > 2.6) && !(e.kind === 6 && e.len > 3.6) && !(e.kind === 7 && (e.fall || 0) > 7)) window.__adj[e.from].push(e); }
  const adj = window.__adj;
  for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
  document.getElementById('unityResultCard') && (document.getElementById('unityResultCard').hidden = true);
  g.startGame(); g.S.sendLog = false; window.skyParry?.reset?.();
  const live = () => g.zombies.filter(z => !z.dead && !z.remove && !(z.spawnT > 0));
  const dist = (z, p) => Math.hypot(z.pos.x - p.x, z.pos.z - p.z) + Math.abs(z.pos.y - p.y) * 1.5;
  let path = [], pickT = 0, moving = true, phaseT = 1 + rnd(), upAt = -1, reactAt = -1, lastSeq = window.skyParry?.cueSeq ?? 0, stuck = 0, stillN = 0, frames = 0, nearN = 0, nearStill = 0, lastJump = -9;
  const standMean = B.move * B.stand / Math.max(.02, 1 - B.stand);
  const pick = zs => {
    const from = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); path = []; if (!(from >= 0)) return;
    const D = new Map([[from, 0]]), par = new Map(), q = [from];
    for (let h = 0; h < q.length && q.length < 700; h++) { const a = q[h], da = D.get(a); if (da > 15) continue; for (const e of adj[a]) if (!D.has(e.to)) { D.set(e.to, da + e.len + (e.kind ? 1.5 : 0)); par.set(e.to, e); q.push(e.to); } }
    let best = -1, bestS = -1e9; const ids = [...D.keys()];
    for (let i = 0; i < 40; i++) { const b = ids[rnd() * ids.length | 0]; if (D.get(b) < 4) continue; let s = 30; for (const z of zs) s = Math.min(s, dist(z, n[b]));
      // 途中に追手がいる道は避ける（気づく程度：ずれ込み）
      let k = b, near = 30; while (par.has(k)) { for (const z of zs) near = Math.min(near, dist(z, n[k])); k = par.get(k).from; } s += Math.min(near, 4) * 1.5 + gauss() * B.noise; if (s > bestS) { bestS = s; best = b; } }
    for (let k = best; k >= 0 && par.has(k); k = par.get(k).from) path.unshift(par.get(k));
  };
  const lives = c.life, hits = [], falls = []; let life = c.life, fell = g.stats.falls || 0, t = 0, presses = 0;
  let lit = false, obey = false, seenAt = 0;   // follow：光る道（easy-help.js）が出たとき、その割合で従う（立ち止まりをやめ、道の点を順に追う）
  const press = () => { key('Space', 'keydown'); upAt = t + .06; lastJump = t; presses++; };
  g.keys.KeyW = true; key('KeyW', 'keydown'); let over = '';
  for (let i = 0; i < 60 * 128; i++, t += dt) {
    if (g.GAME.over || g.mode !== 'play') break;
    const zs = live(); let near = 99; for (const z of zs) near = Math.min(near, dist(z, c.pos));
    if (t >= phaseT) { moving = !moving; phaseT = t + (moving ? .3 + exp(B.move) : .2 + exp(standMean)); }
    if (upAt >= 0 && t >= upAt) { key('Space', 'keyup'); upAt = -1; }
    const air = !c.onGround && c.state === 'normal', busy = c.state !== 'normal' && c.state !== 'slide';
    const H = window.skyEasyHelp, shown = !!(B.follow && H?.showing && H.route); if (shown && !lit) { obey = rnd() < B.follow; seenAt = t + .5 + rnd() * .5; } lit = shown; if (!shown) obey = false;
    const led = obey && t >= seenAt; if (led) moving = true;
    const go = moving || air || busy; g.keys.KeyW = go;
    if (led && !busy && !air) {
      const pts = H.route.pts; let i = 1; while (i < pts.length - 1 && Math.hypot(pts[i].x - c.pos.x, pts[i].z - c.pos.z) < .7) i++;
      const q = pts[i]; c.yaw = Math.atan2(-(q.x - c.pos.x), -(q.z - c.pos.z)); path = []; pickT = 0;
      if (q.kind && t - lastJump > .5 && Math.hypot(pts[i - 1].x - c.pos.x, pts[i - 1].z - c.pos.z) < .7) press();
      stuck = Math.hypot(c.vel.x, c.vel.z) < 1 ? stuck + dt : 0; if (stuck > .5 && t - lastJump > .5) { press(); stuck = 0; }
    } else if (go && !busy && !air) {
      if (t >= pickT || !path.length) { pick(zs); pickT = t + B.think; }
      while (path.length && Math.hypot(n[path[0].to].x - c.pos.x, n[path[0].to].z - c.pos.z) < .6 && Math.abs(n[path[0].to].y - c.pos.y) < .8) path.shift();
      const e = path[0];
      if (e) { const a = n[e.to]; c.yaw = Math.atan2(-(a.x - c.pos.x), -(a.z - c.pos.z));
        if (e.kind && t - lastJump > .5 && Math.hypot(n[e.from].x - c.pos.x, n[e.from].z - c.pos.z) < .7) press(); }
      stuck = Math.hypot(c.vel.x, c.vel.z) < 1 ? stuck + dt : 0; if (stuck > .5) { if (rnd() < .5 && t - lastJump > .5) press(); pickT = 0; stuck = 0; c.yaw += (rnd() - .5) * 2; }
    }
    const P = window.skyParry; if (P?.on && P.cueSeq !== lastSeq) { lastSeq = P.cueSeq; if (P.cue && reactAt < 0 && rnd() < B.parry) reactAt = t + Math.max(.18, .3 + .06 * gauss()); }
    if (reactAt >= 0 && t >= reactAt) { reactAt = -1; press(); }
    if (i % 3) g.advance(dt); else g.frameOnce(dt); K.step(1000 / 60);   // 体の絵とカメラは 3 回に 1 回（見た目だけ。1 秒 20 コマの端末と同じ）
    frames++; const still = Math.hypot(c.vel.x, c.vel.z) < 1; if (still) stillN++; if (near < 6) { nearN++; if (still) nearStill++; }
    if ((g.stats.falls || 0) > fell) { falls.push(+g.GAME.t.toFixed(1)); fell = g.stats.falls; } else if (c.life < life) hits.push(+g.GAME.t.toFixed(1)); life = c.life;
  }
  key('Space', 'keyup'); key('KeyW', 'keyup'); g.keys.KeyW = false;
  const T = +g.GAME.t.toFixed(1), r = { seed, t: Math.min(120, T), clear: T >= 119.5 && c.life > 0, lives, hits, falls, still: +(stillN / frames).toFixed(2), nearStill: +(nearStill / Math.max(1, nearN)).toFixed(2), parries: P0(), kills: g.stats.kills || 0, jumps: presses };
  function P0() { return window.skyParry?.stats?.parries || 0; }
  return r;
};
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.round(p * (s.length - 1))] : NaN; };
function summary(rows) {
  const n = rows.length, t = rows.map(r => r.t), S = x => Math.round(100 * rows.filter(r => r.clear || r.t >= x).length / n), k = rows.filter(r => r.clear).length, p = k / n, z = 1.96;
  const mid = (p + z * z / 2 / n) / (1 + z * z / n), half = z * Math.sqrt(p * (1 - p) / n + z * z / 4 / n / n) / (1 + z * z / n);
  const gaps = rows.flatMap(r => r.hits.slice(1).map((h, i) => h - r.hits[i])), first = rows.map(r => r.hits[0]).filter(Number.isFinite), hits = rows.reduce((s, r) => s + r.hits.length, 0), falls = rows.reduce((s, r) => s + r.falls.length, 0);
  return { n, clear: Math.round(100 * p), lo: Math.round(100 * (mid - half)), hi: Math.round(100 * (mid + half)), median: q(t, .5), mean: +(t.reduce((a, b) => a + b, 0) / n).toFixed(1), S30: S(30), S45: S(45), S60: S(60), S90: S(90), first: q(first, .5), gap: +q(gaps, .5)?.toFixed(1), chain: Math.round(100 * gaps.filter(x => x < 4).length / Math.max(1, gaps.length)), still: +q(rows.map(r => r.still), .5), fallShare: Math.round(100 * falls / Math.max(1, hits + falls)), parry: +(rows.reduce((s, r) => s + r.parries, 0) / n).toFixed(2) };
}
module.exports = { summary };
if (require.main === module) (async () => {
  // --plan=ファイル：1 行に「名前|難易度|走者|始め|終わり|URL|上書き」。結果は --out の .jsonl に 1 ランずつ足す（途中から続けられる）。行は後から足せる。
  const { gated } = require('./gate.cjs'), plan = arg('plan', ''), done = new Map(), rowsOf = k => done.get(k) || done.set(k, []).get(k);
  if (plan && out && fs.existsSync(out)) for (const l of fs.readFileSync(out, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); rowsOf(r.key).push(r); }
  const jobs = () => plan ? fs.readFileSync(plan, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const [tag, lv, b, a, z, q, st] = l.split('|'); return { tag, level: lv, bots: b.split(','), from: +a, to: +z, query: q || '', set: Object.fromEntries((st || '').split(',').filter(Boolean).map(x => { const [k, v] = x.split(':'); return [k, +v]; })) }; })
    : [{ tag: 'x', level, bots, from, to: from + seeds, query, set }];
  const server = await serve(port), browser = await launch(), wall = Date.now(), state = { waited: 0, redo: 0 };
  const open = async job => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 640, height: 360 } });
    await context.addInitScript(() => { window.__hold = true; Object.defineProperty(navigator, 'webdriver', { get: () => false }); let v = 12345; window.__vrand = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
      try { localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); localStorage.setItem('gunrun-name', 'BOT'); localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-first-run-guide-v1', '{"mission":1,"bonus":1}'); } catch {} });
    await context.addInitScript({ path: root + '/tools/loop-bot/virtual-clock.js' });
    await quiet(context);
    await context.route(u => LOOKS.test(u.pathname), r => { const name = new URL(r.request().url()).pathname; r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(path.join(root, name), 'utf8').replace(/\bMath\.random\b/g, 'window.__vrand') }); });
    const page = await context.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.setDefaultTimeout(240000);
    await page.goto(server.url + `${arg('page', 'index.html')}?challengeDebug=1&paraglider=0&random_start=1&skills=0${job.query}`);
    await page.waitForFunction(() => window.__game && window.skySwing && window.skyZombieClimb && window.skyParry && window.skyStartReadiness?.ready);
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    const id = await page.evaluate(d => { const s = document.getElementById('challengeDifficulty'); s.value = d; s.dispatchEvent(new Event('change', { bubbles: true })); return skyChallenge.id; }, job.level);
    if (id !== job.level) throw Error('level is ' + id);
    await page.evaluate(() => { document.getElementById('bStart').click(); });
    await page.waitForFunction(() => __game.mode === 'play');
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; __vclock.on(); });
    return page;
  };
  try {
    for (;;) {
      const job = jobs().find(j => j.bots.some(b => { const have = new Set(rowsOf([j.tag, j.level, b].join('\t')).map(r => r.seed)); for (let s = j.from; s < j.to; s++) if (!have.has(s)) return true; }));
      if (!job) break;
      const page = await open(job);
      for (const name of job.bots) {
        const key = [job.tag, job.level, name].join('\t'), rows = rowsOf(key), have = new Set(rows.map(r => r.seed)), bot = { ...BOTS[name], ...job.set };
        for (let s = job.from; s < job.to; s++) { if (have.has(s)) continue; const r = { key, query: job.query, set: job.set, ...await gated(() => page.evaluate(run, { bot, seed: s }), state) }; rows.push(r); if (out) fs.appendFileSync(out, JSON.stringify(r) + '\n'); }
        console.log(key + '\t' + JSON.stringify(summary(rows)));
      }
      if (page.errors.length) console.log('errors', [...new Set(page.errors)].slice(0, 4));
      await page.context().close();
    }
    console.log(`wall ${((Date.now() - wall) / 1000).toFixed(0)}s・静かになるのを待った ${state.waited}s 以上・混んで捨てたラン ${state.redo}`);
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
