// 前の版と今の版で、遊びの中身が同じかを見る（12/24、docs/DEVICE_FPS_2026-12-24.md）：同じ番号のランを両方で走らせ、人と追手の数字を全コマ比べる。
//   git worktree add /tmp/before origin/main
//   node tools/device-fps/same-build.cjs /tmp/before [秒=24]　（Q='&ascent=0' で、今の版だけに URL の切り替えを付ける）
// 見た目・音・重さだけの直しなら「違うコマ なし」になる。乱数を引く順番が変わる直し（足した物が Math.random を使うなど）でも違いは出るので、そのときは理由を見る。
const path = require('node:path'); const { launch } = require('../entry/browser.cjs'), { open, record } = require('./same-run.cjs'); const { spawn } = require('node:child_process');
const before = path.resolve(process.argv[2] || ''), now = path.resolve(__dirname, '../..'), SECONDS = +process.argv[3] || 24; if (!process.argv[2]) { console.error('前の版のフォルダを渡す'); process.exit(2); }
const serve = async (root, port) => { const p = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' }); for (let i = 0; i < 80 && !await fetch(`http://127.0.0.1:${port}/`).then(r => r.ok, () => false); i++) await new Promise(r => setTimeout(r, 100)); return { url: `http://127.0.0.1:${port}/`, stop: () => p.kill() }; };
(async () => {
  const sites = [await serve(before, 23511), await serve(now, 23512)], browser = await launch(); let bad = 0;
  try {
    for (const [map, gun] of [['index.html', false], ['index.html', true], ['temple.html', false]]) {
      const out = [];
      for (const [i, site] of sites.entries()) {
        const { page, context, errors, start } = await open(browser, site.url, { map, gun, from: [before, now][i], query: i ? process.env.Q || '' : '' }); await start(); const runs = {};
        for (const [fps, seed] of [[60, 1], [60, 2], [60, 3], [20, 1], [20, 4]]) runs[`${fps}/秒・乱数${seed}`] = (await page.evaluate(record, { fps, seconds: SECONDS, seed })).rows;
        if (errors.length) { bad++; console.log('エラー', errors.slice(0, 2)); } out.push(runs); await context.close();
      }
      for (const key of Object.keys(out[0])) {
        const [a, b] = [out[0][key], out[1][key]]; let at = a.findIndex((r, i) => r !== b[i]); if (at < 0 && a.length !== b.length) at = Math.min(a.length, b.length); if (at >= 0) bad++;
        const x = a[at]?.split(',') || [], y = b[at]?.split(',') || []; console.log(`${map}・${gun ? '自動射撃' : '素手'}・${key}：コマ ${a.length}・違うコマ ${at < 0 ? 'なし' : at + ' から ' + x.map((v, i) => v !== y[i] ? `${i}:${v}/${y[i]}` : '').filter(Boolean).slice(0, 8).join('  ')}`);
      }
    }
  } finally { await browser.close(); for (const s of sites) s.stop(); }
  console.log(bad ? `違うラン ${bad}` : '全部のランが同じ'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
