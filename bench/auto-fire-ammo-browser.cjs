// 自動射撃の撃つ場面を絞った前後で、弾の持ちと危なさを比べる（2026-12-06、docs/AUTO_FIRE_GATE_2026-12-06.md）。
//
// bench/night-events-browser.cjs と同じ作り：実際の 120 秒のラン（bench/data/night-trails.json、1 Hz の軌跡を 20 Hz に補間）に
// 沿って走者を動かし、追手・出来事・自動射撃は本物を乱数固定で動かす。走者はやられない（無敵）ので、必ず 120 秒走る。
// 向きは進む方向（三人称で走っている向き）。同じ軌跡・乱数で ?autoFireGate=0（前）と既定（後）を走らせて比べる。
//   測る物：撃った数・距離の内訳、弾切れの秒数と最初の弾切れの時刻、倒した数・落とした数、
//           追手が 1.2 m 以内にいた秒数（無敵でなければ噛まれていた時間＝危なさ）、3 m 以内の秒数
// 人の自動射撃は 12/10 に廃止（docs/START_UNARMED_2026-12-10.md）。自動操作のブラウザは今も自動射撃で、開幕が無いので銃を持って始まる。
//   止まって撃つの測定（camp-scan など）がこの自動射撃に頼っているので、撃つ場面の絞り込みが効いているかを最後に確かめる（12/24。前は表を出すだけで、何も見ていなかった）。
// node bench/auto-fire-ammo-browser.cjs [dir] [port]   既定は 36 本（すいた機械で約 15 分）。設計書の表と同じ量（6 本、2〜7 分）は AF_TIERS=normal AF_SEEDS=1
//   AF_TIERS=easy,normal,hard  AF_SEEDS=1,2  AF_MAPS=index.html  AF_OUT=file.json  AF_VARIANTS=off,on
const {chromium} = require('playwright'), {spawn} = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const dir = process.argv[2] || path.resolve(__dirname, '..'), port = process.argv[3] || '18851';
const tiers = (process.env.AF_TIERS || 'easy,normal,hard').split(','), seeds = (process.env.AF_SEEDS || '1,2').split(',').map(Number);
const maps = (process.env.AF_MAPS || 'index.html').split(','), variants = (process.env.AF_VARIANTS || 'off,on').split(',');
const allTrails = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/night-trails.json'), 'utf8')).trails;
const trails = process.env.AF_TRAILS ? Object.fromEntries(Object.entries(allTrails).filter(([id]) => process.env.AF_TRAILS.split(',').includes(id))) : allTrails;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], {stdio: 'ignore', cwd: dir});
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--in-process-gpu']});
  const runs = [];
  try {
    for (const map of maps) for (const tier of tiers) for (const [trailId, trail] of Object.entries(trails)) for (const seed of seeds) for (const variant of variants) for (let attempt = 1; attempt <= 3; attempt++) {
      let ctx;
      try {
        ctx = await browser.newContext({viewport: {width: 400, height: 225}});
        await ctx.addInitScript(([tier, seed]) => {
          window.__hold = true;
          try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-challenge-difficulty-v1', tier); } catch {}
          let s = seed * 7919 + 17; Math.random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
        }, [tier, seed]);
        await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0}'}));
        const page = await ctx.newPage(), errors = [];
        page.setDefaultTimeout(240000);
        page.on('pageerror', e => errors.push(e.message)); page.on('crash', () => console.error('page crashed')); if (process.env.AF_VERBOSE) page.on('console', m => m.type() === 'error' && console.error('  console:', m.text().slice(0, 200)));
        await page.goto(`http://127.0.0.1:${port}/${map}${variant === 'off' ? '?autoFireGate=0' : ''}`);
        await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skyChallenge && window.skyAutoFireGate);
        await page.locator('#bStart').click();
        await page.waitForFunction(() => __game.mode === 'play');
        await page.evaluate(trail => {
          const g = __game, c = g.P;
          const A = window.__af = {trail, near12: 0, near3: 0, yaw: c.yaw, far: 0, seen: new WeakMap()};
          // 15 m より遠くへ撃ってよいと答えた回数。判断は 0.1 秒使い回す（GATE.cache）ので、その間（＋1 刻み）に 15 m 以内だった相手は数えない
          A.flat = e => Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z);
          A.mark = e => { if (A.flat(e) <= 15) A.seen.set(e, g.GAME.t); };
          const recoil = window.skyGunRecoil, ask = recoil.canAutoFire;
          recoil.canAutoFire = e => { if (e?.pos) A.mark(e); const ok = ask(e); if (ok !== false && e?.pos && g.GAME.t - (A.seen.get(e) ?? -9) > .151) A.far++; return ok; };
          Object.assign(g.S, {sendLog: false});
          window.requestAnimationFrame = () => 0;   // 描画を止める（ソフトウェアの WebGL で描くと遅く、メモリが増えて落ちる）。進行は下で手で進める
          c.life = 99; c.invuln = 1e9;
        }, trail);
        for (let k = 0; k < 70; k++) {
          const done = await page.evaluate(() => {
            const g = __game, c = g.P, z = g.GAME, A = window.__af, tr = A.trail, dt = .05, gate = window.skyAutoFireGate;
            const at = t => {
              let i = 0; while (i < tr.length - 2 && tr[i + 1][0] < t) i++;
              const a = tr[i], b = tr[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0] || 1)));
              return {x: a[1] + (b[1] - a[1]) * u, y: a[2] + (b[2] - a[2]) * u, z: a[3] + (b[3] - a[3]) * u,
                vx: (b[1] - a[1]) / (b[0] - a[0] || 1), vz: (b[3] - a[3]) / (b[0] - a[0] || 1)};
            };
            const end = Math.min(120, z.t + 2);
            let guard = Math.ceil(2 / dt) + 20;
            while (z.t < end && !z.over && g.mode === 'play' && guard-- > 0) {
              const p = at(z.t);
              if (c.state !== 'normal') c.state = 'normal';
              c.pos.set(p.x, p.y, p.z); const v = Math.hypot(p.vx, p.vz), k = v > 9 ? 9 / v : 1; c.vel.set(p.vx * k, 0, p.vz * k); c.life = 99; c.invuln = 1e9;
              if (v > 1) A.yaw = Math.atan2(-p.vx, -p.vz);   // 進む向きを向く（-sin(yaw), -cos(yaw) が前）
              c.yaw = A.yaw;
              g.advance(dt); g.cam?.(dt);
              gate.tick();   // 描画ループを止めているので、弾切れの秒数などはここで進める
              let nearest = Infinity;
              for (const e of g.zombies) if (!e.dead && !e.remove && !(e.spawnT > 0)) { A.mark(e); nearest = Math.min(nearest, Math.hypot(e.pos.x - c.pos.x, e.pos.y - c.pos.y, e.pos.z - c.pos.z)); }
              if (nearest < 1.2) A.near12 += dt;
              if (nearest < 3) A.near3 += dt;
            }
            return [z.t >= 119.9 || z.over || g.mode !== 'play' || guard <= 0, +z.t.toFixed(1), performance.memory ? performance.memory.usedJSHeapSize >> 20 : -1];
          });
          if (process.env.AF_VERBOSE) console.error(`  t=${done[1]} heap=${done[2]}MB`);
          if (done[0]) break;
        }
        const result = await page.evaluate(() => {
          const g = __game, s = g.stats, A = window.__af, gate = window.skyAutoFireGate.snapshot();
          return {t: +g.GAME.t.toFixed(1), shots: s.shots, kills: s.kills, drops: s.drops, gunKills: s.gunKills || 0,
            fall: window.skyZombieFall ? {...window.skyZombieFall.stats} : null, gate,
            near12: +A.near12.toFixed(1), near3: +A.near3.toFixed(1), far: A.far};
        });
        runs.push({map, tier, trail: trailId, seed, variant, errors, ...result});
        if (process.env.AF_LOG) fs.appendFileSync(process.env.AF_LOG, JSON.stringify(runs.at(-1)) + '\n');
        console.error(`${map} ${tier} ${trailId} s${seed} ${variant}: shots=${result.shots} ammo=${result.gate.ammo} mag=${result.gate.magS}s empty=${result.gate.emptyS}s first=${result.gate.firstEmpty} kills=${result.kills} drops=${result.drops} near1.2=${result.near12}s`);
        await ctx.close();
        break;
      } catch (error) {
        console.error(`${map} ${tier} ${trailId} s${seed} ${variant}: attempt ${attempt} failed: ${error.message.split('\n')[0]}`);
        await ctx?.close().catch(() => {});
        if (attempt === 3) throw error;
      }
    }
  } finally { await browser.close(); server.kill(); }
  const sum = (rows, f) => rows.reduce((n, r) => n + f(r), 0);
  const table = {};
  for (const tier of tiers) for (const variant of variants) {
    const rows = runs.filter(r => r.tier === tier && r.variant === variant), n = rows.length || 1;
    const firsts = rows.map(r => r.gate.firstEmpty ?? 120);
    table[`${tier} ${variant}`] = {
      runs: rows.length,
      shots: +(sum(rows, r => r.shots) / n).toFixed(1),
      emptyS: +(sum(rows, r => r.gate.emptyS) / n).toFixed(1),
      firstEmpty: +(firsts.reduce((a, b) => a + b, 0) / n).toFixed(1),
      neverEmpty: rows.filter(r => r.gate.firstEmpty == null).length,
      dist: [0, 1, 2, 3, 4].map(i => sum(rows, r => r.gate.dist[i])),
      why: Object.fromEntries(['near', 'ledge', 'climb', 'none', 'manual'].map(k => [k, sum(rows, r => r.gate.shots[k] || 0)])),
      magS: +(sum(rows, r => r.gate.magS) / n).toFixed(1), holdS: +(sum(rows, r => r.gate.holdS) / n).toFixed(1),
      ammo: [0, 1, 2, 3].map(i => +(sum(rows, r => r.gate.ammo[i] ?? 0) / n).toFixed(1)),
      kills: +(sum(rows, r => r.kills) / n).toFixed(1), drops: +(sum(rows, r => r.drops) / n).toFixed(1),
      fallDamaged: +(sum(rows, r => r.fall?.damaged || 0) / n).toFixed(1),
      far: sum(rows, r => r.far), near12: +(sum(rows, r => r.near12) / n).toFixed(1), near3: +(sum(rows, r => r.near3) / n).toFixed(1),
    };
  }
  console.log(JSON.stringify(table, null, 1));
  if (process.env.AF_OUT) fs.writeFileSync(process.env.AF_OUT, JSON.stringify({runs, table}, null, 1));
  // 合否：弾切れの秒数などは軌跡と箱の拾い方で揺れるので線を引かない。決まりから必ずそうなることだけ（auto-fire-gate.js の GATE・docs/AUTO_FIRE_GATE_2026-12-06.md）
  const errors = runs.flatMap(r => r.errors);
  assert.deepEqual(errors, [], 'page errors');
  for (const r of runs) assert.ok(r.t >= 119.9, `${r.tier} ${r.trail} s${r.seed} ${r.variant}: 120 秒走り切る（${r.t} 秒で止まった）`);
  for (const [name, row] of Object.entries(table)) {
    const {near, ledge, climb, none, manual} = row.why, auto = near + ledge + climb;
    assert.equal(manual, 0, `${name}: 自動射撃の判断を通らない弾は無い`);
    if (name.endsWith(' off')) {
      assert.ok(none > 0 && auto === 0, `${name}: 自動射撃が撃ち、絞り込みは外れている`);
      assert.ok(row.far > 0, `${name}: 絞らなければ 15 m より遠くも撃つ`);
    } else {
      assert.ok(near > 0 && none === 0, `${name}: 自動射撃が撃ち、全部に撃つ理由がある`);
      assert.equal(row.far, 0, `${name}: 15 m より遠くは撃たない`);
    }
  }
  console.log('auto-fire-ammo: ok');
})().catch(e => { console.error(e); process.exit(1); });
