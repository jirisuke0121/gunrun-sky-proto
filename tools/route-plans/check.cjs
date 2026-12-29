// 新ルートの設計（docs/ROUTE_PLANS_2026-12-29.md）が、今の町・寺の当たりに掛からないかを見る。地形を直した後・作り始める前に回す。
//   node tools/route-plans/check.cjs [ルート名,…]    例：node tools/route-plans/check.cjs valley,cross　（骨組み屋根を使う東回りは ?frames=1 で開く）
//   plans.json：座標は [x 東, y 上, z 南]・人の足。line は通る線の点。kind が wall の所は、wall-kicks.js の plan が作る線そのもの
const { open } = require('../temple/harness.cjs'), PLANS = require('./plans.json').routes, want = (process.argv[2] || Object.keys(PLANS).join()).split(',');
(async () => {
  for (const k of want) { const P = PLANS[k]; if (!P) { console.log('無い名前', k, '（', Object.keys(PLANS).join(' '), '）'); continue; }
    const { page, close } = await open({ page: P.map === 'town' ? 'index.html' : 'temple.html', port: +process.env.PORT || 9640, difficulty: 'normal', query: '&campRush=0&unlock=all' + (k === 'east' ? '&frames=1' : '') + (process.env.QUERY || ''), viewport: { width: 320, height: 180 } });
    const r = await page.evaluate(steps => { const g = __game, I = __skyInternals, bad = []; steps.forEach((s, i) => { const hit = s.line.filter(p => !I.oe(p[0], p[1] + .32, p[2], .28, 1)), air = s.kind === 'run' ? s.line.filter(p => !g.st(p[0], p[2]).some(v => Math.abs(v - p[1]) < .62)) : []; if (hit.length || air.length) bad.push([i, s.name, '掛かる ' + hit.length + '/' + s.line.length, '床なし ' + air.length, hit[0] || air[0]]); }); return bad; }, P.steps);
    console.log(`■ ${P.name}（${k}）${P.steps.length} 区間・${P.steps.reduce((a, s) => a + s.T, 0).toFixed(1)} 秒`, r.length ? '' : '掛かり 0・床なし 0'); for (const b of r) console.log('  ', JSON.stringify(b)); await close(); }
})().catch(e => { console.error(e); process.exit(1); });
