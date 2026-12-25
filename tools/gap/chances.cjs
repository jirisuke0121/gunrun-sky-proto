// 実プレイの足あとの上を走らせて、「いま押せば決め技が出る」場面が 1 分に何回あるかを数える（docs/TEMPLE_STREAMS_2026-12-25.md）。
//   node tools/gap/chances.cjs temple.html [URL の追加]     寺：data/trails-temple.txt（1 秒おきの位置）
//   node tools/gap/chances.cjs index.html [URL の追加]      旧市街：bench/data/night-trails.json
//   ROOT=<前の版>・OUT=<書き出し>。1 秒おきの点を直線でつないだ近似。宙の所（屋根の間・綱）は数えない。前の版と同じ足あとで比べるための物で、実プレイの回数の予想ではない。
const fs = require('node:fs'), path = require('node:path'), ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '../..')), { open } = require(path.join(ROOT, 'tools/temple/harness.cjs'));
const file = process.argv[2] || 'temple.html', extra = process.argv[3] || '';
const trails = file === 'temple.html'
  ? fs.readFileSync(path.join(__dirname, 'data/trails-temple.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.trim().split(' ').map(p => { const [x, y, z] = p.split(',').map(Number); return [x, y / 2, z]; }))
  : Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, '../../bench/data/night-trails.json'))).trails).map(t => t.map(p => p.slice(1, 4)));
(async () => {
  const { page, close } = await open({ page: file, port: +process.env.PORT || 8872, query: '&paraglider=0&campRush=0&returnRush=0&loopRush=0' + extra });
  const r = await page.evaluate(([trails, DROP]) => {
    const F = skyFlowVault, I = __skyInternals, L = { minSpeed: F.LEAP.minSpeed, lead: F.LEAP.lead.dive, body: F.LEAP.body, boost: F.LEAP.boost, cap: F.LEAP.cap, run: I.U.sprintSpeed || 6, jumpVel: I.U.jumpVel };
    const R = DROP ? { ...F.GAP_LOOK, drop: DROP } : F.GAP_LOOK, out = { gn: 0, sec: 0, ground: 0, n: 0, kinds: {}, whys: {}, spots: [], quiet: [] };
    for (const t of trails) { let last = -9, clock = 0;
      for (let i = 0; i + 1 < t.length; i++) { const [a, b] = [t[i], t[i + 1]], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz); if (len < 1.5 || len > 9 || Math.abs(b[1] - a[1]) > 1.2) { clock++; continue; }
        const d = { x: dx / len, z: dz / len };
        for (let s = 0; s < len; s += .6) { const x = a[0] + d.x * s, z = a[2] + d.z * s, y0 = a[1] + (b[1] - a[1]) * s / len, y = F.world.top(x, z, y0 - 1.1, y0 + 1.1); out.sec += .6 / 6; clock += .6 / 6; if (y === null) continue; if (y < 1.3) out.ground += .6 / 6;
          const p = F.planGap(F.world, { x, y, z }, d, 6, L, R); if (p.why) { out.whys[p.why] = (out.whys[p.why] || 0) + 1; continue; }
          if (clock - last > .7) { if (clock - last >= 5) out.quiet.push(+(clock - last).toFixed(1)); out.n++; if (y < 1.3) out.gn++; out.kinds[p.kind] = (out.kinds[p.kind] || 0) + 1; out.spots.push([x, y, z].map(q => +q.toFixed(1)).concat(p.kind)); } last = clock; } } }
    return out;
  }, [trails, +process.env.DROP || 0]);
  await close(); const m = r.sec / 60;
  console.log(file, extra || '（既定）', '走った', r.sec.toFixed(0) + ' 秒（地面 ' + (100 * r.ground / r.sec).toFixed(0) + '%）', '技を出せる場面', r.n, '＝1 分に', (r.n / m).toFixed(1), '（地面 ' + (r.gn / (r.ground / 60)).toFixed(1) + '・高い所 ' + ((r.n - r.gn) / ((r.sec - r.ground) / 60)).toFixed(1) + '）', JSON.stringify(r.kinds), '出ない理由', JSON.stringify(r.whys));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(r));
})().catch(e => { console.error(e); process.exit(1); });
