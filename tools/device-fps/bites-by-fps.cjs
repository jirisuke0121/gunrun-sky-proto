// 1 秒のコマ数だけを変えて、同じ走り方の人が何回噛まれ・何回落ちるかを比べる（12/24、docs/DEVICE_FPS_2026-12-24.md）。
//   走り続け、乱数で曲がり・跳ぶ人（tools/device-fps/same-run.cjs）。かわしは押さない。噛まれてもライフを戻して最後まで数える。仮想の時計なので、測る機械の速さは関係ない。
//   node tools/device-fps/bites-by-fps.cjs [本数=16] [秒=60]      FPS=60,30,20  DIFFICULTY=hard  MAP=index.html
const { serve, launch } = require('../entry/browser.cjs'), { open } = require('./same-run.cjs');
const N = +process.argv[2] || 16, SECONDS = +process.argv[3] || 60, RATES = (process.env.FPS || '60,30,20').split(',').map(Number), DIFFICULTY = process.env.DIFFICULTY || 'hard', MAP = process.env.MAP || 'index.html';
(async () => {
  const server = await serve(+process.env.PORT || 23151), browser = await launch(), sum = {};
  try {
    const { page, start } = await open(browser, server.url, { map: MAP, difficulty: DIFFICULTY }); await start();
    for (let seed = 1; seed <= N; seed++) for (const fps of RATES) {
      const r = await page.evaluate(({ seed, fps, seconds }) => {
        const g = __game, c = g.P, player = window.__sameRun(seed); let bites = 0, life = c.life, i = 0, near = 0, moved = 0, slow = 0, px = c.pos.x, pz = c.pos.z;
        for (; i < fps * seconds && !g.GAME.over; i++) { const before = c.life; player.press(i / fps); if (c.life > before) c.life = before; g.frameOnce(1 / fps); window.__vclock.step(1000 / fps); if (c.life < life) bites++; c.life = 3; life = 3;
          const step = Math.hypot(c.pos.x - px, c.pos.z - pz); if (step < 20 / fps) moved += step;   // 復帰の瞬間移動は数えない
          if (Math.hypot(c.vel.x, c.vel.z) < 2) slow++; px = c.pos.x; pz = c.pos.z; if (g.zombies.some(z => !z.dead && z.pos.distanceTo(c.pos) < 3)) near++; }
        player.stop(); return { bites, falls: g.stats.falls || 0, near: near / i, t: i / fps, moved: moved / (i / fps), slow: slow / i, over: g.GAME.over };
      }, { seed, fps, seconds: SECONDS }); (sum[fps] ??= []).push(r);
    }
  } finally { await browser.close(); server.stop(); }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
  for (const fps of RATES) { const a = sum[fps], per = a.map(r => r.bites / r.t * 60), f = a.map(r => r.falls / r.t * 60); console.log(`${MAP} ${DIFFICULTY} ${fps} コマ/秒・${a.length} 本：噛まれた ${mean(per).toFixed(2)} 回/分（±${(sd(per) / Math.sqrt(a.length)).toFixed(2)}）・落ちた ${mean(f).toFixed(2)}・追手が 3 m 以内 ${(100 * mean(a.map(r => r.near))).toFixed(0)}%・走った速さ ${mean(a.map(r => r.moved)).toFixed(2)} m/s・止まっていた ${(100 * mean(a.map(r => r.slow))).toFixed(0)}%・途中で終わり ${a.filter(r => r.over).length}`); }
})().catch(e => { console.error(e); process.exit(1); });
