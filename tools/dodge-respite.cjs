// かわした後、どれだけ差が付くか（docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md 17 章）。実ページ・本物の追手の AI。
//   node tools/dodge-respite.cjs [--out=file.json]     MAP=index|temple  LEVELS=normal,hard  SPOTS=8  QUERY=dodgePlan=old
//   KINDSPEED=1.2：場面の追手の種類の速さを決め打ち（犬＝1.2・俊足 1.1・重装 0.88。無ければランの乱数の混ざり方のまま）。12/09 の見積もりの直しを測る用
// 場面（人は立って待つ → 噛まれる瞬間に自動のかわし → 着地したら走って逃げる模型）：
//   trail  後ろに 3 体の列（逃げている途中で追いつかれた形）   front  正面に 3 体の列
//   ring   3 方向から囲まれる                                  side   右から 1 体、後ろと左前に 1 体ずつ
//   pincer 正面 1 体と後ろ 2 体の挟み
// 余裕＝着地してから、よろけていない追手が 1.1 m 以内に来る（または噛まれる・次のかわしが出る）までの秒数。上限 8 s。
//   MODE=stand（既定）：着地した所に立ったまま。模型に左右されない、じかの測定。平らな所を走って逃げた場合は、
//     余裕 × 追手の速さ ÷（追手の速さ − 6）秒もつ（ノーマル 6.5 m/s で 13 倍、ハード 7.4 m/s で 5.3 倍）。
//     目標「走れば 4 s（ハード 3 s）は噛まれない」は、立ったままの余裕で 0.31 s（ハード 0.57 s）に当たる → 合格の線は 0.6 s。
//   MODE=flee：着地したら走って逃げる模型（16 方向のうち、同じ高さの床が 3 m 続く向きで、3 m 先がいちばん追手から遠い向き。
//     跳ばない・登らない）。屋上の端で止まるので、人より短く出る（参考）。
const fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18951), base = `http://127.0.0.1:${port}/`;
const page = (process.env.MAP || 'index') + '.html', levels = (process.env.LEVELS || 'normal,hard').split(',');
const SPOTS = Number(process.env.SPOTS || 8), outFile = (process.argv.find(a => a.startsWith('--out=')) || '').split('=')[1];
const MODE = process.env.MODE === 'flee' ? 'flee' : 'stand';
const TARGET = MODE === 'flee' ? { easy: 4, normal: 4, hard: 3, extreme: 3 } : { easy: .6, normal: .6, hard: .6, extreme: .6 };
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const result = { page, mode: MODE, query: process.env.QUERY || '', levels: {} };
    for (const level of levels) {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
      await ctx.addInitScript(id => { window.__hold = true; try { localStorage.setItem('gunrun-challenge-difficulty-v1', id); } catch {} }, level);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
      await p.goto(base + page + '?dodgeDemo=1&shakeMoment=0&dodgeSlow=0&parry=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''));
      await p.waitForFunction(() => window.skyAutoDodge && window.skyDodgeDemo && window.skyChallenge && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && document.body.dataset.skyDodgeDemo === 'on');
      const info = await p.evaluate(([SPOTS, MODE, EDGE, KINDSPEED]) => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, TAU = Math.PI * 2;
        g.S.sendLog = false;
        const floorNear = (x, z, y, tol = .3) => { let best = null; for (const b of s.near(x - .05, z - .05, x + .05, z + .05)) if (b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < tol && (best === null || b.maxY > best)) best = b.maxY; return best; };
        const stand = (x, y, z) => floorNear(x, z, y) !== null && s.oe(x, y + .05, z, .32, 1.8);
        const rng = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        // 追手の位置（前 f・右 r、m）。最初の 1 体は噛みかけで近くに置く。
        const SCENES = {
          trail: [[-1.1, 0, { atkT: .15 }], [-2.5, .5], [-3.9, -.6]],
          front: [[1.1, 0, { atkT: .15 }], [3, .4], [4.6, -.5]],
          ring: [[1.3, 0], [-.75, 1.3], [-.75, -1.3]],
          side: [[0, 1.1, { atkT: .15 }], [-3, 0], [4.5, -2]],
          pincer: [[1.1, 0, { atkT: .15 }], [-3.2, 0], [-4.8, .8]],
        };
        const spec = (name, n, yaw) => {
          const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw), at = { x: n.x, y: n.y + .001, z: n.z };
          if (!stand(at.x, at.y, at.z)) return null;
          const zombies = [];
          for (const [f, r, extra] of SCENES[name]) {
            const x = at.x + fx * f + rx * r, z = at.z + fz * f + rz * r;
            if (!stand(x, at.y, z)) return null;
            // 人との間も通れる（壁ごしに置かない）。
            for (let k = 1; k < 6; k++) if (!s.oe(at.x + (x - at.x) * k / 6, at.y + .3, at.z + (z - at.z) * k / 6, .25, 1.3)) return null;
            zombies.push({ x, z, extra });
          }
          return { at, yaw, zombies, kind: name, label: name };
        };
        // 場面ごとに、乱数で選んだ足場点と向きから、置ける所を SPOTS 個。
        const spots = {};
        for (const name of Object.keys(SCENES)) {
          const rand = rng(20261206 + name.length * 977 + name.charCodeAt(0)), nodes = g.NAV.nodes, list = [];
          for (let tries = 0; tries < (EDGE ? 2500 : 6000) && list.length < SPOTS; tries++) {
            const n = nodes[Math.floor(rand() * nodes.length)], yaw = Math.floor(rand() * 8) * TAU / 8;
            if (!n || Math.abs(n.x) > 70 || Math.abs(n.z) > 45) continue;
            if (list.some(q => Math.hypot(q.at.x - n.x, q.at.z - n.z) < 6)) continue;
            const sp = spec(name, n, yaw); if (!sp) continue;
            // EDGE=1：高さの違う着地点（地形で離す）が選ばれる所だけ。前の動き（dodgePlan=old）でも同じ場所で測れるよう、探す間だけ新しい選び方にする。
            if (EDGE) {
              const A = window.skyAutoDodge, mode = A.planMode; A.planMode = 'edge';
              const pv = window.skyDodgeDemo.place(sp) && A.preview(window.skyDodgeDemo.own[0]);
              const ok = pv && A.lastChoice?.terrain && (EDGE === 'down' ? pv.to.y < sp.at.y - .5 : EDGE === 'up' ? pv.to.y > sp.at.y + .5 : true);
              A.planMode = mode;
              if (!ok) continue;
            }
            list.push(sp);
          }
          spots[name] = list;
        }
        window.__spots = spots;
        window.__run = (name, index, seed) => {
          const sp = spots[name][index]; if (!sp) return null;
          let st = seed >>> 0; Math.random = rng(st);
          g.GAME.t = 60; g.GAME.over = false;
          for (const k of Object.keys(g.keys)) g.keys[k] = false;
          if (!window.skyDodgeDemo.place(sp)) return null;
          if (KINDSPEED) for (const z of window.skyDodgeDemo.own) { z.kind ||= 'walker'; z.typeSpeed = KINDSPEED; }
          const own = window.skyDodgeDemo.own, dodge = window.skyAutoDodge, start = dodge.counts.dodges, life = c.life;
          const r = { scene: name, spot: index, seed, at: [+sp.at.x.toFixed(1), +sp.at.y.toFixed(1), +sp.at.z.toFixed(1)], speed: +(window.skyChallenge?.speed?.(1, s.U.zombieSpeed) ?? s.U.zombieSpeed).toFixed(2) };
          let t = 0, trig = -1, land = -1, dir = null;
          const dists = () => own.filter(z => !z.dead).map(z => ({ z, d: Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z), dy: Math.abs(z.pos.y - c.pos.y) }));
          for (let i = 0; i < 60 * 16; i++) {
            if (land >= 0 && MODE === 'flee') {
              // 逃げる模型。
              let best = null, bestScore = -1, keep = -1;
              for (let k = 0; k < 16; k++) {
                const a = k * TAU / 16, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
                for (let d = .5; d <= 3 && ok; d += .5) ok = floorNear(c.pos.x + ux * d, c.pos.z + uz * d, c.pos.y, .6) !== null && s.oe(c.pos.x + ux * d, c.pos.y + .3, c.pos.z + uz * d, .32, 1.5);
                if (!ok) continue;
                let score = 99; for (const z of own) if (!z.dead) score = Math.min(score, Math.hypot(z.pos.x - c.pos.x - ux * 3, z.pos.z - c.pos.z - uz * 3));
                if (dir && Math.abs(dir.x - ux) + Math.abs(dir.z - uz) < 1e-6) keep = score;
                if (score > bestScore) { bestScore = score; best = { x: ux, z: uz }; }
              }
              if (!(dir && keep >= bestScore * .85)) dir = best;
              if (dir) { c.yaw = Math.atan2(-dir.x, -dir.z); g.keys.KeyW = true; } else g.keys.KeyW = false;
            }
            g.advance(dt); t += dt;
            if (land >= 0 && dir) c.yaw = Math.atan2(-dir.x, -dir.z);
            if (trig < 0 && dodge.counts.dodges > start) {
              trig = t; const d = JSON.parse(document.body.dataset.skyAutoDodge || '{}'); r.kind = d.kind; r.heads = d.heads; r.total = d.total;
              r.plan = dodge.lastChoice || null;
            }
            if (trig < 0 && (c.life < life || t > 5)) { r.result = c.life < life ? 'bitten' : 'notrig'; break; }
            if (trig >= 0 && land < 0 && !dodge.flying && c.onGround) {
              land = t; const D = dists();
              r.dy = +(c.pos.y - sp.at.y).toFixed(2); r.moved = +Math.hypot(c.pos.x - sp.at.x, c.pos.z - sp.at.z).toFixed(2);
              r.stunned = D.filter(q => q.z.stun > 0).length; r.nearFree = +Math.min(9, ...D.filter(q => !(q.z.stun > 0)).map(q => q.d)).toFixed(2);
            }
            if (window.__trace && trig >= 0 && i % 6 === 0) (r.trace = r.trace || []).push([+(t - trig).toFixed(2), dodge.flying ? 'fly' : land >= 0 ? 'run' : '-', +Math.hypot(c.vel.x, c.vel.z).toFixed(1), ...dists().map(q => `${q.d.toFixed(1)}${q.z.stun > 0 ? 's' : ''}/${Math.hypot(q.z.vel.x, q.z.vel.z).toFixed(1)}`)].join(' '));
            if (land >= 0) {
              const D = dists(), near = D.some(q => q.d < 1.1 && q.dy < 1.2 && !(q.z.stun > 0));
              const why = c.life < life ? 'hurt' : dodge.counts.dodges > start + 1 ? 'dodge' : near ? 'near' : c.pos.y < sp.at.y - 12 ? 'fell' : null;
              if ((why || t - land >= 8) && r.respite === undefined) { r.respite = +Math.min(8, t - land).toFixed(2); r.result = why || 'free'; }
              // bite：実際に噛みに来る（噛まれる・次のかわしが出る）まで。段の上下にいて 1.1 m 以内でも噛めない相手を見分ける。
              if ((why && why !== 'near') || t - land >= 8) { r.bite = +Math.min(8, t - land).toFixed(2); break; }
            }
          }
          for (const k of Object.keys(g.keys)) g.keys[k] = false;
          return r;
        };
        g.GAME.t = 60;
        return { speed: window.skyChallenge?.speed?.(1, s.U.zombieSpeed) ?? s.U.zombieSpeed, level: window.skyChallenge.id, counts: Object.fromEntries(Object.entries(spots).map(([k, v]) => [k, v.length])) };
      }, [SPOTS, MODE, process.env.EDGE === '1' ? true : process.env.EDGE || false, Number(process.env.KINDSPEED) || 0]);
      console.log(level, JSON.stringify(info));
      const rows = [];
      if (process.env.TRACE) { const [n, i, sd] = process.env.TRACE.split(':'); const r = await p.evaluate(([n, i, sd]) => { window.__trace = true; return window.__run(n, i, sd); }, [n, +i, +sd]); console.log(JSON.stringify({ ...r, trace: undefined })); console.log(r.trace.join('\n')); await ctx.close(); continue; }
      for (const name of Object.keys(info.counts)) for (let i = 0; i < info.counts[name]; i++) for (const seed of [1, 2]) {
        const r = await p.evaluate(([n, i, sd]) => window.__run(n, i, sd), [name, i, seed]);
        if (r) rows.push(r);
      }
      const target = TARGET[level] ?? 4, stat = list => {
        const v = list.filter(r => r.respite !== undefined).map(r => r.respite).sort((a, b) => a - b);
        if (!v.length) return { n: 0 };
        const kinds = {}; for (const r of list) if (r.kind) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
        return { n: v.length, median: v[v.length >> 1], p25: v[Math.floor(v.length * .25)], mean: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2),
          reach: +(v.filter(x => x >= target).length / v.length).toFixed(2), notrig: list.filter(r => r.result === 'notrig' || r.result === 'bitten').length, kinds };
      };
      const v = info.speed, mid = stat(rows).median;
      console.log(level, MODE, `speed ${v.toFixed(2)} m/s`, MODE === 'stand' && v > 6 ? `→ 走って逃げた場合の換算：中央値 ${(mid * v / (v - 6)).toFixed(1)} s` : '');
      const bites = rows.filter(r => r.bite !== undefined).map(r => r.bite).sort((a, b) => a - b);
      if (bites.length) console.log(`  bite（噛みに来るまで）中央値 ${bites[bites.length >> 1]} s・下位 1/4 ${bites[bites.length >> 2]} s`);
      const summary = { all: stat(rows) };
      for (const name of Object.keys(info.counts)) summary[name] = stat(rows.filter(r => r.scene === name));
      result.levels[level] = { info, target, summary, rows };
      console.log(level, `target ${target}s`);
      for (const [k, v] of Object.entries(summary)) console.log(' ', k.padEnd(7), JSON.stringify(v));
      if (errors.length) console.log('errors', errors.slice(0, 5));
      await ctx.close();
    }
    if (outFile) fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
