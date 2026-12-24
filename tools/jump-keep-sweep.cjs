// 町の外へ落ちる回数を、乱数をたくさん変えて数える（12/24、docs/JUMP_KEEP_2026-12-23.md・docs/EASY_HELP_2026-12-23.md）。
// まれな落下は、検査（jump-keep・easy-keep）の 1 通りでは見えない。jump-gun.js の keepInTown・lands、easy-help.js の grabs を直したら、使ったことのない乱数で回す。
//   node tools/jump-keep-sweep.cjs gun 2001,2002,2003    ジャンプ弾。乱数 1 つで約 1,000 回（床 200 か所 × 入力 5 通り）
//   node tools/jump-keep-sweep.cjs easy 41,42,43         イージーのふつうのジャンプ。乱数 1 つで 880 回（縁で跳ぶ 220 回 × 入力 4 通り）
//   ROOT=<前の版のフォルダ>   前の版を測る（同じ乱数なら、同じ所・同じ向き）
//   TRACE=140 node tools/jump-keep-sweep.cjs gun 8888 none   その 1 回の足どりを書き出す（番号は、落ちた行の先頭の数字）
const path = require('node:path'), ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..')), { open } = require(path.join(ROOT, 'tools/temple/harness.cjs'));
const [mode = 'gun', list = '1', only] = process.argv.slice(2), easy = mode === 'easy', { RUN } = require(easy ? '../bench/easy-keep-browser.cjs' : '../bench/jump-keep-browser.cjs');
const holds = (only ? only.split(',') : easy ? ['KeyW', 'none', 'KeyA', 'KeyS'] : ['KeyW', 'none', 'KeyA', 'KeyS', 'mix']).map(h => h === 'none' ? '' : h), TRACE = process.env.TRACE ? +process.env.TRACE : -1, N = +process.env.N || (easy ? 220 : 200);
(async () => {
  const g = await open({ page: process.env.PAGE || 'index.html', port: +process.env.PORT || 8941, query: '&fallSave=0' + (easy ? '&gapTrick=0' : '') /* ふつうのジャンプだけを見る（決め技が出た回は数えられない） */ + (process.env.Q || ''), ...(easy && { difficulty: 'easy' }) }); let shots = 0, fell = 0, late = 0, grabbed = 0;
  const total = () => `${shots} 回：落下 ${fell}${easy ? `・つかまる ${grabbed}` : `・着いた後の落下 ${late}`}`;
  for (const SEED of list.split(',').map(Number)) { for (const hold of holds) {
    const o = await g.page.evaluate(RUN, { N, hold, SEED, level: 'easy', trace: TRACE }); shots += o.n; fell += o.fell; late += o.late || 0; grabbed += o.grabbed || 0;
    o.rows.forEach((r, i) => { if (r?.fell) console.log(`落下 ${i}  乱数 ${SEED}・${hold || 'none'}  ${r.key || r.from.join(' ')}`); }); if (o.late) console.log(`着いた後の落下 ${o.late} 回  乱数 ${SEED}・${hold || 'none'}`); for (const l of o.log || []) console.log('  ' + l);
  } console.log(`  乱数 ${SEED} まで ${total()}`); }
  console.log(`${easy ? 'イージーのジャンプ' : 'ジャンプ弾'} ${total()}${g.errors?.length ? '・ページのエラー ' + g.errors[0] : ''}`); await g.close();
})().catch(e => { console.error(e); process.exit(1); });
