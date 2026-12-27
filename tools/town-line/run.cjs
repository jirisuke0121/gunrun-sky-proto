// つながる道（?line=1）を、入り方・押す間合いをばらつかせて通す。追手なし・ノーマル。
//   node tools/town-line/run.cjs [回数 24] [足す URL]     TR=1 で 1 回ごとの記録・PRESS=0 で筒のジャンプを押さない（今までの広場に降りる）
const { open } = require('../temple/harness.cjs');
(async () => { const N = +process.argv[2] || 24, { page, close, errors } = await open({ page: 'index.html', port: +process.env.PORT || 9441, difficulty: 'normal', query: '&line=1&campRush=0&returnRush=0&loopRush=0' + (process.argv[3] || ''), viewport: { width: 480, height: 270 } });
  await page.addScriptTag({ path: __dirname + '/../flow/lib.js' }); await page.addScriptTag({ path: __dirname + '/play.js' });
  const res = await page.evaluate(({ N, press }) => { const g = __game; let s = 7; const R = () => { s = s * 16807 % 2147483647; return s / 2147483647 * 2 - 1; }, out = [];
    for (let r = 0; r < N; r++) { const P = TOWN_LINE_PLAY({ j: N > 1 ? [R(), R(), R(), R(), R(), R()] : 0, press }), f0 = g.stats.falls | 0; g.GAME.t = 5; skyTownLine && (skyTownLine.last = -1e9, skyTownLine.count = 0); F.reset(...P.start()); for (let i = 0; i < 1800 && !P.done; i++) { F.quiet(); g.GAME.t = Math.min(g.GAME.t, 60); P.tick(); g.advance(1 / 60); } out.push({ done: P.done, marks: P.marks, top: +P.top.toFixed(1), falls: (g.stats.falls | 0) - f0 }); }
    return out; }, { N, press: process.env.PRESS !== '0' });
  if (N === 1 || process.env.TR) for (const r of res) console.log(r.done, '頂点', r.top, '\n  ' + r.marks.map(m => m.join(' ')).join('\n  '));
  const good = res.filter(r => r.done === '終点' || r.done === '広場'), bad = {}; for (const r of res) if (!good.includes(r)) { const k = r.done + ' @' + r.marks.at(-1).slice(2, 5); bad[k] = (bad[k] || 0) + 1; }
  const t = good.map(r => r.marks.at(-1)[1]).sort((a, b) => a - b); console.log(`着いた ${good.length}/${N}  ${t[0]}〜${t.at(-1)} 秒`, bad, errors.filter(e => !/404/.test(e)).slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
