// マップの広さ・高さ・仕掛けの数を、実ゲームの経路の網（1 m 格子の点 ≒ 歩ける面積 m²）から数えて比べる。
//   node tools/temple/compare-maps.cjs index.html [--keys]
const { open } = require('./harness.cjs');
(async () => {
  const file = process.argv[2] || 'index.html', keys = process.argv.includes('--keys');
  const { page, errors, close } = await open({ difficulty: 'normal', page: file });
  const out = await page.evaluate((keys) => {
    const g = __game, N = g.NAV.nodes, r1 = v => Math.round(v * 10) / 10;
    const xs = N.map(n => n.x ?? n.pos?.x ?? n[0]), ys = N.map(n => n.y ?? n.pos?.y ?? n[1]), zs = N.map(n => n.z ?? n.pos?.z ?? n[2]);
    const mm = a => [r1(Math.min(...a)), r1(Math.max(...a))];
    const bands = {}; for (const y of ys) { const b = y < -0.5 ? '穴・底' : y < 1.2 ? '地面 0〜1' : y < 3 ? '1〜3' : y < 5.5 ? '3〜5.5' : y < 9 ? '5.5〜9' : '9〜'; bands[b] = (bands[b] || 0) + 1; }
    // 地面より上の点を、つながった台に分ける（同じ高さで隣り合う点）
    const key = (x, y, z) => `${Math.round(x)},${Math.round(y * 2)},${Math.round(z)}`, seen = new Set(), map = new Map(); N.forEach((n, i) => map.set(key(xs[i], ys[i], zs[i]), i));
    let plats = 0, big = 0; const sizes = [];
    for (let i = 0; i < N.length; i++) { if (seen.has(i) || ys[i] < 1.2) continue; let q = [i], c = 0; seen.add(i);
      while (q.length) { const j = q.pop(); c++; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [0, 0.5, -0.5]) { const k = map.get(key(xs[j] + dx, ys[j] + dy, zs[j] + dz)); if (k !== undefined && !seen.has(k) && ys[k] >= 1.2) { seen.add(k); q.push(k); } } }
      plats++; sizes.push(c); if (c >= 12) big++; }
    const sky = {}; for (const k of Object.keys(window)) if (/^sky|^SKY/.test(k)) { const v = window[k]; if (!v || typeof v !== 'object') continue; const o = {}; for (const [kk, vv] of Object.entries(v)) { if (Array.isArray(vv)) o[kk] = vv.length; else if (vv instanceof Map || vv instanceof Set) o[kk] = vv.size; } if (Object.keys(o).length) sky[k] = o; }
    const gArr = {}; for (const [k, v] of Object.entries(g)) if (Array.isArray(v) && v.length && v.length < 5000) gArr[k] = v.length;
    return { nodes: N.length, x: mm(xs), y: mm(ys), z: mm(zs), bands, plats, big, top: sizes.sort((a, b) => b - a).slice(0, 12), sky: keys ? sky : Object.keys(sky).length, gArr, gKeys: keys ? Object.keys(g).join(' ') : '' };
  }, keys);
  console.log(file, JSON.stringify(out)); console.log('errors', JSON.stringify(errors).slice(0, 300)); await close();
})();
