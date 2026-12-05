// 指定の場所の追手の経路の点から出入りする辺（行き先・高さ・種類）を出す。node tools/temple/edge-probe.cjs E,N,H [E,N,H ...]
const { open } = require('./harness.cjs');
(async () => {
  const pts = process.argv.slice(2).map(s => s.split(',').map(Number));
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const out = await page.evaluate(([pts, jumpsOnly]) => {
    const g = __game, T = SKY_TEMPLE, M = T.MAP, N = g.NAV, r = v => Math.round(v * 100) / 100, des = n => `E${r(n.x + M.origin.e)} N${r(M.origin.n - n.z)} H${r(n.y)}`;
    const rows = [], E = N.E, kinds = ['歩き', '跳び', 'よじ登り', '降り', 'はしご', '綱'];
    const fmt = (ed, other) => { const nd = N.nodes[other]; return `${des(nd)} ${ed.climb ? 'よじ登り' : 'kind' + ed.kind}${ed.climb ? '' : ''} 長さ${r(ed.len)}`; };
    for (const [e, n, h] of pts) { const [x, y, z] = T.at(e, n, h); const k = g.nodeAt(x, y + 0.1, z); if (k < 0) { rows.push(`E${e} N${n} H${h}: 点なし`); continue; }
      const outs = (N.out[k] || []).map(i => E[i]), ins = (N.inn[k] || []).map(i => E[i]), y0 = N.nodes[k].y;
      rows.push(`${des(N.nodes[k])}（点 ${k}）出 ${outs.length}・入 ${ins.length}`);
      if (!jumpsOnly) rows.push('   出（高さが 0.5 m 以上ちがう）：' + outs.filter(ed => Math.abs(N.nodes[ed.to].y - y0) > 0.5).map(ed => fmt(ed, ed.to)).join(' ／ '));
      if (!jumpsOnly) rows.push('   入（高さが 0.5 m 以上ちがう）：' + ins.filter(ed => Math.abs(N.nodes[ed.from].y - y0) > 0.5).map(ed => fmt(ed, ed.from)).join(' ／ '));
      rows.push('   跳び（出）：' + outs.filter(ed => ed.kind === 6).map(ed => fmt(ed, ed.to)).join(' ／ ') + '　跳び（入）：' + ins.filter(ed => ed.kind === 6).map(ed => fmt(ed, ed.from)).join(' ／ ')); }
    return { info: {}, rows }; }, [pts, !!process.env.JUMPS_ONLY]);
  console.log(JSON.stringify(out.info)); console.log(out.rows.join('\n')); console.log('errors', JSON.stringify(errors.slice(0, 2))); await close();
})().catch(e => { console.error(e); process.exit(1); });
