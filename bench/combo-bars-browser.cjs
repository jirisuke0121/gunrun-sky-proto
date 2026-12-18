// 連続技の試作の鉄棒（?combo=bar1／barline。combo-links.js、docs/COMBO_PLAN_2026-12-17.md 13 章）が、切り替えのときだけ出て、床・追手の経路を足していないこと。
//   node bench/combo-bars-browser.cjs
const { open } = require('../tools/temple/harness.cjs');
(async () => {
  const out = {};
  for (const [name, q] of [['base', ''], ['lean', '&combo=1'], ['bar1', '&combo=bar1'], ['barline', '&combo=barline']]) {
    const { page, close, errors } = await open({ page: 'index.html', port: 8961, difficulty: 'normal', query: q });
    out[name] = await page.evaluate(() => { const g = __game, I = __skyInternals, B = window.skyOldTownSwingCourse.bars;
      return { nodes: g.NAV.nodes.length, edges: (g.NAV.E || []).length, solids: I.jn.length, bars: B.length, combo: B.filter(b => b.route === 'combo-east').map(b => [b.id, b.direction, !!b.tickHook]), tick: B.filter(b => b.tickHook).length }; });
    out[name].errors = errors; await close();
  }
  const b = out.base, fail = [];
  if (b.combo.length || b.tick) fail.push('既定の地図に試作の鉄棒がある');
  if (out.lean.bars !== b.bars) fail.push('?combo=1 に鉄棒が出ている');
  if (out.bar1.combo.length !== 1 || !out.bar1.combo[0][2] || out.bar1.combo[0][1][1] !== -1) fail.push('?combo=bar1 は北向きの鉄棒 1 本（待ちが進む）のはず');
  if (out.barline.combo.length !== 2 || out.barline.tick) fail.push('?combo=barline は西向きの鉄棒 2 本（待ちは進まない）のはず');
  for (const k of ['bar1', 'barline']) { if (out[k].nodes !== b.nodes || out[k].edges !== b.edges || out[k].solids !== b.solids) fail.push(k + '：床・経路が変わっている'); }
  for (const k of Object.keys(out)) if (out[k].errors.length) fail.push(k + '：ページのエラー ' + out[k].errors[0]);
  console.log(JSON.stringify(out));
  console.log(fail.length ? 'NG: ' + fail.join(' / ') : 'combo-bars-browser: ok'); process.exit(fail.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
