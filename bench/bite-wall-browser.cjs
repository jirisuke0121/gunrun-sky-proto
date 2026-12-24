// 2026-12-21：壁際で噛まれたとき、体に重なった追手が壁の中へ押し込まれて屋上（3〜13 m 上）へ飛んでいた（bite-shove.js の stepOut）。
// 走者と壁の間に追手を重ねて噛ませ、1 コマで 0.6 m より上へ動かない・壁の中に入らないことを見る。
//   node bench/bite-wall-browser.cjs [ページ]
const assert = require('node:assert/strict'), path = require('node:path');
const { steady } = require(path.join(__dirname, '../tools/loop-bot/steady.cjs'));
const pages = process.argv[2] ? [process.argv[2]] : ['index.html', 'temple.html'];
(async () => {
  for (const page of pages) {
    const s = await steady({ difficulty: 'hard', query: '&campRush=0&returnRush=0&loopRush=0&autoDodge=0', port: 8936, page });
    try {
      await s.fresh();
      const r = await s.page.evaluate(() => {
        __vclock.on(); let sd = 7; Math.random = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        const g = __game, c = g.P, si = __skyInternals; g.S.sendLog = false; g.S.autoFire = g.S.gunOn = false; g.startGame(); g.SCR.off = g.PACE.off = true;
        const spots = [];                                   // 高い壁の 0.35 m 手前に立てる点と、壁の向き
        for (const n of g.NAV.nodes) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let d = .4; d < 1.4 && spots.length < 4000; d += .1) {
          const free = k => g.freeAt(n.x + x * k, n.y + .03, n.z + z * k, .3, 1.77);
          if (!free(0) || !free(d)) break;
          if (!free(d + .1)) { if (!g.freeAt(n.x + x * (d + .3), n.y + 3, n.z + z * (d + .3), .2, .5)) spots.push([n.x + x * d, n.y, n.z + z * d, x, z]); break; }
        }
        const every = Math.max(1, Math.floor(spots.length / 60)), pick = spots.filter((_, i) => i % every === 0).slice(0, 60);
        let bites = 0; const pops = [], inside = [];
        for (const [x, y, z, nx, nz] of pick) {
          g.GAME.over = false; g.GAME.t = 10; g.GAME.spawnT = g.GAME.surgeT = 1e9;
          for (const e of g.zombies) e.dead = e.remove = true;
          const px = x - nx * .3, pz = z - nz * .3;
          c.pos.set(px, y + .002, pz); c.vel.set(0, 0, 0); c.state = 'normal'; c.life = 9; c.invuln = -1; c.yaw = 0;
          const all = [[x, z], [x - nx * .1, z - nz * .1], [px - nx * .9, pz - nz * .9]].map(([a, b]) => { const e = new g.Zombie(a, y + .002, b); e.spawnT = 0; e.kind = 'walker'; e.stun = 0; g.zombies.push(e); return e; });
          const last = new Map(), life = c.life;
          for (let i = 0; i < 90; i++) {
            __vclock.step(1000 / 60); g.advance(1 / 60);
            for (const e of all) { if (e.dead || e.act || e.fall) { last.delete(e); continue; } const o = last.get(e);
              if (o !== undefined && e.pos.y - o > .6) pops.push([+(e.pos.y - o).toFixed(1), x, y, z]);
              if (o !== undefined && !g.freeAt(e.pos.x, e.pos.y + .05, e.pos.z, e.r * .8, e.h * .9)) inside.push([x, y, z]); last.set(e, e.pos.y); }
          }
          if (c.life < life) bites++;
        }
        return { spots: spots.length, tried: pick.length, bites, pops: pops.length, inside: inside.length, sample: pops.slice(0, 5) };
      });
      console.log(page, JSON.stringify(r));
      assert.ok(r.tried >= 30 && r.bites >= r.tried * .5, '噛まれる場面を作れていない');
      assert.equal(r.pops, 0, '追手が屋上へ飛ぶ'); assert.deepEqual(s.errors.filter(e => !/GLTFLoader: Couldn't load texture/.test(e)), []);
    } finally { await s.close(); }
  }
  console.log('PASS bite-wall');
})().catch(e => { console.error(e); process.exit(1); });
