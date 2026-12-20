#!/usr/bin/env node
// デプロイした Worker が、リポジトリのコードと同じ版かを GET / で確かめる（12/20、自動デプロイの最後の段）。
// 使い方：node tools/worker-verify.cjs <Worker の URL> [試行回数=8] [間隔の秒=5]
// 比べるもの：server/worker.js の build 文字列・ranked-rules.js の version / templeVersion。
// デプロイ直後は古い版が返ることがあるので、揃うまで繰り返す。揃わなければ終了コード 1。
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'server', 'worker.js'), 'utf8');
const buildMatch = src.match(/service:\s*"gunrun-runs",\s*build:\s*"([^"]+)"/);
if (!buildMatch) {
  console.error('server/worker.js から build の文字列が見つかりません（GET / の返し方を変えたなら、この道具も直す）');
  process.exit(2);
}
const rules = require(path.join(root, 'ranked-rules.js'));
const expected = {
  build: buildMatch[1],
  rankedRules: rules.version,
  templeRankedRules: rules.templeVersion,
};

async function main() {
  const base = (process.argv[2] || '').replace(/\/+$/, '');
  if (!/^https?:\/\//.test(base)) {
    console.error('使い方：node tools/worker-verify.cjs <Worker の URL> [試行回数] [間隔の秒]');
    process.exit(2);
  }
  const tries = Math.max(1, Number(process.argv[3]) || 8);
  const gap = Math.max(0, Number(process.argv[4] ?? 5)) * 1000;
  let last = '';
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(base + '/', { headers: { accept: 'application/json' } });
      const body = await res.json();
      const diff = Object.entries(expected).filter(([k, v]) => body[k] !== v);
      if (res.ok && body.ok === true && !diff.length) {
        console.log(`worker ok (${i}/${tries}):`, JSON.stringify(expected));
        return;
      }
      last = `HTTP ${res.status} ` + (diff.length
        ? diff.map(([k, v]) => `${k}: 期待 ${v} / 実際 ${body[k]}`).join('; ')
        : 'ok が true ではない');
    } catch (e) {
      last = `取得に失敗：${e.message}`;
    }
    console.log(`待機 ${i}/${tries}：${last}`);
    if (i < tries) await new Promise(r => setTimeout(r, gap));
  }
  console.error(`Worker がリポジトリの版と一致しませんでした。最後の様子：${last}`);
  process.exit(1);
}

main();
